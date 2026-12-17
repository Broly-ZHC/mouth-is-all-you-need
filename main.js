const path = require('path');
const fs = require('fs');
const os = require('os');
const { app, BrowserWindow, globalShortcut, ipcMain, clipboard, screen, session, shell, dialog } = require('electron');
const { spawn, execFile } = require('child_process');
const readline = require('readline');

// 打包成 exe（app.asar）后：代码目录只读 → 配置 / 状态 / 别名 / 日志 / 模型放到用户数据目录；
// Python 脚本需要真实文件路径（app.asar.unpacked）；Node 脚本仍用 asar 路径，用应用自身的 Electron 当 Node 跑。
const PACKAGED = app.isPackaged;
const ROOT = __dirname; // 代码目录（打包后可能位于 app.asar 内）
const ASSET_ROOT = PACKAGED ? ROOT.replace(/app\.asar([\\/]|$)/, 'app.asar.unpacked$1') : ROOT;
const DATA_ROOT = PACKAGED ? path.join(app.getPath('userData'), 'data') : ROOT;
if (PACKAGED && !process.env.VH_MODELS_DIR) process.env.VH_MODELS_DIR = path.join(DATA_ROOT, 'models');
fs.mkdirSync(DATA_ROOT, { recursive: true });

const { matchSessions, parseSelection, looksLikeSelection, parseNewChat } = require('./lib/session_match');
const { MODELS, MODEL_ROOT, getModel, modelDir, isModelInstalled, totalBytes } = require('./lib/models_catalog');
const { downloadModel, formatError } = require('./lib/model_download');

const CONFIG_PATH = path.join(DATA_ROOT, 'config.json');
const CONFIG_EXAMPLE = path.join(ROOT, 'config.example.json');
const LOG_DIR = path.join(DATA_ROOT, 'logs');
fs.mkdirSync(LOG_DIR, { recursive: true });
const LOG_FILE = path.join(LOG_DIR, 'app.log');

// 打包后没有系统 Node / Python：默认用应用自身的 Electron 跑 Node 脚本，用随包附带的便携 Python 跑 .py
const BUNDLED_PYTHON = PACKAGED ? path.join(process.resourcesPath, 'python', 'python.exe') : '';
function pyBin() {
  if (config.python) return config.python;
  if (BUNDLED_PYTHON && fs.existsSync(BUNDLED_PYTHON)) return BUNDLED_PYTHON;
  return 'python';
}
function nodeBin() { return config.node || (PACKAGED ? process.execPath : 'node'); }
function pyScript(rel) { return path.join(ASSET_ROOT, rel); } // 交给外部 Python 的脚本要在 app.asar.unpacked

function log(...args) {
  const line = `[${new Date().toISOString()}] ` + args.map(a => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
  try { fs.appendFileSync(LOG_FILE, line + '\n'); } catch (_) {}
  console.log(line);
}

function loadConfig() {
  try { return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')); }
  catch (e) {
    // 首次运行没有 config.json：从 config.example.json 复制一份，方便直接改
    if (!fs.existsSync(CONFIG_PATH) && fs.existsSync(CONFIG_EXAMPLE)) {
      try {
        fs.copyFileSync(CONFIG_EXAMPLE, CONFIG_PATH);
        log('config.json created from config.example.json');
        return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      } catch (_) {}
    }
    log('config error', String(e));
    return { apps: [] };
  }
}
function saveConfig() {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2) + '\n', 'utf8');
    return true;
  } catch (e) { log('config save error', String(e)); return false; }
}
let config = loadConfig();
let win = null;
const downloads = new Map(); // 模型 id -> { ctrl, cancelled, progress }，正在进行的应用内下载

// ---------- 本地语音识别子进程 ----------
// 模型由「模型」面板选择（config.asr.model = 模型 id），按需下载到 models/<dir>：
//   sensevoice      轻量 229MB，Node 引擎（sherpa-onnx），CPU 即用
//   qwen3-asr-0.6b  中等 1.5GB，Python 引擎（GPU）
//   qwen3-asr-1.7b  大   4.1GB，Python 引擎（GPU）
// Python 引擎加载/运行失败自动回退 SenseVoice（若已安装）；模型没装则不启动，界面提示去下载。
let asr = null, asrReady = false, reqSeq = 0, asrFallback = false, asrRestarting = false;
let asrRespawnTimer = null;
let asrState = { status: 'starting', model: '', engine: '', fallback: false, error: '' };
const pending = new Map();

