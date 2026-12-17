'use strict';

let apps = [];
const btns = new Map();
const appState = new Map(); // appId -> { cls, st, reason }
let health = {};      // appId -> 当前是否在运行（后台轮询）
let lastRunning = {}; // appId -> 上一次是否在运行（用来发现“突然没了”）
let closingAll = false;
let targets = {};     // appId -> { sessionId, title, project, updated_at }；没有则发给当前对话
let freshComposer = {}; // appId -> true：上一句只说了“新开一个对话/工作空间”，下一句直接发到刚新建的输入框
let aliases = {};     // appId -> { sessionId: 别名 }，来自 aliases.json
let modelsPanel = { open: false, loading: false, models: [], selected: '', asr: null, python: '', modelsDir: '', error: '' };
let modelEvents = {}; // 模型 id -> 最近一次下载进度 / 结果事件
let asrHintActive = false;
let picker = {
  open: false,
  app: null,
  sessions: [],
  query: '',
  active: 0,
  options: [],
  loading: false,
  filterIds: null, // 语音匹配出多个候选时，只显示这些对话（按匹配分数排序）
  numbered: false,
  pendingText: null // 开头说“在XX对话里，…”时已说出的正文；选完对话直接发送
};
let state = {
  listening: false,
  appId: null,
  target: null, // 本次语音要发给的对话（null = 当前打开的对话）
  purpose: 'message', // message = 说内容；select = 语音选对话
  busy: false,
  ctx: null,
  src: null,
  proc: null,
  stream: null,
  chunks: [],
  sr: 16000,
  speechStarted: false,
  silent: 0,
  total: 0
};

const $ = (id) => document.getElementById(id);
const DEFAULT_HINT = '点大按钮直接说；开头说「在XX对话里」会切对话；说「新开一个对话 / 新开一个工作空间」直接新建';
const DEFAULT_PK_FOOT = '说出对话名或别名（如「网申」），也可以 ↑↓ 选择 · Enter 确认 · Esc 返回 · 说「新开一个对话」直接新建';
const DEFAULT_MD_FOOT = '选一个模型点「下载」（不用提前下好）· 下载完点「使用」切换，识别服务会自动重启';

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function aliasOf(appId, sessionId) {
  return (aliases[appId] && aliases[appId][sessionId]) || '';
}
function setPkFoot(text, kind) {
  const f = $('pkFoot');
  if (!f) return;
  f.textContent = text || DEFAULT_PK_FOOT;
  f.className = kind || '';
}
function setVoiceBtn(listening) {
  const b = $('pkVoice');
  if (!b) return;
  b.textContent = listening ? '停止' : '重新说';
  b.classList.toggle('rec', !!listening);
  b.title = listening ? '正在听，点一下取消' : '点一下，直接说出对话名或别名';
}

function appName(id) {
  const a = apps.find((x) => x.id === id);
  return a ? a.name : id;
}

function setDot(kind) {
  const d = $('dot');
  d.className = 'dot' + (kind ? ' ' + kind : '');
}

function setStatus(text, kind) {
  const s = $('status');
  const t = $('statusText');
  t.textContent = text;
  s.className = kind || '';
}

function mark(appId, cls, stText, reason) {
  const el = btns.get(appId);
  if (!el) return;
  el.classList.remove('listening', 'busy', 'ok', 'err');
  if (cls) el.classList.add(cls);
  el.querySelector('.st').textContent = stText || '待命';
  appState.set(appId, { cls: cls || '', st: stText || '待命', reason: reason || '' });
}

function idle(appId) {
  mark(appId, '', '待命');
  appState.set(appId, { cls: '', st: '待命', reason: '' });
}

function buildButtons() {
  const wrap = $('apps');
  wrap.innerHTML = '';
  btns.clear();
  appState.clear();
  for (const a of apps) {
    const b = document.createElement('div');
    b.className = 'app-btn' + (a.sessions ? '' : ' simple');
    b.setAttribute('role', 'button');
    b.title = `${a.name}（${a.proc}）` + (a.sessions
      ? '\n点大按钮：直接说话；开头先说「在XX那个对话里，…」「帮我选XX」「切换到XX，…」会自动切对话'
        + '\n句首说「新开一个对话，…」「新开，…」：在客户端里新建对话并把剩下的内容发出去'
        + (a.sessions === 'workbuddy' ? '\n说「新开一个工作空间，…」：先选文件夹，再在 WorkBuddy 里新建分组并发送' : '')
        + '\n点里面的「选对话」：打开列表点选 / 说名字'
      : '\n点击后直接说话');
    const nm = document.createElement('div');
    nm.className = 'nm';
    nm.textContent = a.name;
    const st = document.createElement('div');
    st.className = 'st';
    st.textContent = '待命';
    b.appendChild(nm);
    b.appendChild(st);
    if (a.sessions) {
      const tg = document.createElement('div');
      tg.className = 'tg';
      tg.textContent = '当前打开的对话';
      b.appendChild(tg);
      const pick = document.createElement('button');
      pick.className = 'pick';
      pick.type = 'button';
      pick.textContent = '选对话';
      pick.title = '打开后直接说出对话名或别名，也可以点列表选';
      pick.addEventListener('click', (e) => { e.stopPropagation(); onPickClick(a); });
      b.appendChild(pick);
    }
    b.addEventListener('click', () => onAppClick(a));
    if (a.sessions) {
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); onPickClick(a); });
    }
    wrap.appendChild(b);
    btns.set(a.id, b);
    appState.set(a.id, { cls: '', st: '待命', reason: '' });
    if (a.sessions) updateTargetLabel(a.id);
  }
}

function updateTargetLabel(appId) {
  const el = btns.get(appId);
  if (!el) return;
  const tg = el.querySelector('.tg');
  if (!tg) return;
  const t = targets[appId];
  if (t && t.sessionId) {
    const al = aliasOf(appId, t.sessionId);
    tg.textContent = '对话：' + (al || t.title || '未命名');
    tg.className = 'tg has';
    el.title = `${appName(appId)} · 目标对话：${t.title || ''}${al ? '（别名：' + al + '）' : ''}${t.project ? '（' + t.project + '）' : ''}\n点大按钮直接说话；点「选对话」可重新选（也可以直接说名字）`;
  } else {
    tg.textContent = '当前打开的对话';
    tg.className = 'tg';
    el.title = `${appName(appId)} · 没选对话，直接发给当前打开的那个\n点「选对话」可指定一个对话`;
  }
}

// 大按钮：直接开始听（发给已选目标；没选则当前对话）
function onAppClick(a) {
  if (state.busy) return;
  onButton(a.id);
}

// 大按钮里的小按钮：打开对话选择器
function onPickClick(a) {
  if (state.busy) return;
  if (state.listening) abortListening();
  if (picker.open && picker.app && picker.app.id === a.id) { closePicker(); return; }
  openPicker(a);
}

