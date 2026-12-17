// cdp_switch.js — 通过 Chrome DevTools 协议切到指定会话（DeepSeek Harness / 豆包桌面端）
// 用法: node cdp_switch.js --port 9334 --type dsh --session session-xxxx [--timeout 25000]
//       node cdp_switch.js --port 9335 --type doubao --session <conversationId> [--title <标题>] [--timeout 25000]
// 输出: 一行 JSON {"ok":true,...}
'use strict';
const http = require('http');

function arg(name, def) {
  const eq = '--' + name + '=';
  const bare = '--' + name;
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x.startsWith(eq)) return x.slice(eq.length);
    if (x === bare && i + 1 < argv.length) return argv[i + 1];
  }
  return def;
}
const port = Number(arg('port', '9334'));
const type = arg('type', 'dsh');
const sessionId = arg('session', '');
const titleArg = arg('title', '');
const timeout = Number(arg('timeout', '25000'));
const newFlag = /^(1|true|yes)$/i.test(String(arg('new', '')));

function getJson(path) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path, timeout: 2500 }, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 一个到页面 target 的 CDP 连接（同一条 WebSocket 上多发多收，支持多条命令）
class Page {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.seq = 0; this.pending = new Map(); }
  open(ms) {
    return new Promise((resolve, reject) => {
      let done = false;
      const ws = new WebSocket(this.wsUrl);
      const t = setTimeout(() => { if (!done) { done = true; try { ws.close(); } catch (_) {} reject(new Error('ws_open_timeout')); } }, ms || 5000);
      ws.onopen = () => { if (done) return; done = true; clearTimeout(t); this.ws = ws; resolve(this); };
      ws.onerror = () => { if (!done) { done = true; clearTimeout(t); reject(new Error('ws_error')); } };
      ws.onmessage = (ev) => {
        let m;
        try { m = JSON.parse(ev.data); } catch (_) { return; }
        if (m.id && this.pending.has(m.id)) {
          const p = this.pending.get(m.id);
          this.pending.delete(m.id);
          p.resolve(m);
        }
      };
      ws.onclose = () => {
        for (const [, p] of this.pending) p.resolve({ __closed: true });
        this.pending.clear();
        if (!done) { done = true; clearTimeout(t); reject(new Error('ws_closed')); }
      };
    });
  }
  send(method, params, ms) {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== 1) return reject(new Error('ws_not_open'));
      const id = ++this.seq;
      const t = setTimeout(() => { this.pending.delete(id); reject(new Error('cdp_timeout ' + method)); }, ms || 8000);
      this.pending.set(id, { resolve: (m) => { clearTimeout(t); resolve(m); } });
      try { this.ws.send(JSON.stringify({ id, method, params: params || {} })); }
      catch (e) { clearTimeout(t); this.pending.delete(id); reject(e); }
    });
  }
  async eval(expr, ms) {
    const m = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }, ms);
    if (m && m.__closed) throw new Error('ws_closed');
    if (m.result && m.result.exceptionDetails) {
      const ex = m.result.exceptionDetails;
      throw new Error('eval_exception: ' + ((ex.exception && ex.exception.description) || ex.text || 'unknown'));
    }
    return m.result && m.result.result ? m.result.result.value : undefined;
  }
  async click(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }
  close() { try { this.ws && this.ws.close(); } catch (_) {} }
}