function resolveAsrModel() {
  const a = config.asr || {};
  const raw = String(a.model || 'sensevoice');
  // 兼容旧配置：写成模型目录路径（models/qwen3-asr-1.7b）时按目录名识别
  const id = /[\\/]/.test(raw) ? path.basename(raw) : raw;
  return getModel(id) || getModel('sensevoice');
}

function getAsrStatus() {
  const sel = resolveAsrModel();
  return {
    ready: asrReady,
    status: asrState.status,
    model: asrState.model || (sel && sel.id) || '',
    selected: sel ? sel.id : '',
    engine: asrState.engine || (sel && sel.engine) || '',
    fallback: !!asrState.fallback,
    error: asrState.error || ''
  };
}
function setAsrState(patch) {
  asrState = Object.assign({}, asrState, patch);
  const st = getAsrStatus();
  if (win && !win.isDestroyed()) win.webContents.send('asr:status', st);
  return st;
}

function nodeAsrSpec(model) {
  return {
    engine: 'node', label: model.id, model,
    bin: nodeBin(),
    args: [path.join(ROOT, 'lib', 'asr-server.js'), '--model', modelDir(model)],
    env: nodeEnv()
  };
}

function asrSpec() {
  const a = config.asr || {};
  const model = resolveAsrModel();
  if (!model) return { engine: 'missing', label: 'none', model: null };
  if (model.engine === 'python' && asrFallback) {
    const sv = getModel('sensevoice');
    if (sv && isModelInstalled(sv)) return Object.assign(nodeAsrSpec(sv), { fallbackFrom: model.id });
    return { engine: 'missing', label: model.id, model, fallbackFrom: model.id };
  }
  if (!isModelInstalled(model)) return { engine: 'missing', label: model.id, model };
  if (model.engine === 'python') {
    const args = [
      pyScript(a.script || 'lib/asr_server.py'),
      '--model', modelDir(model)
    ];
    if (a.device) args.push('--device', String(a.device));
    if (a.dtype) args.push('--dtype', String(a.dtype));
    if (a.language !== undefined) args.push('--language', String(a.language || ''));
    if (a.context) args.push('--context', String(a.context));
    return {
      engine: 'python', label: model.id, model,
      bin: a.python || pyBin(), args,
      env: cleanEnv({ PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' })
    };
  }
  return nodeAsrSpec(model);
}

function scheduleAsrRespawn(delay) {
  if (asrRespawnTimer) return;
  asrRespawnTimer = setTimeout(() => { asrRespawnTimer = null; spawnAsr(); }, delay);
}

function spawnAsr() {
  asrRestarting = false;
  if (asrRespawnTimer) { clearTimeout(asrRespawnTimer); asrRespawnTimer = null; }
  const spec = asrSpec();
  const started = Date.now();
  asrReady = false;
  if (spec.engine === 'missing') {
    asr = null;
    const model = spec.model;
    setAsrState({
      status: 'missing',
      model: model ? model.id : '',
      engine: model ? model.engine : '',
      fallback: !!spec.fallbackFrom,
      error: spec.fallbackFrom ? 'fallback_unavailable' : 'model_not_installed'
    });
    log('ASR not started', spec.fallbackFrom ? 'fallback_unavailable' : 'model_not_installed', model && model.id);
    return;
  }
  const child = spawn(spec.bin, spec.args, { cwd: DATA_ROOT, env: spec.env });
  asr = child;
  setAsrState({ status: 'loading', model: spec.model.id, engine: spec.engine, fallback: !!spec.fallbackFrom, error: '' });
  log('ASR spawn', spec.label, spec.bin, 'pid', child.pid);
  let lastErr = '';
  const rl = readline.createInterface({ input: child.stdout });
  rl.on('line', (line) => {
    let msg;
    try { msg = JSON.parse(line); } catch (_) { return; }
    if (msg.ready) {
      if (asr !== child) return;
      asrReady = true;
      setAsrState({ status: 'ready', model: spec.model.id, engine: spec.engine, fallback: !!spec.fallbackFrom, error: '' });
      log('ASR ready', spec.label, `${Date.now() - started}ms`);
      return;
    }
    if (msg.id != null && pending.has(msg.id)) {
      const { resolve, timer } = pending.get(msg.id);
      clearTimeout(timer);
      pending.delete(msg.id);
      resolve(msg);
    }
  });
  child.stderr.on('data', (d) => {
    const s = d.toString().trim();
    if (s) lastErr = s.slice(0, 300);
    log('ASR stderr:', s.slice(0, 500));
  });
  child.on('error', (e) => {
    log('ASR spawn error', String(e && e.message || e));
    if (asr !== child) return;
    asr = null;
    asrReady = false;
    const em = String(e && e.message || e).slice(0, 120);
    if (spec.engine === 'python' && !asrFallback) {
      asrFallback = true;
      log('ASR python engine unavailable, fallback to SenseVoice');
      setAsrState({ status: 'fallback', fallback: true, error: em });
    } else {
      setAsrState({ status: 'error', error: em });
    }
    scheduleAsrRespawn(1500);
  });
  child.on('exit', (code) => {
    log('ASR exit', spec.label, code);
    for (const [id, p] of pending) { clearTimeout(p.timer); p.resolve({ ok: false, error: 'asr_exited' }); }
    pending.clear();
    if (asr !== child) return;
    asr = null;
    asrReady = false;
    if (spec.engine === 'python' && !asrFallback) {
      asrFallback = true;
      log('ASR python engine unavailable, fallback to SenseVoice', lastErr.slice(0, 200));
      setAsrState({ status: 'fallback', fallback: true, error: (lastErr || ('exit ' + code)).slice(0, 160) });
    }
    scheduleAsrRespawn(1200);
  });
}

// 切换模型 / 模型刚下载完：停掉旧的识别子进程并按新模型重启
function restartAsr() {
  asrFallback = false;
  asrRestarting = true;
  if (asrRespawnTimer) { clearTimeout(asrRespawnTimer); asrRespawnTimer = null; }
  for (const [id, p] of pending) { clearTimeout(p.timer); p.resolve({ ok: false, error: 'asr_restarting' }); }
  pending.clear();
  asrReady = false;
  const old = asr;
  asr = null;
  if (old) {
    try { old.removeAllListeners('exit'); old.removeAllListeners('error'); } catch (_) {}
    try { old.kill(); } catch (_) {}
  }
  setAsrState({ status: 'restarting', error: '', fallback: false });
  setTimeout(() => { if (asrRestarting) spawnAsr(); }, 150);
}

async function asrRecognize(b64) {
  if (!asr && asrState.status === 'missing' && asrSpec().engine === 'missing') {
    return { ok: false, error: 'no_model' };
  }
  // 模型正在加载时最多等 75 秒，避免刚开应用就说、直接报“识别服务没准备好”
  const t0 = Date.now();
  while ((!asr || !asrReady) && Date.now() - t0 < 75000) await new Promise((r) => setTimeout(r, 200));
  return new Promise((resolve) => {
    if (!asr || !asrReady) {
      if (asrState.status === 'missing' && asrSpec().engine === 'missing') return resolve({ ok: false, error: 'no_model' });
      return resolve({ ok: false, error: 'asr_not_ready' });
    }
    const id = ++reqSeq;
    const timer = setTimeout(() => { pending.delete(id); resolve({ ok: false, error: 'asr_timeout' }); }, 60000);
    pending.set(id, { resolve, timer });
    asr.stdin.write(JSON.stringify({ id, cmd: 'recognize', b64 }) + '\n');
  });
}

function cleanEnv(extra) {
  const e = { ...process.env };
  delete e.ELECTRON_RUN_AS_NODE; // 避免子 Electron 客户端被当成 node 脚本直接退出
  return Object.assign(e, extra || {});
}
// 跑 Node 脚本的环境：打包后没有系统 node，用应用自身的 Electron（带 ELECTRON_RUN_AS_NODE=1）当 Node
function nodeEnv(extra) {
  if (!config.node && PACKAGED) return cleanEnv(Object.assign({ ELECTRON_RUN_AS_NODE: '1' }, extra || {}));
  return cleanEnv(extra);
}

// ---------- 目标对话（state.json）：哪个按钮发给哪个对话 ----------
const STATE_PATH = path.join(DATA_ROOT, 'state.json');
function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')) || {}; }
  catch (_) { return {}; }
}
function saveState(s) {
  try { fs.writeFileSync(STATE_PATH, JSON.stringify(s, null, 2), 'utf8'); } catch (e) { log('state save error', String(e)); }
}
function getTargets() {
  const s = loadState();
  return s.targets || {};
}

// ---------- 对话别名（aliases.json）：语音选对话时优先按别名匹配 ----------
// 结构：{ "workbuddy": { "<sessionId>": "别名" }, "doubao": { ... }, ... }
const ALIASES_PATH = path.join(DATA_ROOT, 'aliases.json');
function loadAliases() {
  try {
    const a = JSON.parse(fs.readFileSync(ALIASES_PATH, 'utf8'));
    return a && typeof a === 'object' ? a : {};
  } catch (_) { return {}; }
}
function matchSessionForApp(appId, text, sessions) {
  const all = loadAliases();
  const aliases = (all && all[appId]) || {};
  const res = matchSessions(text, sessions || [], aliases);
  log('session match', appId, JSON.stringify({ heard: res.heard, mode: res.mode, best: res.best ? `${res.best.title}(${res.best.alias || ''}) ${res.best.score.toFixed(2)}` : '', n: res.candidates ? res.candidates.length : 0 }));
  return res;
}
// 大按钮直接说话时，句首可能带“在网申那个对话里，…/帮我选算法二/切换到XX”之类的选对话前缀：
// 先做语法判断，像才去列会话列表（豆包列列表可能要重启一次），再做别名/拼音匹配。
function selectionForApp(appId, text) {
  if (!looksLikeSelection(text)) return Promise.resolve({ hit: false });
  return listSessions(appId).then((r) => {
    if (!r || !r.ok || !r.sessions || !r.sessions.length) return { hit: false, error: (r && r.error) || 'no_sessions' };
    const all = loadAliases();
    const aliases = (all && all[appId]) || {};
    const res = parseSelection(text, r.sessions, aliases);
    log('selection prefix', appId, JSON.stringify({ heard: res.heard, hit: res.hit, mode: res.mode, name: res.name, best: res.best ? `${res.best.title}(${res.best.alias || ''}) ${res.best.score.toFixed(2)}` : '', rem: res.remainder, n: res.candidates ? res.candidates.length : 0 }));
    return res;
  }).catch((e) => ({ hit: false, error: String((e && e.message) || e) }));
}
function setTarget(appId, target) {
  const s = loadState();
  if (!s.targets) s.targets = {};
  if (target && target.sessionId) {
    s.targets[appId] = {
      sessionId: target.sessionId,
      title: target.title || '',
      project: target.project || '',
      query: target.query || '',
      updated_at: target.updated_at || 0
    };
  } else {
    delete s.targets[appId];
  }
  saveState(s);
  return s.targets;
}

// ---------- 对话列表（WorkBuddy 数据库 / DeepSeek 本地会话 / Antigravity 索引库） ----------
function listSessions(appId) {
  return new Promise((resolve) => {
    config = loadConfig(); // 改了 config.json 无需重启也能生效
    const target = (config.apps || []).find((a) => a.id === appId);
    const mode = target && target.sessions;
    let bin, args, env;
    if (mode === 'workbuddy') {
      bin = pyBin();
      args = [pyScript('lib/wb_sessions.py'), '--limit=80'];
      env = cleanEnv({ PYTHONIOENCODING: 'utf-8' });
    } else if (mode === 'dsh') {
      bin = nodeBin();
      args = [path.join(ROOT, 'lib', 'dsh_sessions.js'), '--limit=80'];
      env = nodeEnv();
    } else if (mode === 'antigravity') {
      bin = pyBin();
      args = [pyScript('lib/agy_sessions.py'), '--limit=80'];
      env = cleanEnv({ PYTHONIOENCODING: 'utf-8' });
    } else if (mode === 'doubao') {
      // 豆包：侧栏会话从本机调试端口（CDP）读；没开调试端口时会先按 launch_args 带参数重开一次
      bin = nodeBin();
      args = [
        path.join(ROOT, 'lib', 'db_sessions.js'),
        '--port', String(target.cdp_port || 9335),
        '--limit', '80',
        '--ensure',
        '--launch', String(target.launch || ''),
        '--launch-args', JSON.stringify(target.launch_args || []),
        '--python', String(pyBin()),
        '--proc', String(target.proc || 'Doubao.exe')
      ];
      env = nodeEnv();
    } else {
      return resolve({ ok: true, sessions: [], supported: false });
    }
    const child = spawn(bin, args, { cwd: DATA_ROOT, env });
    let out = '', err = '';
    child.stdout.on('data', (d) => (out += d.toString('utf8')));
    child.stderr.on('data', (d) => (err += d.toString('utf8')));
    child.on('close', () => {
      try {
        const lines = out.trim().split('\n');
        const d = JSON.parse(lines[lines.length - 1]);
        resolve({ ok: !!d.ok, sessions: d.sessions || [], error: d.error, supported: true });
      } catch (_) {
        resolve({ ok: false, sessions: [], error: 'sessions_parse_failed', stderr: err.slice(0, 200), supported: true });
      }
    });
    child.on('error', (e) => resolve({ ok: false, sessions: [], error: 'sessions_spawn_failed: ' + e.message, supported: true }));
  });
}

// ---------- 投递：激活客户端 → 点击输入框 → 粘贴 → 回车 ----------
function deliverToApp(appId, text, target, opts) {
  return new Promise((resolve) => {
    config = loadConfig(); // 改了 config.json 无需重启也能生效
    const targetCfg = (config.apps || []).find((a) => a.id === appId);
    if (!targetCfg) return resolve({ ok: false, error: 'unknown_app' });
    opts = opts || {};
    const skipSend = !!opts.skipSend;
    if (!skipSend) clipboard.writeText(text);
    const jobPath = path.join(os.tmpdir(), `voicehub_job_${Date.now()}.json`);
    const job = {
      proc: targetCfg.proc, launch: targetCfg.launch, launch_cmd: targetCfg.launch_cmd,
      launch_args: targetCfg.launch_args || [],
      launch_env: targetCfg.launch_env || null,
      click: targetCfg.click, send_key: targetCfg.send_key, settle_ms: targetCfg.settle_ms,
      text: text, node: nodeBin(), node_as_node: (!config.node && PACKAGED)
    };
    if (target && target.sessionId) {
      if (targetCfg.sessions === 'workbuddy') {
        // WorkBuddy 支持深链：workbuddy://chat/<id>
        job.open_url = 'workbuddy://chat/' + encodeURIComponent(target.sessionId);
        job.nav_wait_ms = targetCfg.nav_wait_ms || 1800;
      } else if (targetCfg.sessions === 'dsh') {
        // DeepSeek：通过 CDP 点击侧栏里的会话行
        job.switch_cdp = {
          port: targetCfg.cdp_port || 9334,
          type: 'dsh',
          session: target.sessionId,
          timeout: targetCfg.switch_timeout_ms || 20000
        };
        job.nav_wait_ms = targetCfg.nav_wait_ms || 900;
      } else if (targetCfg.sessions === 'antigravity') {
        // Antigravity：Ctrl+K 搜索会话标题 → 回车切换
        job.switch_keys = { query: target.query || target.title || '' };
        job.switch_wait_ms = targetCfg.switch_wait_ms || 2200;
      }
    }
    if (targetCfg.sessions === 'doubao') {
      // 豆包：不管有没有选定对话，都先确保实例是带参数（--no-sandbox + 调试端口）在跑的，
      // 否则手动双击打开的豆包会白屏（渲染进程崩溃）且收不到粘贴。
      // session 为空时 cdp_switch 只等页面输入框就绪、不切换对话，直接发给当前对话。
      job.switch_cdp = {
        port: targetCfg.cdp_port || 9335,
        type: 'doubao',
        session: (target && target.sessionId) || '',
        title: (target && target.title) || '',
        timeout: targetCfg.switch_timeout_ms || 25000
      };
      job.nav_wait_ms = targetCfg.nav_wait_ms || 1200;
    }
    // 语音“新开一个对话 / 新开一个工作空间”：不按旧目标切对话，而是先让客户端自己新建
    if (opts.newChat || opts.homeComposer) {
      const kind = targetCfg.sessions || '';
      delete job.open_url;
      delete job.switch_keys;
      if (kind === 'doubao' || kind === 'dsh' || kind === 'antigravity') {
        // 新开时 switch_cdp 只承担“确保 CDP 可用”，真正的新建动作走 new_chat
        if (opts.newChat) {
          job.switch_cdp = {
            port: targetCfg.cdp_port || (kind === 'doubao' ? 9335 : kind === 'dsh' ? 9334 : 9337),
            type: kind,
            session: '',
            timeout: targetCfg.switch_timeout_ms || 25000
          };
        }
      }
      if (opts.newChat) {
        job.new_chat = { type: kind || appId, timeout: targetCfg.switch_timeout_ms || 25000 };
        if (job.switch_cdp) job.new_chat.cdp_port = job.switch_cdp.port;
        if (opts.workspaceFolder) job.new_workspace = { folder: String(opts.workspaceFolder) };
        if (targetCfg.new_chat) job.new_chat.ui = targetCfg.new_chat; // config.json 可覆盖点击位置
      }
      if (opts.homeComposer) {
        if (job.new_chat) job.new_chat.home_only = true; // 本次同时新建+发内容：停在新建页输入框
        else if (kind === 'workbuddy') {
          // 上一句已经新建了（只说了“新开一个对话”）：这一步别重新新建，只点输入框直接发
          job.new_chat = { type: 'workbuddy', home_only: true };
        }
      }
      if (skipSend) { job.skip_send = true; job.text = ''; }
      if (job.new_chat) job.nav_wait_ms = targetCfg.nav_wait_ms || 1200;
    }
    fs.writeFileSync(jobPath, JSON.stringify(job), 'utf8');
    const py = pyBin();
    const script = pyScript('lib/deliver.py');
    const child = spawn(py, [script, jobPath], { cwd: DATA_ROOT, env: cleanEnv({ PYTHONIOENCODING: 'utf-8' }) });
    let out = '', err = '';
    child.stdout.on('data', (d) => (out += d.toString('utf8')));
    child.stderr.on('data', (d) => (err += d.toString('utf8')));
    child.on('close', () => {
      try { fs.unlinkSync(jobPath); } catch (_) {}
      let detail = null;
      try { detail = JSON.parse(out.trim().split('\n').pop()); } catch (_) {}
      if (detail && detail.ok) resolve({ ok: true, detail });
      else resolve({ ok: false, error: (detail && detail.error) || 'deliver_failed', stderr: err.slice(0, 300) });
    });
    child.on('error', (e) => resolve({ ok: false, error: 'python_spawn_failed: ' + e.message }));
  });
}

// ---------- 全部关闭：结束正在运行的其他 AI 客户端 ----------
function closeAllApps() {
  return new Promise((resolve) => {
    const apps = config.apps || [];
    const targets = apps.filter((a) => a.closable !== false && a.proc);
    const procs = [...new Set(targets.map((a) => a.proc))];
    if (!procs.length) return resolve({ ok: true, closed: [], failed: [] });
    const py = pyBin();
    const script = pyScript('lib/close_apps.py');
    const child = spawn(py, [script, JSON.stringify(procs)], {
      cwd: DATA_ROOT, env: cleanEnv({ PYTHONIOENCODING: 'utf-8' })
    });
    let out = '', err = '';
    child.stdout.on('data', (d) => (out += d.toString('utf8')));
    child.stderr.on('data', (d) => (err += d.toString('utf8')));
    child.on('close', () => {
      let detail = null;
      try { detail = JSON.parse(out.trim().split('\n').pop()); } catch (_) {}
      if (!detail || !detail.ok) {
        return resolve({ ok: false, error: 'close_failed', stderr: err.slice(0, 300) });
      }
      const closed = [], failed = [];
      for (const r of (detail.results || [])) {
        const app = apps.find((a) => a.proc === r.proc);
        if (!app) continue;
        if (r.method === 'close' || r.method === 'kill') closed.push(app.id);
        else if (r.method === 'failed') failed.push(app.id);
      }
      log('closeAll', JSON.stringify(detail.results));
      resolve({ ok: true, closed, failed });
    });
    child.on('error', (e) => resolve({ ok: false, error: 'python_spawn_failed: ' + e.message }));
  });
}

// ---------- 后台健康检查：哪些客户端正在运行 ----------
let healthTimer = null;
function pollHealth() {
  if (!win || win.isDestroyed()) return;
  execFile('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
    if (err || !win || win.isDestroyed()) return;
    const names = new Set();
    for (const line of String(stdout).split(/\r?\n/)) {
      const m = /^"([^"]+)"/.exec(line);
      if (m) names.add(m[1].toLowerCase());
    }
    const running = {};
    for (const a of (config.apps || [])) {
      running[a.id] = !!a.proc && names.has(String(a.proc).toLowerCase());
    }
    win.webContents.send('apps:health', { running });
  });
}