// ---------- 顶部：运行状态 + 全部关闭 ----------
function updateRunningBar() {
  const el = $('runningText');
  const btn = $('btnCloseAll');
  const closable = apps.filter((a) => a.closable !== false);
  if (!closable.length) {
    el.textContent = '没有可关闭的客户端';
    btn.disabled = true;
    return;
  }
  const up = closable.filter((a) => health[a.id]).map((a) => a.name);
  el.textContent = up.length ? ('运行中：' + up.join('、')) : '其他 AI 都没开';
  btn.disabled = closingAll || up.length === 0;
  btn.title = up.length
    ? '关闭正在运行的：' + up.join('、') + '（先正常退出，关不掉再强制结束）'
    : '当前没有开着的其他 AI 客户端';
}

function applyHealth(data) {
  const run = (data && data.running) || {};
  health = run;
  for (const a of apps) {
    const now = !!run[a.id];
    const prev = !!lastRunning[a.id];
    const st = appState.get(a.id) || {};
    // 之前活着、现在整个进程都没了，且不是我们主动关的/不是正在说话发送 → 标红“已退出”
    if (prev && !now && !closingAll && st.cls !== 'listening' && st.cls !== 'busy') {
      mark(a.id, 'err', '已退出', 'exited');
      setStatus(`${a.name} 已退出或挂掉了，再点按钮会自动重新打开`, 'err');
    } else if (!prev && now && st.cls === 'err' && st.reason === 'exited') {
      idle(a.id);
    }
    lastRunning[a.id] = now;
  }
  updateRunningBar();
}

async function closeAll() {
  if (closingAll) return;
  const names = apps.filter((a) => a.closable !== false && health[a.id]).map((a) => a.name);
  if (!names.length) return;
  closingAll = true;
  $('btnCloseAll').disabled = true;
  setStatus(`正在关闭：${names.join('、')}…`);
  let r;
  try { r = await window.voicehub.closeAll(); }
  catch (e) { r = { ok: false, error: String(e) }; }
  if (r && r.ok) {
    const closedApps = apps.filter((a) => (r.closed || []).includes(a.id));
    for (const a of closedApps) {
      lastRunning[a.id] = false;
      health[a.id] = false;
      idle(a.id);
    }
    const failedApps = apps.filter((a) => (r.failed || []).includes(a.id));
    if (failedApps.length) {
      setStatus(`关闭 ${failedApps.map((a) => a.name).join('、')} 失败，可再点一次或手动关掉`, 'err');
    } else if (closedApps.length) {
      setStatus(`已关闭：${closedApps.map((a) => a.name).join('、')}`, 'ok');
    } else {
      setStatus('没有需要关闭的 AI');
    }
  } else {
    setStatus('关闭失败：' + ((r && r.error) || '未知错误'), 'err');
  }
  updateRunningBar();
  setTimeout(() => { closingAll = false; updateRunningBar(); }, 900);
}