// DeepSeek Harness：侧栏是 role=treeitem，行 click 即可切换
async function switchDsh(page) {
  const sid = String(sessionId || '');
  const prefixed = sid.startsWith('session:') ? sid : 'session:' + sid;
  const expr = `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const key = ${JSON.stringify(prefixed)};
    const sel = '[role=treeitem][data-row-key^="session:"]';
    const deadline = Date.now() + 18000;
    let rows = [];
    while (Date.now() < deadline) {
      rows = [...document.querySelectorAll(sel)];
      if (rows.length) break;
      await sleep(250);
    }
    let row = rows.find((r) => r.getAttribute('data-row-key') === key);
    if (!row) {
      // 收起的 workspace 分组先展开再找
      const closed = [...document.querySelectorAll('[role=treeitem][data-row-key^="workspace:"]')].filter((r) => r.getAttribute('aria-expanded') === 'false');
      for (const p of closed) { p.click(); await sleep(280); }
      rows = [...document.querySelectorAll(sel)];
      row = rows.find((r) => r.getAttribute('data-row-key') === key);
    }
    if (!row) return JSON.stringify({ ok: false, error: 'session_not_found', available: rows.map((r) => r.getAttribute('data-row-key')) });
    if (row.getAttribute('aria-selected') !== 'true') {
      row.click();
      await sleep(400);
    }
    return JSON.stringify({ ok: true, selected: (row.getAttribute('aria-selected') === 'true'), title: ((row.querySelector('span[class*=title]') || {}).innerText || '').trim() });
  })()`;
  const raw = await page.eval(expr, 25000);
  if (typeof raw === 'string') { try { return JSON.parse(raw); } catch (_) {} }
  return { ok: false, error: 'bad_result', raw: String(raw).slice(0, 200) };
}

// 豆包桌面端：侧栏会话项 data-testid=conversation-list-v2-item + data-conversation-id，
// 选中项带 data-conversation-active="true"；必须用 CDP 真实鼠标事件点击（JS click 不一定触发 React 路由）。
function doubaoFindExpr(sid, title) {
  return `(() => {
    const sid = ${JSON.stringify(String(sid || ''))};
    const title = ${JSON.stringify(String(title || ''))};
    const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
    const items = [...document.querySelectorAll('[data-testid="conversation-list-v2-item"]')];
    let el = sid ? items.find((e) => e.getAttribute('data-conversation-id') === sid) : null;
    let by = 'id';
    if (!el && title) {
      const exact = items.filter((e) => clean(e.innerText).startsWith(title));
      el = exact.find((e) => clean(e.innerText) === title) || exact[0] || null;
      by = 'title';
    }
    if (!el) return JSON.stringify({ found: false, count: items.length });
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return JSON.stringify({
      found: true, by,
      id: el.getAttribute('data-conversation-id') || '',
      active: el.getAttribute('data-conversation-active') === 'true',
      title: clean(el.innerText).slice(0, 120),
      x: r.left + r.width / 2, y: r.top + r.height / 2,
      vis: r.top >= 0 && r.bottom <= innerHeight && r.width > 0 && r.height > 0,
      count: items.length
    });
  })()`;
}

