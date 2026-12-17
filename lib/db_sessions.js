// db_sessions.js — 读取豆包桌面端侧栏里的对话列表（走本机调试端口 CDP，只读侧栏 DOM）
// 用法: node db_sessions.js --port 9335 --limit 80
//       加了 --ensure 时：若调试端口没开，会先（必要时）关掉手动打开的豆包，再按 --launch/--launch-args 带参数重开
// 输出: 一行 JSON {"ok":true,"sessions":[{"id","title","project","updated_at"}]}
'use strict';
const http = require('http');
const path = require('path');
const fs = require('fs');
const { spawn, spawnSync } = require('child_process');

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
const port = Number(arg('port', '9335'));
const limit = Number(arg('limit', '80')) || 80;
const ensure = process.argv.includes('--ensure');
const launchExe = arg('launch', '');
const launchArgs = (() => { try { return JSON.parse(arg('launch-args', '[]')); } catch (_) { return []; } })();
const py = arg('python', 'python');
const procName = arg('proc', 'Doubao.exe');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LIB_DIR = __dirname.replace(/app\.asar([\\/]|$)/, 'app.asar.unpacked$1'); // 打包后 .py 在 asar.unpacked 里

function cleanEnv() {
  const e = { ...process.env };
  delete e.ELECTRON_RUN_AS_NODE;
  return e;
}

function getJson(p) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: p, timeout: 2000 }, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
  });
}

async function cdpAlive() {
  try {
    const v = await getJson('/json/version');
    return !!(v && v.webSocketDebuggerUrl);
  } catch (_) { return false; }
}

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
        let m; try { m = JSON.parse(ev.data); } catch (_) { return; }
        if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); p.resolve(m); }
      };
      ws.onclose = () => { for (const [, p] of this.pending) p.resolve({ __closed: true }); this.pending.clear(); };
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
  close() { try { this.ws && this.ws.close(); } catch (_) {} }
}

// 侧栏会话项：data-testid=conversation-list-v2-item，带 data-conversation-id；标题是项内可见文本第一行。
// 侧栏往下滚动会继续加载更早的会话，这里滚到底把最近的历史都收进来，再滚回顶部。
function collectExpr(limit) {
  return `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const limit = ${JSON.stringify(Number(limit))};
    const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
    // 刚冷启动的客户端页面可能还在加载：先等侧栏和会话列表出来
    let sb = null;
    for (let w = 0; w < 50; w++) {
      sb = document.querySelector('[data-testid="flow_chat_sidebar"]');
      if (sb && document.querySelector('[data-testid="conversation-list-v2-item"]')) break;
      await sleep(300);
    }
    if (!sb) return JSON.stringify({ ok: false, error: 'sidebar_not_found' });
    const collect = () => [...document.querySelectorAll('[data-testid="conversation-list-v2-item"]')].map((e) => ({
      id: e.getAttribute('data-conversation-id') || '',
      title: clean(e.innerText).slice(0, 120)
    })).filter((x) => x.id && x.title);
    const map = new Map();
    const add = () => { for (const it of collect()) if (!map.has(it.id)) map.set(it.id, it); };
    add();
    const sc = [...sb.querySelectorAll('[class*="overflow-y-auto"]')].filter((e) => e.scrollHeight > e.clientHeight + 20)[0] || null;
    if (sc) {
      sc.scrollTop = 0;
      await sleep(350);
      add();
      let stale = 0;
      for (let i = 0; i < 60 && map.size < limit; i++) {
        const before = map.size;
        sc.scrollTop = sc.scrollTop + Math.max(140, Math.floor(sc.clientHeight * 0.8));
        await sleep(620);
        add();
        const atBottom = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4;
        if (map.size === before) stale++; else stale = 0;
        if (atBottom && stale >= 2) break;
      }
      sc.scrollTop = 0;
    }
    return JSON.stringify({ ok: true, sessions: [...map.values()].slice(0, limit) });
  })()`;
}

async function connectPage(deadline) {
  while (Date.now() < deadline) {
    try {
      const targets = await getJson('/json/list').catch(() => []);
      const pages = (targets || []).filter((t) => t.type === 'page' && /doubao-chat\/chat(\/|$|\?)/.test(t.url || ''));
      const t = pages.sort((a, b) => {
        const sa = (a.title && a.title !== '豆包' ? 1 : 0) + ((a.url || '').indexOf('doubao-chat/chat/') >= 0 ? 1 : 0);
        const sb = (b.title && b.title !== '豆包' ? 1 : 0) + ((b.url || '').indexOf('doubao-chat/chat/') >= 0 ? 1 : 0);
        return sb - sa;
      })[0];
      if (t && t.webSocketDebuggerUrl) {
        const pg = new Page(t.webSocketDebuggerUrl);
        try {
          await pg.open(4000);
          if ((await pg.eval('1+1', 4000)) === 2) return pg;
          pg.close();
        } catch (_) { pg.close(); }
      }
    } catch (_) {}
    await sleep(350);
  }
  return null;
}

function closeRunning(proc) {
  try {
    const script = path.join(LIB_DIR, 'close_apps.py');
    const r = spawnSync(py, [script, JSON.stringify([proc])], { env: { ...cleanEnv(), PYTHONIOENCODING: 'utf-8' }, timeout: 15000, encoding: 'utf8' });
    return (r.stdout || '').trim().slice(-200);
  } catch (e) { return String(e); }
}

(async () => {
  // 兜底超时，避免卡住前端的“正在读取对话列表…”
  setTimeout(() => { console.log(JSON.stringify({ ok: false, error: 'list_timeout' })); process.exit(0); }, 60000);

  const started = Date.now();
  let alive = await cdpAlive();
  if (!alive && ensure) {
    if (launchExe && fs.existsSync(launchExe)) {
      closeRunning(procName);
      await sleep(700);
      try {
        const child = spawn(launchExe, launchArgs, {
          cwd: path.dirname(launchExe), env: cleanEnv(), detached: true, stdio: 'ignore', windowsHide: false
        });
        child.unref();
      } catch (_) {}
      const end = Date.now() + 30000;
      while (Date.now() < end && !(await cdpAlive())) await sleep(350);
      alive = await cdpAlive();
    }
  }
  if (!alive) {
    console.log(JSON.stringify({ ok: false, error: 'cdp_unavailable', port }));
    process.exit(0);
  }
  const deadline = Date.now() + 20000;
  const page = await connectPage(deadline);
  if (!page) {
    console.log(JSON.stringify({ ok: false, error: 'page_not_ready', port }));
    process.exit(0);
  }
  try {
    const raw = await page.eval(collectExpr(limit), 42000);
    const d = JSON.parse(raw);
    if (!d.ok) { console.log(JSON.stringify({ ok: false, error: d.error || 'list_failed' })); process.exit(0); }
    const sessions = (d.sessions || []).map((s) => ({
      id: s.id, title: s.title, project: '', query: s.title, updated_at: 0
    }));
    console.log(JSON.stringify({ ok: true, sessions, ms: Date.now() - started }));
  } catch (e) {
    console.log(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
  }
  page.close();
  process.exit(0);
})();