// ---------- 对话选择面板（WorkBuddy / DeepSeek / Antigravity） ----------
function relTime(ms) {
  if (!ms) return '';
  const d = Date.now() - ms;
  if (d < 0) return '刚刚';
  const m = Math.floor(d / 60000);
  if (m < 1) return '刚刚';
  if (m < 60) return m + ' 分钟前';
  const h = Math.floor(m / 60);
  if (h < 24) return h + ' 小时前';
  const day = Math.floor(h / 24);
  if (day === 1) return '昨天';
  if (day < 7) return day + ' 天前';
  const dt = new Date(ms);
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${mm}-${dd}`;
}

async function openPicker(a) {
  if (modelsPanel.open) closeModels();
  picker.open = true;
  picker.app = a;
  picker.sessions = [];
  picker.query = '';
  picker.active = 0;
  picker.loading = true;
  picker.options = [];
  picker.filterIds = null;
  picker.numbered = false;
  picker.pendingText = null;
  $('home').hidden = true;
  $('picker').hidden = false;
  $('pkSearch').value = '';
  $('pkSearch').placeholder = `说出对话名 / 别名，或搜索标题…（${a.name}）`;
  setPkFoot(DEFAULT_PK_FOOT, '');
  setVoiceBtn(false);
  window.voicehub.setPickerOpen(true);
  renderPicker();
  // 打开面板后立刻开始听：可以直接说“网申”“流星雨”，列表还在加载也没关系，识别完会等列表
  setPkFoot('正在听… 说出对话名或别名（如「网申」），也可以直接点下面的对话', 'listening');
  setVoiceBtn(true);
  startListening(a.id, null, { purpose: 'select' });
  setTimeout(() => { try { $('pkSearch').focus(); } catch (_) {} }, 40);
  try { aliases = (await window.voicehub.getAliases()) || aliases; } catch (_) {}
  let r;
  try { r = await window.voicehub.listSessions(a.id); } catch (e) { r = { ok: false, error: String(e) }; }
  if (!picker.open || !picker.app || picker.app.id !== a.id) return; // 期间已关闭
  picker.loading = false;
  picker.sessions = (r && r.ok && r.sessions) || [];
  picker.error = (r && !r.ok) ? (r.error || '读取失败') : '';
  // 默认高亮：上次所选（若还在列表里就定位到它那一行，否则定位到补出来的“上次所选”行）；没有则第一条对话
  const last = targets[a.id];
  let idx = 0;
  if (last && last.sessionId) {
    const j = picker.sessions.findIndex((s) => s.id === last.sessionId);
    idx = j >= 0 ? j + 1 : 1;
  } else if (picker.sessions.length) {
    idx = 1;
  }
  if (!picker.filterIds) picker.active = idx;
  renderPicker();
}

// 大按钮直接说话时，句首选对话有歧义（如“地图”→ 地图标记 / 地图绘制）：只列候选、编号并自动复听，
// 选完（点选 / 说“第2个” / 说名字）后把开头已经说出的正文（pendingText）直接发出去。
async function openPrefixCandidates(appId, pre) {
  const a = apps.find((x) => x.id === appId);
  if (!a) return;
  if (modelsPanel.open) closeModels();
  const cands = (pre.candidates || []).filter((c) => c && c.session);
  if (!cands.length) return;
  picker.open = true;
  picker.app = a;
  picker.sessions = cands.map((c) => c.session);
  picker.loading = false;
  picker.error = '';
  picker.query = '';
  picker.filterIds = cands.map((c) => c.id);
  picker.numbered = true;
  picker.active = 0;
  picker.pendingText = String(pre.remainder || '').trim();
  picker.options = [];
  $('home').hidden = true;
  $('picker').hidden = false;
  $('pkSearch').value = '';
  $('pkSearch').placeholder = `说序号或对话名…（${a.name}）`;
  renderPicker();
  setVoiceBtn(true);
  window.voicehub.setPickerOpen(true);
  const names = cands.slice(0, 3).map((c) => aliasOf(appId, c.id) || c.title).join(' / ');
  const tail = picker.pendingText ? '；选好后自动把剩下的话发出去' : '';
  setPkFoot(`听到「${pre.name || pre.heard}」→ ${names}：说“第2个”或直接点选${tail}`, 'listening');
  startListening(appId, null, { purpose: 'select' });
}

function buildOptions() {
  const a = picker.app;
  if (!a) return [];
  const q = picker.query.trim().toLowerCase();
  const opts = [];
  // 语音匹配出多个候选：只列候选（按分数排序），方便说“第2个”
  if (picker.filterIds && picker.filterIds.length) {
    const byId = new Map(picker.sessions.map((s) => [s.id, s]));
    for (const id of picker.filterIds) {
      const s = byId.get(id);
      if (!s) continue;
      const al = aliasOf(a.id, s.id);
      opts.push({ kind: 'session', title: s.title, sub: al ? `说「${al}」` : appName(a.id), session: s });
    }
    picker.active = Math.min(Math.max(0, picker.active), Math.max(0, opts.length - 1));
    return opts;
  }
  opts.push({ kind: 'current', title: '当前打开的对话', sub: '不切换，直接发给 ' + a.name + ' 当前停留的对话' });
  const last = targets[a.id];
  // 只有上次所选的对话不在最近列表里（太久远/已删/被过滤）才补一行，避免和列表里的重复
  if (last && last.sessionId && !picker.sessions.some((s) => s.id === last.sessionId)) {
    opts.push({ kind: 'last', title: last.title || '（未命名对话）', sub: '上次所选' + (last.project ? ' · ' + last.project : '') });
  }
  for (const s of picker.sessions) {
    const al = aliasOf(a.id, s.id);
    if (q) {
      const hay = ((s.title || '') + ' ' + (s.project || '') + ' ' + al).toLowerCase();
      if (!hay.includes(q)) continue;
    }
    const parts = [];
    if (al) parts.push(`说「${al}」`);
    if (s.project) parts.push(s.project);
    const rt = relTime(s.updated_at);
    if (rt) parts.push(rt);
    opts.push({ kind: 'session', title: s.title, sub: parts.join(' · ') || appName(a.id), session: s });
  }
  if (picker.active >= opts.length) picker.active = Math.max(0, opts.length - 1);
  return opts;
}

function renderPicker() {
  const list = $('pkList');
  list.innerHTML = '';
  if (picker.loading) {
    const slow = picker.app && picker.app.id === 'doubao'
      ? '正在读取对话列表…（豆包没开调试端口时会先重启一次，约十几秒）'
      : '正在读取对话列表…';
    list.innerHTML = `<div class="pk-empty">${slow}</div>`;
    return;
  }
  if (picker.error) {
    const d = document.createElement('div');
    d.className = 'pk-empty';
    d.textContent = '读取对话失败：' + picker.error;
    list.appendChild(d);
    return;
  }
  const a = picker.app;
  const cur = targets[a.id];
  picker.options = buildOptions();
  const onlyFixed = picker.options.every((o) => o.kind !== 'session');
  if (onlyFixed && picker.query.trim()) {
    list.innerHTML = `<div class="pk-empty">没找到包含“${picker.query.trim()}”的对话</div>`;
    return;
  }
  picker.options.forEach((opt, i) => {
    const row = document.createElement('div');
    row.className = 'pk-row' + (opt.kind === 'current' ? ' current' : '')
      + (i === picker.active ? ' active' : '');
    row.dataset.idx = String(i);
    const t = document.createElement('div');
    t.className = 'pk-t';
    if (opt.kind === 'session') {
      if (picker.numbered) t.appendChild(document.createTextNode(`${i + 1}. `));
      const al = aliasOf(a.id, opt.session.id);
      if (al) {
        const badge = document.createElement('span');
        badge.className = 'pk-a';
        badge.textContent = al;
        t.appendChild(badge);
      }
    }
    t.appendChild(document.createTextNode(opt.title));
    const s = document.createElement('div');
    s.className = 'pk-s';
    s.textContent = opt.sub;
    row.appendChild(t);
    row.appendChild(s);
    const isSel = (opt.kind === 'session' && cur && cur.sessionId === opt.session.id)
      || (opt.kind === 'last' && cur && cur.sessionId);
    if (isSel) {
      const ck = document.createElement('div');
      ck.className = 'pk-ck';
      ck.textContent = '✓';
      row.appendChild(ck);
    }
    row.addEventListener('mousemove', () => {
      if (picker.active !== i) { picker.active = i; highlightRows(); }
    });
    row.addEventListener('click', () => chooseOption(i));
    list.appendChild(row);
  });
}

function highlightRows() {
  const rows = $('pkList').querySelectorAll('.pk-row');
  rows.forEach((r) => {
    const i = Number(r.dataset.idx);
    r.classList.toggle('active', i === picker.active);
    if (i === picker.active) r.scrollIntoView({ block: 'nearest' });
  });
}

function closePicker() {
  if (!picker.open) return;
  if (state.listening && state.purpose === 'select') abortListening();
  picker.open = false;
  picker.app = null;
  picker.sessions = [];
  picker.options = [];
  picker.filterIds = null;
  picker.numbered = false;
  picker.pendingText = null;
  picker.query = '';
  $('picker').hidden = true;
  $('home').hidden = false;
  setPkFoot(DEFAULT_PK_FOOT, '');
  setVoiceBtn(false);
  window.voicehub.setPickerOpen(false);
  if (!state.listening) {
    setDot('');
    setStatus(DEFAULT_HINT);
  }
  updateHomeAsrHint();
}

function buildTarget(s) {
  return { sessionId: s.id, title: s.title, project: s.project || '', query: s.query || s.title || '', updated_at: s.updated_at || 0 };
}

// 只更新目标（写 state.json + 按钮标签），不开始听、不关面板
async function setTargetOnly(appId, target) {
  if (target && target.sessionId) targets[appId] = target;
  else delete targets[appId];
  updateTargetLabel(appId);
  try { await window.voicehub.setTarget(appId, target || null); } catch (_) {}
}

// 把选中的目标写进 state.json，并按平时的方式开始听要说的话；
// pendingText 有值时（开头说“在XX对话里，…”，正文已经说了）直接切过去把这段话发出去。
async function applyTargetAndListen(appId, target, pendingText) {
  const rem = String(pendingText || '').trim();
  await setTargetOnly(appId, target);
  closePicker();
  if (state.listening) abortListening();
  if (rem) {
    state.busy = true;
    const label = target && target.sessionId ? (aliasOf(appId, target.sessionId) || target.title || '对话') : '';
    setStatus(`已切到 ${appName(appId)}${label ? ' · 《' + label + '》' : ''}：${rem}`);
    await deliverText(appId, rem, target || null);
    state.busy = false;
    return;
  }
  startListening(appId, target || null, { purpose: 'message' });
}

async function chooseSessionObj(appId, s, pendingText) {
  if (!s) return;
  await applyTargetAndListen(appId, buildTarget(s), pendingText);
}

async function chooseOption(idx) {
  if (!picker.open || !picker.app) return;
  if (state.busy) return;
  const opt = picker.options[idx];
  if (!opt) return;
  const appId = picker.app.id;
  const pending = picker.pendingText;
  let target = null;
  if (opt.kind === 'session') {
    target = buildTarget(opt.session);
  } else if (opt.kind === 'last') target = targets[appId] || null;
  // “当前对话”= target null
  await applyTargetAndListen(appId, target, pending);
}

async function ensureMic() {
  if (state.stream && state.stream.active) return state.stream;
  state.stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
  });
  return state.stream;
}

function teardownAudio() {
  if (state.maxTimer) { clearTimeout(state.maxTimer); state.maxTimer = null; }
  try { if (state.proc) state.proc.onaudioprocess = null; } catch (_) {}
  try { if (state.src) state.src.disconnect(); } catch (_) {}
  try { if (state.proc) state.proc.disconnect(); } catch (_) {}
  try { if (state.ctx && state.ctx.state !== 'closed') state.ctx.close(); } catch (_) {}
  state.ctx = null; state.src = null; state.proc = null;
}

function concat(arr) {
  let len = 0;
  for (const c of arr) len += c.length;
  const out = new Float32Array(len);
  let off = 0;
  for (const c of arr) { out.set(c, off); off += c.length; }
  return out;
}

function resampleTo16k(f32, sr) {
  if (sr === 16000) return f32;
  const ratio = sr / 16000;
  const n = Math.max(1, Math.floor(f32.length / ratio));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * ratio;
    const i0 = Math.floor(p);
    const i1 = Math.min(i0 + 1, f32.length - 1);
    const w = p - i0;
    out[i] = f32[i0] * (1 - w) + f32[i1] * w;
  }
  return out;
}

function f32ToB64(f32) {
  const u8 = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength);
  let s = '';
  const step = 0x8000;
  for (let i = 0; i < u8.length; i += step) {
    s += String.fromCharCode.apply(null, u8.subarray(i, i + step));
  }
  return btoa(s);
}

async function onButton(appId) {
  if (state.busy) return;
  if (state.listening) {
    if (state.appId === appId) { stopListening(); return; }
    abortListening();
  }
  await startListening(appId, targets[appId] || null);
}

function abortListening() {
  const old = state.appId;
  const purpose = state.purpose;
  state.listening = false;
  state.purpose = 'message';
  state.chunks = [];
  state.target = null;
  teardownAudio();
  if (old) idle(old);
  state.appId = null;
  setDot('');
  if (purpose === 'select') {
    setVoiceBtn(false);
    if (picker.open) setPkFoot(DEFAULT_PK_FOOT, '');
  }
  if (old && !picker.open) setStatus(DEFAULT_HINT);
}

async function startListening(appId, target, opts) {
  opts = opts || {};
  const purpose = opts.purpose === 'select' ? 'select' : 'message';
  target = target || null;
  try {
    await ensureMic();
  } catch (e) {
    const msg = '没拿到麦克风：' + (e && e.message ? e.message : e);
    if (purpose === 'select') { setVoiceBtn(false); setPkFoot(msg, 'err'); }
    else setStatus(msg, 'err');
    return;
  }
  let ctx;
  try { ctx = new AudioContext({ sampleRate: 16000 }); }
  catch (_) { ctx = new AudioContext(); }
  try { if (ctx.state === 'suspended') await ctx.resume(); } catch (_) {}
  state.ctx = ctx;
  state.sr = ctx.sampleRate;
  state.src = ctx.createMediaStreamSource(state.stream);
  state.proc = ctx.createScriptProcessor(4096, 1, 1);
  state.chunks = [];
  state.speechStarted = false;
  state.silent = 0;
  state.total = 0;
  state.appId = appId;
  state.target = target;
  state.purpose = purpose;
  state.listening = true;

  const isSelect = purpose === 'select';
  const silenceSec = isSelect ? 1.0 : 1.5;
  const maxSec = isSelect ? 12 : 30;
  const sr = ctx.sampleRate;
  state.proc.onaudioprocess = (e) => {
    if (!state.listening) return;
    const inp = e.inputBuffer.getChannelData(0);
    const chunk = new Float32Array(inp.length);
    chunk.set(inp);
    state.chunks.push(chunk);
    state.total += chunk.length;
    let sum = 0;
    for (let i = 0; i < chunk.length; i++) sum += chunk[i] * chunk[i];
    const rms = Math.sqrt(sum / chunk.length);
    if (rms > 0.012) { state.speechStarted = true; state.silent = 0; }
    else if (state.speechStarted) { state.silent += chunk.length; }
    if (state.speechStarted && state.silent / sr > silenceSec) setTimeout(() => stopListening(), 0);
    else if (state.total / sr > maxSec) setTimeout(() => stopListening(), 0);
  };
  state.src.connect(state.proc);
  state.proc.connect(ctx.destination);

  // 兜底：不管音频回调有没有来，最长 maxSec 秒一定结束聆听
  if (state.maxTimer) clearTimeout(state.maxTimer);
  state.maxTimer = setTimeout(() => { if (state.listening) stopListening(); }, maxSec * 1000);

  if (isSelect) {
    mark(appId, 'listening', '听对话名…');
    setDot('listening');
    setVoiceBtn(true);
    const hasPending = !!(picker.pendingText && picker.pendingText.trim());
    const hint = (picker.filterIds && picker.filterIds.length)
      ? (hasPending
        ? '正在听… 说序号（如「第二个」）或直接点选；选好后自动把剩下的话发出去'
        : '正在听… 说序号（如「第二个」）或另一个对话名；也可以直接点下面')
      : '正在听… 说出对话名或别名（如「网申」），也可以直接点下面的对话';
    setPkFoot(hint, 'listening');
  } else {
    mark(appId, 'listening', '正在听…');
    setDot('listening');
    const tg = target && target.title ? `《${target.title}》` : '';
    setStatus(`正在听 · 对 ${appName(appId)}${tg} 说话，再点一下按钮结束`);
  }
}

async function stopListening() {
  if (!state.listening) return;
  state.listening = false;
  const appId = state.appId;
  const target = state.target;
  const purpose = state.purpose || 'message';
  state.appId = null;
  state.target = null;
  state.purpose = 'message';
  const sr = state.sr;
  const chunks = state.chunks;
  const speech = state.speechStarted;
  const total = state.total;
  teardownAudio();
  state.chunks = [];
  setDot('');

  if (!appId) return;
  if (!speech || total / sr < 0.25) {
    idle(appId);
    if (purpose === 'select') {
      setVoiceBtn(false);
      if (picker.open && picker.app && picker.app.id === appId) {
        setPkFoot('没听到声音，再说一次，或直接点下面的对话', '');
      }
      return;
    }
    setStatus('没听到声音，再点一次按钮说');
    return;
  }

  let f32 = concat(chunks);
  f32 = resampleTo16k(f32, sr);
  const dur = (f32.length / 16000).toFixed(1);

  state.busy = true;
  if (purpose === 'select') {
    mark(appId, 'busy', '匹配对话…');
    setDot('busy');
    setVoiceBtn(false);
    setPkFoot(`识别中…（${dur} 秒）`, 'busy');
  } else {
    mark(appId, 'busy', '识别中…');
    setDot('busy');
    setStatus(`识别中…（${dur} 秒）`);
  }

  let r;
  try { r = await window.voicehub.recognize(f32ToB64(f32)); }
  catch (e) { r = { ok: false, error: String(e) }; }

  if (!r || !r.ok) {
    mark(appId, 'err', '识别失败', 'asr');
    state.busy = false;
    if (purpose === 'select') {
      setVoiceBtn(false);
      setPkFoot('识别失败：' + asrErrText((r && r.error) || '未知错误'), 'err');
    } else {
      setStatus('识别失败：' + asrErrText((r && r.error) || '未知错误'), 'err');
    }
    return;
  }
  const text = (r.text || '').trim();
  if (!text) {
    idle(appId);
    setDot('');
    state.busy = false;
    if (purpose === 'select') {
      setVoiceBtn(false);
      setPkFoot('没识别出文字，再说一次或直接点选', '');
    } else {
      setStatus('没识别出文字，再说一次');
    }
    return;
  }

  if (purpose === 'select') {
    setPkFoot(`识别：${text}`, 'busy');
    await handleSelectText(appId, text);
    return;
  }

  await handleMessageText(appId, text, target);
  state.busy = false;
}

// 识别出正文后的处理：句首若是“新开一个对话/工作空间”“在XX那个对话里，…/帮我选XX/切换到XX，…”
// 就新建对话或自动切对话，剩下的正文照常发送；只说了新开/选对话就把目标切好后继续听内容。
async function handleMessageText(appId, text, target) {
  setStatus(`识别：${text}`);
  // 句首直接说“新开一个对话 / 重新新建一个会话 / 新开一个工作空间”
  let nc = null;
  try { nc = await window.voicehub.parseNewChat(text); } catch (_) { nc = null; }
  if (nc && nc.hit) {
    await handleNewChatIntent(appId, nc);
    return;
  }
  let sendText = text;
  let sendTarget = target;
  // 句首直接说“在XX那个对话里，…”“帮我选XX”“切换到XX，…”：自动切对话，把剩下的正文发出去
  const appDef = apps.find((x) => x.id === appId);
  if (appDef && appDef.sessions) {
    mark(appId, 'busy', '识别对话…');
    let pre = null;
    try { pre = await window.voicehub.parseSelection(appId, text); } catch (_) { pre = null; }
    if (pre && pre.hit && pre.mode === 'direct' && pre.best && pre.best.session) {
      const t2 = buildTarget(pre.best.session);
      await setTargetOnly(appId, t2);
      const label = aliasOf(appId, t2.sessionId) || t2.title || '对话';
      if (!pre.remainder) {
        // 只说了选对话：切完继续听要发送的内容
        state.busy = false;
        setStatus(`已切到 ${appName(appId)} · 《${label}》：直接说要发送的内容`, 'ok');
        startListening(appId, t2, { purpose: 'message' });
        return;
      }
      sendText = pre.remainder;
      sendTarget = t2;
      setStatus(`听到「${pre.name || ''}」→ 切到《${label}》：${sendText}`);
    } else if (pre && pre.hit && pre.mode === 'candidates' && pre.candidates && pre.candidates.length) {
      state.busy = false;
      await openPrefixCandidates(appId, pre);
      return;
    }
  }
  // 上一句只说了“新开一个对话”：这句直接发给刚新建的对话，别再新建一次
  const fresh = !!freshComposer[appId];
  delete freshComposer[appId];
  await deliverText(appId, sendText, sendTarget, (fresh && !(sendTarget && sendTarget.sessionId)) ? { homeComposer: true } : undefined);
  state.busy = false;
}

const NC_ERR = {
  window_not_found: '找不到窗口，也没能启动它，检查 config.json 里的路径',
  python_spawn_failed: 'Python 启动失败',
  deliver_failed: '投递失败',
  switch_failed: '切换对话失败（目标对话没找到，或客户端没响应）',
  cdp_unavailable: '客户端的调试端口没起来，语音控制不了它',
  cdp_target_not_ready: '客户端的调试页面没准备好，稍后再试',
  page_not_ready: '客户端页面没加载出来，稍后再试',
  new_chat_failed: '新开对话失败（客户端没响应，或界面结构变了）',
  new_button_missing: '新开对话失败：客户端里没找到“新建对话”按钮',
  new_chat_timeout: '新开对话超时：客户端没有切到新对话',
  new_chat_unsupported: '这个客户端还不支持语音新开对话',
  input_missing: '新开对话失败：新对话的输入框没出现',
  folder_dialog_failed: '没弹出“选择文件夹”对话框（WorkBuddy 页面可能变了）',
  bad_result: '新开对话失败：客户端返回异常'
};
function ncErrText(code) { return NC_ERR[code] || code || '未知错误'; }

// 语音“新开一个对话 / 新开一个工作空间”：
//  - 有剩余正文：新建完直接把正文发出去（工作空间先弹文件夹选择框，企微/WorkBuddy 才支持）
//  - 没剩余正文：只新建，停在输入框，接着听下一句（下一句直接发到新对话）
async function handleNewChatIntent(appId, nc) {
  const appDef = apps.find((x) => x.id === appId);
  const kind = (appDef && appDef.sessions) || '';
  let folder = '';
  if (nc.mode === 'workspace') {
    if (kind !== 'workbuddy') {
      setStatus(`${appName(appId)} 没有“工作空间/分组”，改成新开一个对话`, '');
    } else {
      setStatus('请选择要作为新工作空间的文件夹…');
      let pk = null;
      try { pk = await window.voicehub.pickWorkspaceFolder(); } catch (e) { pk = { ok: false, error: String(e) }; }
      if (!pk || !pk.ok) {
        state.busy = false;
        if (pk && pk.cancelled) setStatus('已取消新建工作空间，什么都没动', '');
        else setStatus('新建工作空间失败：' + ((pk && pk.error) || '打不开文件夹选择框'), 'err');
        return;
      }
      folder = pk.folder;
    }
  }
  const rem = String(nc.remainder || '').trim();
  await setTargetOnly(appId, null);
  delete freshComposer[appId];
  if (!rem) {
    // 只说了新开：只新建，停在输入框等下一句
    mark(appId, 'busy', folder ? '新建工作空间…' : '新建对话…');
    let r;
    try { r = await window.voicehub.newChat(appId, folder ? { workspaceFolder: folder } : {}); }
    catch (e) { r = { ok: false, error: String(e) }; }
    if (r && r.ok) {
      mark(appId, 'ok', folder ? '已建工作空间' : '已新开对话', 'ok');
      freshComposer[appId] = true;
      setStatus(folder
        ? `已在 ${appName(appId)} 新建工作空间（${folder}）：直接说要发送的内容`
        : `已在 ${appName(appId)} 新开对话：直接说要发送的内容`, 'ok');
      state.busy = false;
      startListening(appId, null, { purpose: 'message' });
    } else {
      mark(appId, 'err', '新建失败', 'deliver');
      setStatus('新开失败：' + ncErrText((r && r.error) || 'unknown'), 'err');
      state.busy = false;
    }
    return;
  }
  if (folder) setStatus(`${nc.phrase || '新开'} → 新开工作空间（${folder}）并发送：${rem}`);
  else setStatus(`${nc.phrase || '新开'} → 新开对话并发送：${rem}`);
  const opts = { newChat: true };
  if (folder) opts.workspaceFolder = folder;
  await deliverText(appId, rem, null, opts);
  state.busy = false;
}

async function deliverText(appId, text, target, opts) {
  opts = opts || {};
  const isNew = !!opts.newChat;
  mark(appId, 'busy', isNew ? (opts.workspaceFolder ? '新建工作空间…' : '新建对话…') : (target && target.title ? '切换对话…' : '发送中…'));
  let d;
  try { d = await window.voicehub.deliver(appId, text, target, opts); }
  catch (e) { d = { ok: false, error: String(e) }; }

  if (d && d.ok) {
    if (isNew) {
      mark(appId, 'ok', opts.workspaceFolder ? '已建空间并发送' : '已新开并发送', 'ok');
      setStatus(`已在 ${appName(appId)} 新开${opts.workspaceFolder ? `工作空间（${opts.workspaceFolder}）` : '对话'}并发送：${text}`, 'ok');
    } else {
      mark(appId, 'ok', '已发送', 'ok');
      const tg = target && target.title ? ` · 《${target.title}》` : '';
      setStatus(`已发给 ${appName(appId)}${tg}：${text}`, 'ok');
    }
    setTimeout(() => {
      const st = appState.get(appId);
      if (st && st.cls === 'ok') idle(appId);
    }, 2400);
  } else {
    mark(appId, 'err', isNew ? '新建失败' : '发送失败', 'deliver');
    const code = (d && d.error) || 'unknown';
    setStatus((isNew ? '新开失败：' : '发送失败：') + ncErrText(code), 'err');
  }
  return d;
}

// 语音选对话：识别出的话 → 本地匹配 → 直接切 / 给候选 / 命令
async function handleSelectText(appId, text) {
  if (!picker.open || !picker.app || picker.app.id !== appId) {
    state.busy = false;
    idle(appId);
    setDot('');
    return;
  }
  // 列表还在加载（比如豆包正在自动重启）：先等它加载完再匹配，别让用户白说
  if (picker.loading) {
    setPkFoot('正在读取对话列表，稍等…', 'busy');
    const t0 = Date.now();
    while (picker.loading && picker.open && picker.app && picker.app.id === appId && Date.now() - t0 < 30000) {
      await sleep(150);
    }
    if (!picker.open || !picker.app || picker.app.id !== appId) {
      state.busy = false;
      idle(appId);
      setDot('');
      return;
    }
  }
  // 选对话面板里说「新开一个对话 / 新对话，…」：直接新建（开头已说的正文一并带过去）
  let nc = null;
  try { nc = await window.voicehub.parseNewChat(text); } catch (_) { nc = null; }
  if (nc && nc.hit) {
    const pending = String(picker.pendingText || '').trim();
    const rem = String(nc.remainder || '').trim() || pending;
    closePicker();
    await handleNewChatIntent(appId, Object.assign({}, nc, { remainder: rem }));
    return;
  }
  if (picker.error || !picker.sessions.length) {
    state.busy = false;
    idle(appId);
    setDot('');
    setVoiceBtn(false);
    setPkFoot(picker.error ? ('读取对话失败：' + picker.error) : '没读到对话列表，请稍后再试', 'err');
    return;
  }

  let res;
  try { res = await window.voicehub.matchSession(appId, text, picker.sessions); }
  catch (e) { res = { error: String(e) }; }
  state.busy = false;
  // 匹配期间用户可能已经返回/关闭了面板，别再偷偷切对话
  if (!picker.open || !picker.app || picker.app.id !== appId) {
    idle(appId);
    setDot('');
    setVoiceBtn(false);
    return;
  }
  if (!res || res.error) {
    idle(appId);
    setDot('');
    setVoiceBtn(false);
    setPkFoot('匹配对话失败：' + ((res && res.error) || '未知错误'), 'err');
    return;
  }

  if (res.mode === 'command') {
    if (res.command === 'cancel') {
      idle(appId);
      setDot('');
      setVoiceBtn(false);
      closePicker();
      return;
    }
    if (res.command === 'current') { await applyTargetAndListen(appId, null, picker.pendingText); return; }
    if (res.command === 'latest') { await chooseSessionObj(appId, picker.sessions[0], picker.pendingText); return; }
  }

  if (res.mode === 'ordinal') {
    const sessionOpts = picker.options.map((o, i) => ({ o, i })).filter((x) => x.o.kind === 'session');
    const hit = sessionOpts[res.index];
    if (hit) { await chooseOption(hit.i); return; }
    idle(appId);
    setDot('');
    setVoiceBtn(false);
    setPkFoot(`列表里没有第 ${res.index + 1} 个对话，换个说法或直接点选`, 'err');
    return;
  }

  if (res.mode === 'direct' && res.best && res.best.session) {
    await chooseSessionObj(appId, res.best.session, picker.pendingText);
    return;
  }

  if (res.mode === 'candidates' && res.candidates && res.candidates.length) {
    const ids = res.candidates.map((c) => c.id).filter((id) => picker.sessions.some((s) => s.id === id));
    if (ids.length === 1) {
      await chooseSessionObj(appId, picker.sessions.find((s) => s.id === ids[0]), picker.pendingText);
      return;
    }
    picker.filterIds = ids;
    picker.numbered = true;
    picker.query = '';
    $('pkSearch').value = '';
    picker.active = 0;
    renderPicker();
    idle(appId);
    setDot('');
    setVoiceBtn(false);
    const names = res.candidates.slice(0, 3).map((c) => c.alias || c.title).join(' / ');
    setPkFoot(`听到「${text}」→ ${names}：说“第2个”这种序号，或直接点选`, 'listening');
    // 自动再听一轮：方便直接说“第二个”或换个名字；没说话会自动停
    setTimeout(() => {
      if (picker.open && picker.app && picker.app.id === appId && !state.busy && !state.listening) {
        startListening(appId, null, { purpose: 'select' });
      }
    }, 500);
    return;
  }

  idle(appId);
  setDot('');
  setVoiceBtn(false);
  setPkFoot(`没听清或没找到「${text}」：再说一次，或直接点选`, 'err');
}

// ---------- 语音识别模型面板：轻量 / 中等 / 大，按需下载并切换 ----------
function fmtBytes(n) {
  if (!n || n < 0) return '0 B';
  if (n >= 1024 * 1024 * 1024) return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  if (n >= 1024 * 1024) return Math.round(n / (1024 * 1024)) + ' MB';
  if (n >= 1024) return Math.round(n / 1024) + ' KB';
  return Math.round(n) + ' B';
}
function fmtSpeed(bps) {
  if (!bps || bps < 1) return '0 KB/s';
  if (bps >= 1024 * 1024) return (bps / (1024 * 1024)).toFixed(1) + ' MB/s';
  return Math.round(bps / 1024) + ' KB/s';
}
function fmtEta(done, total, speed) {
  if (!speed || speed < 1 || !total || total <= done) return '';
  const sec = Math.round((total - done) / speed);
  if (sec < 60) return `剩 ${sec} 秒`;
  const m = Math.floor(sec / 60), s = sec % 60;
  return `剩 ${m} 分${s ? ' ' + s + ' 秒' : ''}`;
}
function setMdFoot(text, kind) {
  const f = $('mdFoot');
  if (!f) return;
  f.textContent = text || DEFAULT_MD_FOOT;
  f.className = kind || '';
}
function asrErrText(code) {
  if (code === 'no_model') return '还没安装语音模型，点右上角「模型」下载';
  if (code === 'asr_not_ready') return '识别服务还没准备好（模型加载中），稍等几秒再试';
  if (code === 'asr_restarting') return '识别服务正在切换模型，稍等几秒再试';
  return code || '未知错误';
}

async function loadModels() {
  let r;
  try { r = await window.voicehub.listModels(); } catch (e) { r = { ok: false, error: String(e) }; }
  modelsPanel.loading = false;
  if (!r || !r.ok) {
    modelsPanel.error = (r && r.error) || '读取失败';
    if (modelsPanel.open) renderModels();
    return;
  }
  modelsPanel.error = '';
  modelsPanel.models = r.models || [];
  modelsPanel.selected = r.selected || '';
  modelsPanel.asr = r.asr || null;
  modelsPanel.python = r.python || '';
  modelsPanel.modelsDir = r.modelsDir || '';
  state.asr = r.asr || null;
  for (const m of modelsPanel.models) {
    const cur = modelEvents[m.id];
    const liveProg = m.progress && m.progress.status === 'downloading';
    if (liveProg) { modelEvents[m.id] = m.progress; }
    else if (cur && cur.status === 'downloading') { delete modelEvents[m.id]; }
  }
  if (modelsPanel.open) renderModels();
  updateHomeAsrHint();
}

async function openModels() {
  if (modelsPanel.open) return;
  if (picker.open) closePicker();
  if (state.listening) abortListening();
  modelsPanel.open = true;
  modelsPanel.loading = !modelsPanel.models.length;
  modelsPanel.error = '';
  $('home').hidden = true;
  $('picker').hidden = true;
  $('models').hidden = false;
  window.voicehub.setPickerOpen(true);
  setMdFoot('', '');
  renderModels();
  await loadModels();
}

function closeModels() {
  if (!modelsPanel.open) return;
  modelsPanel.open = false;
  $('models').hidden = true;
  $('home').hidden = false;
  window.voicehub.setPickerOpen(false);
  if (!state.listening) { setDot(''); setStatus(DEFAULT_HINT); }
  updateHomeAsrHint();
}

function updateHomeAsrHint() {
  const st = state.asr;
  if (!modelsPanel.open && !picker.open) {
    if (st && st.status === 'missing') {
      if (!state.listening && !state.busy) setStatus('还没安装语音模型：点右上角「模型」下载（轻量 229MB 起）', 'err');
      asrHintActive = true;
      return;
    }
    if (asrHintActive) {
      asrHintActive = false;
      if (!state.listening && !state.busy) setStatus(DEFAULT_HINT);
    }
  }
}

function modelAsrHint(m) {
  const asr = modelsPanel.asr;
  if (!m.selected || !asr || asr.selected !== m.id) return null;
  if (asr.status === 'missing') return { text: '当前模型未安装：点「下载」', kind: 'err' };
  if (asr.status === 'fallback') {
    return { text: 'Python 识别环境启动失败，正在回退轻量模型（检查 config.json 的 asr.python 与显卡驱动）', kind: 'warn' };
  }
  if (asr.status === 'error') return { text: '识别服务启动失败：' + (asr.error || '未知错误'), kind: 'err' };
  if (asr.status === 'loading' || asr.status === 'restarting' || asr.status === 'starting') {
    return { text: m.engine === 'python' ? '识别服务加载中…（首次加载 Qwen 约 10~60 秒）' : '识别服务加载中…', kind: '' };
  }
  if (asr.status === 'ready' && asr.model && asr.model !== m.id) {
    return { text: `所选模型没起来，当前实际在用：${asr.model}`, kind: 'warn' };
  }
  return null;
}

function renderModels() {
  const list = $('mdList');
  if (!list) return;
  list.innerHTML = '';
  if (modelsPanel.loading) {
    list.innerHTML = '<div class="pk-empty">正在读取模型信息…</div>';
    return;
  }
  if (modelsPanel.error) {
    const d = document.createElement('div');
    d.className = 'pk-empty';
    d.textContent = '读取模型失败：' + modelsPanel.error;
    list.appendChild(d);
    return;
  }
  for (const m of modelsPanel.models) {
    const ev = modelEvents[m.id] || null;
    const downloading = !!(ev && ev.status === 'downloading');
    const card = document.createElement('div');
    card.className = 'md-card' + (m.selected ? ' selected' : '');
    card.dataset.id = m.id;

    const row = document.createElement('div');
    row.className = 'md-row1';
    const tier = document.createElement('span');
    tier.className = 'md-tier ' + m.tier;
    tier.textContent = m.tierLabel;
    const name = document.createElement('span');
    name.className = 'md-name';
    name.textContent = m.name;
    row.appendChild(tier);
    row.appendChild(name);
    if (downloading) {
      const btn = document.createElement('button');
      btn.className = 'md-btn danger';
      btn.textContent = '取消';
      btn.addEventListener('click', () => cancelModelDownload(m.id));
      row.appendChild(btn);
    } else if (m.installed && m.selected) {
      const used = document.createElement('span');
      used.className = 'md-used';
      used.textContent = '✓ 使用中';
      row.appendChild(used);
    } else if (m.installed) {
      const btn = document.createElement('button');
      btn.className = 'md-btn';
      btn.textContent = '使用';
      btn.addEventListener('click', () => selectModelClick(m.id));
      row.appendChild(btn);
    } else {
      const btn = document.createElement('button');
      btn.className = 'md-btn';
      btn.textContent = '下载';
      btn.addEventListener('click', () => downloadModelClick(m.id));
      row.appendChild(btn);
    }
    card.appendChild(row);

    const desc = document.createElement('div');
    desc.className = 'md-desc';
    desc.textContent = m.desc;
    card.appendChild(desc);

    const st = document.createElement('div');
    let txt = '', kind = '';
    if (downloading && ev) {
      const pct = Math.max(0, Math.min(100, ev.percent || 0));
      const eta = fmtEta(ev.done || 0, ev.total || m.totalBytes, ev.speed);
      txt = `下载中 ${pct.toFixed(1)}%（${fmtBytes(ev.done || 0)} / ${fmtBytes(ev.total || m.totalBytes)}）· ${fmtSpeed(ev.speed)}` + (eta ? ' · ' + eta : '');
      kind = 'warn';
    } else if (ev && ev.status === 'error') {
      txt = '下载失败：' + (ev.error || '未知错误') + '（点「下载」重试，已下好的部分会续传）';
      kind = 'err';
    } else if (ev && ev.status === 'cancelled') {
      txt = '已取消下载（已下好的部分会保留，下次继续）';
    } else if (m.installed) {
      txt = `约 ${m.approx} · 已安装` + (m.selected ? ' · 当前选择' : '');
      kind = m.selected ? 'ok' : '';
    } else {
      txt = `约 ${m.approx} · 未安装`;
    }
    st.textContent = txt;
    st.className = 'md-state' + (kind ? ' ' + kind : '');
    card.appendChild(st);

    if (downloading && ev) {
      const prog = document.createElement('div');
      prog.className = 'md-prog';
      const bar = document.createElement('i');
      bar.style.width = Math.max(0, Math.min(100, ev.percent || 0)).toFixed(1) + '%';
      prog.appendChild(bar);
      card.appendChild(prog);
    }

    const ah = modelAsrHint(m);
    if (ah) {
      const line = document.createElement('div');
      line.textContent = ah.text;
      line.className = 'md-state' + (ah.kind ? ' ' + ah.kind : '');
      card.appendChild(line);
    }
    if (m.requires && m.requires.includes('python') && !modelsPanel.python) {
      const line = document.createElement('div');
      line.textContent = '需要 Python 识别环境：把 config.json 的 asr.python 指向装好 torch / transformers 的 Python（见 README）';
      line.className = 'md-state warn';
      card.appendChild(line);
    }
    list.appendChild(card);
  }
}

async function downloadModelClick(id) {
  const m = modelsPanel.models.find((x) => x.id === id);
  if (!m) return;
  modelEvents[id] = { id, status: 'downloading', percent: 0, done: 0, total: m.totalBytes, speed: 0, file: '' };
  setMdFoot(`开始下载 ${m.name}（约 ${m.approx}）…`, '');
  renderModels();
  let res;
  try { res = await window.voicehub.downloadModel(id); }
  catch (e) { res = { ok: false, error: String(e) }; }
  if (res && res.ok) {
    delete modelEvents[id];
    setMdFoot(`${m.name} 下载完成` + (m.selected ? '，正在启动识别服务…' : '，点「使用」切换到它'), 'ok');
  } else if (res && res.error === 'cancelled') {
    setMdFoot('已取消下载（已下好的部分会保留，下次继续）', '');
  } else if (res && res.error === 'already_downloading') {
    setMdFoot('这个模型正在下载中…', 'warn');
  } else {
    setMdFoot('下载失败：' + ((res && res.error) || '未知错误'), 'err');
  }
  await loadModels();
}

async function cancelModelDownload(id) {
  try { await window.voicehub.cancelModelDownload(id); } catch (_) {}
  setMdFoot('正在取消…', '');
}

async function selectModelClick(id) {
  const m = modelsPanel.models.find((x) => x.id === id);
  let res;
  try { res = await window.voicehub.selectModel(id); }
  catch (e) { res = { ok: false, error: String(e) }; }
  if (!res || !res.ok) {
    const map = {
      not_installed: '模型还没下载完，先点「下载」',
      config_save_failed: '写入 config.json 失败',
      unknown_model: '未知模型'
    };
    setMdFoot('切换失败：' + ((res && map[res.error]) || (res && res.error) || '未知错误'), 'err');
    await loadModels();
    return;
  }
  modelsPanel.selected = id;
  const needPy = m && m.requires && m.requires.includes('python');
  setMdFoot(`已切换到 ${m ? m.name : id}，识别服务正在重启…` + (needPy ? '（Python 引擎首次加载较慢，失败会自动回退轻量模型）' : ''), '');
  await loadModels();
}

window.addEventListener('keydown', (e) => {
  if (modelsPanel.open) {
    if (e.key === 'Escape') { e.preventDefault(); closeModels(); }
    return;
  }
  if (picker.open) {
    if (e.key === 'Escape') { e.preventDefault(); closePicker(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); picker.active = Math.min(picker.options.length - 1, picker.active + 1); highlightRows(); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); picker.active = Math.max(0, picker.active - 1); highlightRows(); return; }
    if (e.key === 'Enter') { e.preventDefault(); chooseOption(picker.active); return; }
    return;
  }
  if (e.key === 'Escape' && state.listening) abortListening();
});

(async function init() {
  try {
    const cfg = await window.voicehub.getConfig();
    apps = (cfg && cfg.apps) || [];
  } catch (e) { apps = []; }
  try { targets = (await window.voicehub.getTargets()) || {}; } catch (e) { targets = {}; }
  try { aliases = (await window.voicehub.getAliases()) || {}; } catch (e) { aliases = {}; }
  try {
    const mr = await window.voicehub.listModels();
    if (mr && mr.ok) {
      modelsPanel.models = mr.models || [];
      modelsPanel.selected = mr.selected || '';
      modelsPanel.asr = mr.asr || null;
      modelsPanel.python = mr.python || '';
      modelsPanel.modelsDir = mr.modelsDir || '';
      state.asr = mr.asr || null;
    }
  } catch (_) {}
  buildButtons();

  $('btnModels').addEventListener('click', () => openModels());
  $('mdClose').addEventListener('click', () => closeModels());
  $('mdDir').addEventListener('click', () => { try { window.voicehub.openModelsDir(); } catch (_) {} });
  $('pkClose').addEventListener('click', () => closePicker());
  $('pkVoice').addEventListener('click', () => {
    if (!picker.open || !picker.app || state.busy) return;
    if (state.listening && state.purpose === 'select') { abortListening(); return; }
    if (state.listening) abortListening();
    startListening(picker.app.id, null, { purpose: 'select' });
  });
  $('pkSearch').addEventListener('input', (e) => {
    if (state.listening && state.purpose === 'select') abortListening();
    if (picker.filterIds) { picker.filterIds = null; picker.numbered = false; }
    picker.query = e.target.value || '';
    renderPicker();
    const fi = picker.options.findIndex((o) => o.kind === 'session');
    if (fi >= 0) { picker.active = fi; highlightRows(); }
  });
  $('btnCfg').addEventListener('click', () => window.voicehub.openConfig());
  $('btnMin').addEventListener('click', () => window.voicehub.minimize());
  $('btnQuit').addEventListener('click', () => window.voicehub.quit());
  $('btnCloseAll').addEventListener('click', () => closeAll());
  window.voicehub.onHealth((data) => applyHealth(data));
  window.voicehub.onModelProgress((ev) => {
    if (!ev || !ev.id) return;
    if (ev.status === 'done') delete modelEvents[ev.id];
    else modelEvents[ev.id] = ev;
    if (modelsPanel.open) renderModels();
  });
  window.voicehub.onAsrStatus((st) => {
    state.asr = st || null;
    if (modelsPanel.open) { modelsPanel.asr = st; renderModels(); }
    updateHomeAsrHint();
  });
  updateRunningBar();
  updateHomeAsrHint();
})();