// 在侧栏滚动加载更多会话，直到目标出现或没有更多
async function doubaoFindScrolling(page, sid, title, deadline) {
  let hit = null;
  const parse = (raw) => { try { return JSON.parse(raw); } catch (_) { return null; } };

  // 0) 刚冷启动/还在加载时，等侧栏会话列表出来
  try {
    await page.eval(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const end = Date.now() + 14000;
      while (Date.now() < end) {
        if (document.querySelector('[data-testid="flow_chat_sidebar"]') && document.querySelector('[data-testid="conversation-list-v2-item"]')) return 'ready';
        await sleep(280);
      }
      return 'timeout';
    })()`, 16000);
  } catch (_) {}

  // 1) 先看当前已渲染的
  hit = parse(await page.eval(doubaoFindExpr(sid, title), 6000));
  if (hit && hit.found) return hit;

  // 2) 侧栏往下滚，逐屏加载历史会话
  for (let step = 0; step < 30 && Date.now() < deadline; step++) {
    const raw = await page.eval(`(() => {
      const sb = document.querySelector('[data-testid="flow_chat_sidebar"]');
      if (!sb) return JSON.stringify({ ok: false, error: 'sidebar_missing' });
      const sc = [...sb.querySelectorAll('[class*="overflow-y-auto"]')].filter((e) => e.scrollHeight > e.clientHeight + 20)[0]
        || [sb, ...sb.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 20).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]
        || null;
      if (!sc) return JSON.stringify({ ok: false, error: 'sidebar_scroller_missing' });
      if (${step} === 0) sc.scrollTop = 0;
      const before = sc.scrollTop;
      sc.scrollTop = sc.scrollTop + Math.max(140, Math.floor(sc.clientHeight * 0.8));
      return JSON.stringify({ ok: true, st: sc.scrollTop, before, sh: sc.scrollHeight, ch: sc.clientHeight, atBottom: sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4 });
    })()`, 6000);
    const s = parse(raw);
    if (!s || !s.ok) {
      // 没有侧栏滚动容器：只能按已渲染的找
      return hit && hit.found ? hit : { found: false, error: (s && s.error) || 'sidebar_missing', count: hit ? hit.count : 0 };
    }
    await sleep(650);
    hit = parse(await page.eval(doubaoFindExpr(sid, title), 6000));
    if (hit && hit.found) return hit;
    if (s.atBottom && s.before === s.st) {
      // 已经到底且滚不动了：再给懒加载一点时间，最后找一次
      await sleep(700);
      hit = parse(await page.eval(doubaoFindExpr(sid, title), 6000));
      if (hit && hit.found) return hit;
      break;
    }
  }
  return hit && hit.found ? hit : { found: false, count: hit ? hit.count : 0 };
}

// 没有指定会话（发给“当前打开的对话”）：只等聊天输入框渲染出来，确认页面已经能接收粘贴
async function waitDoubaoReady(page, ms) {
  const wait = Number(ms) || 12000;
  let raw;
  try {
    raw = await page.eval(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const end = Date.now() + ${wait};
      while (Date.now() < end) {
        const el = document.querySelector('[data-testid="chat_input_input"]') || document.querySelector('.ProseMirror');
        if (el && el.getBoundingClientRect().width > 20) {
          return JSON.stringify({ ok: true, ready: true, href: location.href, title: document.title });
        }
        await sleep(250);
      }
      return JSON.stringify({ ok: false, error: 'input_not_ready', href: location.href, title: document.title });
    })()`, wait + 4000);
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
  try { return JSON.parse(raw); } catch (_) { return { ok: false, error: 'bad_result' }; }
}

async function switchDoubao(page, deadline) {
  const hit = await doubaoFindScrolling(page, sessionId, titleArg, deadline);
  if (!hit || !hit.found) {
    return { ok: false, error: (hit && hit.error) || 'session_not_found', by: 'doubao', available_count: (hit && hit.count) || 0 };
  }
  const sid = hit.id || sessionId;
  const doneExpr = `(() => {
    const sid = ${JSON.stringify(String(sid || ''))};
    const title = ${JSON.stringify(String(titleArg || ''))};
    const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
    const items = [...document.querySelectorAll('[data-testid="conversation-list-v2-item"]')];
    let el = sid ? items.find((e) => e.getAttribute('data-conversation-id') === sid) : null;
    if (!el && title) el = items.find((e) => clean(e.innerText).startsWith(title));
    const header = clean((document.querySelector('[data-testid="editable_conversation_name"]') || {}).innerText || '');
    const active = !!(el && el.getAttribute('data-conversation-active') === 'true');
    const href = location.href;
    const hrefHit = !!sid && href.indexOf(sid) >= 0;
    return JSON.stringify({ active, hrefHit, href, header });
  })()`;
  const parse = (raw) => { try { return JSON.parse(raw); } catch (_) { return null; } };

  if (hit.active) {
    await sleep(350);
    const st = parse(await page.eval(doneExpr, 6000)) || {};
    return { ok: true, selected: true, already: true, title: hit.title, id: sid, href: st.href || '' };
  }
  if (!hit.vis) await sleep(200);
  await page.click(hit.x, hit.y);
  // 等切换生效：选中态 / URL 带回会话 id / 头部标题变化
  const end = Math.min(deadline, Date.now() + 9000);
  let st = null;
  while (Date.now() < end) {
    await sleep(420);
    try { st = parse(await page.eval(doneExpr, 6000)); } catch (_) { st = null; }
    if (st && (st.active || st.hrefHit)) break;
  }
  const ok = !!(st && (st.active || st.hrefHit));
  return {
    ok, selected: ok, title: hit.title, id: sid,
    href: (st && st.href) || '', header: (st && st.header) || '',
    clicked: [Math.round(hit.x), Math.round(hit.y)], by: hit.by
  };
}