// ---------- 窗口 ----------
const WIN_W = 470, WIN_H = 204, PICKER_H = 430;
function setPickerOpen(open) {
  if (!win || win.isDestroyed()) return;
  const b = win.getBounds();
  const bottom = b.y + b.height;
  const H = open ? PICKER_H : WIN_H;
  win.setBounds({ x: b.x, y: bottom - H, width: b.width, height: H });
}
function createWindow() {
  const wa = screen.getPrimaryDisplay().workAreaSize;
  const W = WIN_W, H = WIN_H;
  win = new BrowserWindow({
    width: W, height: H,
    x: wa.width - W - 16,
    y: wa.height - H - 10,
    frame: false, transparent: true, backgroundColor: '#00000000',
    resizable: false, maximizable: false, fullscreenable: false,
    alwaysOnTop: true, skipTaskbar: false, title: 'Mouth is all you need', show: false,
    webPreferences: {
      preload: path.join(ROOT, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false
    }
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.loadFile(path.join(ROOT, 'renderer', 'index.html'));
  win.webContents.on('console-message', (e, level, message, line, sourceId) => {
    if (level >= 2) log('renderer console:', String(message).slice(0, 300), sourceId || '', line || '');
  });
  win.once('ready-to-show', () => { win.show(); });
  win.webContents.once('did-finish-load', () => {
    pollHealth();
    if (healthTimer) clearInterval(healthTimer);
    healthTimer = setInterval(pollHealth, 2500);
  });
  win.on('closed', () => { win = null; if (healthTimer) { clearInterval(healthTimer); healthTimer = null; } });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { win.show(); win.focus(); }
  });

  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
      cb(permission === 'media' || permission === 'audioCapture');
    });
    session.defaultSession.setPermissionCheckHandler((wc, permission) => permission === 'media' || permission === 'audioCapture');

    spawnAsr();
    createWindow();

    const hk = config.hotkey || 'Control+Alt+Space';
    try {
      globalShortcut.register(hk, () => {
        if (!win) return;
        if (win.isVisible() && win.isFocused()) win.hide();
        else { win.show(); win.focus(); win.setAlwaysOnTop(true, 'screen-saver'); }
      });
    } catch (e) { log('hotkey register failed', String(e)); }

    ipcMain.handle('config:get', () => ({ apps: config.apps || [], hotkey: config.hotkey || '' }));
    ipcMain.handle('asr:recognize', (e, b64) => asrRecognize(b64));
    ipcMain.handle('app:deliver', (e, { appId, text, target, opts }) => deliverToApp(appId, text, target, opts));
    // 语音“新开一个对话 / 工作空间”：只新建不发内容（发内容走 app:deliver + opts.newChat）
    ipcMain.handle('chat:new', (e, { appId, opts }) => deliverToApp(appId, '', null, Object.assign({}, opts || {}, { newChat: true, skipSend: true })));
    ipcMain.handle('chat:parse', (e, { text }) => parseNewChat(text));
    // 选一个文件夹作为新工作空间（WorkBuddy 的分组）
    ipcMain.handle('workspace:pick', async () => {
      try {
        const r = await dialog.showOpenDialog(win, {
          title: '选择要作为新工作空间（分组）的文件夹',
          buttonLabel: '用这个文件夹',
          properties: ['openDirectory', 'createDirectory']
        });
        if (!r || r.canceled || !r.filePaths || !r.filePaths.length) return { ok: false, cancelled: true };
        return { ok: true, folder: r.filePaths[0] };
      } catch (e) {
        return { ok: false, error: String((e && e.message) || e) };
      }
    });
    ipcMain.handle('apps:close-all', () => closeAllApps());
    ipcMain.handle('sessions:list', (e, { appId }) => listSessions(appId));
    ipcMain.handle('sessions:match', (e, { appId, text, sessions }) => matchSessionForApp(appId, text, sessions));
    ipcMain.handle('sessions:prefix', (e, { appId, text }) => selectionForApp(appId, text));
    ipcMain.handle('aliases:get', () => loadAliases());

    // ---------- 语音识别模型：列表 / 应用内下载 / 选择并切换 ----------
    ipcMain.handle('models:list', () => {
      config = loadConfig();
      const sel = resolveAsrModel();
      return {
        ok: true,
        modelsDir: MODEL_ROOT,
        selected: sel ? sel.id : '',
        asr: getAsrStatus(),
        python: (config.asr && config.asr.python) || '',
        models: MODELS.map((m) => ({
          id: m.id, tier: m.tier, tierLabel: m.tierLabel, name: m.name, desc: m.desc,
          approx: m.approx, engine: m.engine, requires: m.requires,
          installed: isModelInstalled(m),
          totalBytes: totalBytes(m),
          selected: !!sel && m.id === sel.id,
          progress: downloads.has(m.id) ? (downloads.get(m.id).progress || null) : null
        }))
      };
    });
    ipcMain.handle('models:download', async (e, { id }) => {
      const model = getModel(id);
      if (!model) return { ok: false, error: 'unknown_model' };
      if (downloads.has(id)) return { ok: false, error: 'already_downloading' };
      if (isModelInstalled(model)) return { ok: true, already: true };
      const ctrl = new AbortController();
      const rec = { ctrl, cancelled: false, progress: null };
      downloads.set(id, rec);
      const onProgress = (ev) => {
        rec.progress = ev;
        if (win && !win.isDestroyed()) win.webContents.send('models:progress', ev);
      };
      log('model download start', id);
      let res;
      try {
        res = await downloadModel(model, { signal: ctrl.signal, isCancelled: () => rec.cancelled, onProgress });
      } catch (err) {
        res = { ok: false, error: formatError(err) };
      }
      downloads.delete(id);
      log('model download end', id, JSON.stringify(res));
      // 正在用的模型之前没装好：下载完自动重启识别服务
      if (res && res.ok) {
        const sel = resolveAsrModel();
        if (sel && sel.id === id && asrState.status === 'missing') restartAsr();
      }
      return res;
    });
    ipcMain.handle('models:cancel', (e, { id }) => {
      const rec = downloads.get(id);
      if (!rec) return { ok: false, error: 'not_downloading' };
      rec.cancelled = true;
      try { rec.ctrl.abort(); } catch (_) {}
      return { ok: true };
    });
    ipcMain.handle('models:select', (e, { id }) => {
      const model = getModel(id);
      if (!model) return { ok: false, error: 'unknown_model' };
      if (!isModelInstalled(model)) return { ok: false, error: 'not_installed' };
      config = loadConfig();
      if (!config.asr || typeof config.asr !== 'object') config.asr = {};
      config.asr.model = model.id;
      if (!saveConfig()) return { ok: false, error: 'config_save_failed' };
      log('model select', model.id);
      restartAsr();
      return { ok: true, id: model.id };
    });
    ipcMain.handle('models:open-dir', async () => {
      try {
        fs.mkdirSync(MODEL_ROOT, { recursive: true });
        await shell.openPath(MODEL_ROOT);
        return { ok: true };
      } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
    });
    ipcMain.handle('targets:get', () => getTargets());
    ipcMain.handle('target:set', (e, { appId, target }) => {
      log('target:set', appId, JSON.stringify(target || null));
      return setTarget(appId, target);
    });
    ipcMain.on('ui:picker', (e, open) => setPickerOpen(!!open));
    ipcMain.on('win:minimize', () => win && win.minimize());
    ipcMain.on('win:quit', () => app.quit());
    ipcMain.on('app:open-config', () => shell.openPath(CONFIG_PATH));
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    if (healthTimer) { clearInterval(healthTimer); healthTimer = null; }
    for (const rec of downloads.values()) { rec.cancelled = true; try { rec.ctrl.abort(); } catch (_) {} }
    if (asr) { try { asr.kill(); } catch (_) {} }
  });
  app.on('window-all-closed', () => app.quit());
}