// ---------- 新开对话（--new）：点客户端自己的“新建会话 / 新对话”按钮，等新对话的输入框就绪 ----------
async function newDoubao(page) {
  const raw = await page.eval(`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const btn = document.querySelector('[data-testid="create_conversation_button"]');
    if (!btn) return JSON.stringify({ ok: false, error: 'new_button_missing' });
    btn.click();
    const end = Date.now() + 9000;
    while (Date.now() < end) {
      const input = document.querySelector('[data-testid="chat_input_input"]') || document.querySelector('.ProseMirror');
      const active = [...document.querySelectorAll('[data-testid="conversation-list-v2-item"][data-conversation-active="true"]')];
      if (input && input.getBoundingClientRect().width > 20 && !active.length) {
        await sleep(260);
        // 聚焦新对话输入框并把光标放到末尾（后面由系统层 Ctrl+V 粘贴）
        try {
          let ed = document.querySelector('.ProseMirror');
          if (!ed) ed = input.isContentEditable ? input : (input.querySelector('[contenteditable="true"]') || input);
          try { ed.click(); } catch (_) {}
          try { ed.focus(); } catch (_) {}
          try {
            const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false);
            const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
          } catch (_) {}
          if (ed !== input) { try { input.focus(); } catch (_) {} }
        } catch (_) {}
        await sleep(120);
        return JSON.stringify({ ok: true, type: 'doubao', created: true, href: location.href });
      }
      await sleep(220);
    }
    return JSON.stringify({ ok: false, error: 'new_chat_timeout', href: location.href });
  })()`, 14000);
  try { return JSON.parse(raw); } catch (_) { return { ok: false, error: 'bad_result' }; }
}

async function newDsh(page) {
  const raw = await page.eval(`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const btn = document.querySelector('button.wtg9ga_newSession')
      || [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === '新建会话');
    if (!btn) return JSON.stringify({ ok: false, error: 'new_button_missing' });
    btn.click();
    await sleep(550);
    const input = document.querySelector('[contenteditable="true"]') || document.querySelector('textarea');
    if (!input) return JSON.stringify({ ok: false, error: 'input_missing' });
    try {
      try { input.click(); } catch (_) {}
      try { input.focus(); } catch (_) {}
      if (input.isContentEditable) {
        const r = document.createRange(); r.selectNodeContents(input); r.collapse(false);
        const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
      } else if (input.setSelectionRange) {
        const n = (input.value || '').length; input.setSelectionRange(n, n);
      }
    } catch (_) {}
    await sleep(120);
    const sel = document.querySelector('[role=treeitem][aria-selected=true]');
    return JSON.stringify({ ok: true, type: 'dsh', created: true, active: sel ? (sel.getAttribute('data-row-key') || '') : '' });
  })()`, 9000);
  try { return JSON.parse(raw); } catch (_) { return { ok: false, error: 'bad_result' }; }
}

async function newAntigravity(page) {
  const raw = await page.eval(`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let btn = null;
    const bEnd = Date.now() + 9000;
    while (Date.now() < bEnd) {
      btn = document.querySelector('[data-testid="new-conversation-button"]');
      if (btn) break;
      await sleep(220);
    }
    if (!btn) return JSON.stringify({ ok: false, error: 'new_button_missing' });
    btn.click();
    const end = Date.now() + 9000;
    while (Date.now() < end) {
      const input = [...document.querySelectorAll('[contenteditable="true"]')].find((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 40 && r.height > 10;
      });
      if (input && /[?&]project=/.test(location.href)) {
        await sleep(300);
        try {
          try { input.click(); } catch (_) {}
          try { input.focus(); } catch (_) {}
          const r = document.createRange(); r.selectNodeContents(input); r.collapse(false);
          const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
        } catch (_) {}
        await sleep(120);
        return JSON.stringify({ ok: true, type: 'antigravity', created: true, href: location.href });
      }
      await sleep(220);
    }
    return JSON.stringify({ ok: false, error: 'new_chat_timeout', href: location.href });
  })()`, 22000);
  try { return JSON.parse(raw); } catch (_) { return { ok: false, error: 'bad_result' }; }
}

function pickTarget(list) {
  const pages = (list || []).filter((t) => t.type === 'page');
  if (type === 'dsh') {
    const p = pages.find((t) => (t.url || '').startsWith('dsh-app'));
    return p || (pages.length === 1 ? pages[0] : null);
  }
  if (type === 'antigravity') {
    // Antigravity 2.x 的 Hub 页面是本地 http 服务（http://127.0.0.1:<language_server 端口>/）；
    // 启动瞬间还会有 #t=... 的加载页，必须排除，只等真正的 Hub 页
    const cands = pages.filter((t) => /^http:\/\/127\.0\.0\.1:\d+\/(\?|$)/.test(t.url || ''));
    return cands.find((t) => (t.title || '') === 'Antigravity') || cands[0] || null;
  }
  if (type === 'doubao') {
    // 只认主聊天页（doubao-chat/chat 或 doubao-chat/chat/<id>），别拿 cross-site-support / background 顶包
    const cands = pages.filter((t) => /doubao-chat\/chat(\/|$|\?)/.test(t.url || ''));
    // 已打开具体会话的（标题带「 - 豆包」）优先，其次首页
    return cands.sort((a, b) => {
      const sa = (a.title && a.title !== '豆包' ? 1 : 0) + ((a.url || '').indexOf('doubao-chat/chat/') >= 0 ? 1 : 0);
      const sb = (b.title && b.title !== '豆包' ? 1 : 0) + ((b.url || '').indexOf('doubao-chat/chat/') >= 0 ? 1 : 0);
      return sb - sa;
    })[0] || null;
  }
  return null;
}

(async () => {
  const start = Date.now();
  const deadline = start + timeout;
  let page = null;
  // 等调试端口、页面目标出现，且页面能响应 Runtime.evaluate（刚冷启动的客户端要先加载完）
  while (Date.now() < deadline) {
    try {
      const targets = await getJson('/json/list').catch(() => getJson('/json'));
      const t = pickTarget(targets);
      if (t && t.webSocketDebuggerUrl) {
        const pg = new Page(t.webSocketDebuggerUrl);
        try {
          await pg.open(4000);
          const ping = await pg.eval('1+1', 4000);
          if (ping === 2) { page = pg; break; }
          pg.close();
        } catch (_) { pg.close(); }
      }
    } catch (_) {}
    await sleep(350);
  }
  if (!page) {
    console.log(JSON.stringify({ ok: false, error: 'cdp_target_not_ready', port, type }));
    process.exit(0);
  }
  let result;
  try {
    if (newFlag) {
      if (type === 'doubao') result = await newDoubao(page);
      else if (type === 'dsh') result = await newDsh(page);
      else if (type === 'antigravity') result = await newAntigravity(page);
      else result = { ok: false, error: 'unknown_type' };
    } else if (type === 'doubao') result = sessionId ? await switchDoubao(page, deadline) : await waitDoubaoReady(page, 14000);
    else if (type === 'dsh') result = await switchDsh(page);
    else result = { ok: false, error: 'unknown_type' };
  } catch (e) {
    result = { ok: false, error: String((e && e.message) || e) };
  }
  page.close();
  console.log(JSON.stringify(result));
  process.exit(0);
})();
