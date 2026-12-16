// dsh_sessions.js — 只读解析 DeepSeek Harness 本地会话，输出对话列表
// 用法: node dsh_sessions.js [--limit=80]
// 输出: 一行 JSON {"ok":true,"sessions":[{id,title,project,updated_at}]}
'use strict';
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const os = require('os');

const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);

function argNum(name, def) {
  const a = process.argv.find((x) => x.startsWith('--' + name + '='));
  return a ? Number(a.split('=')[1]) || def : def;
}

// 文件由多个拼接的 zstd 帧组成；zstdDecompressSync 只解第一帧，这里按帧头偏移逐帧解
function decodeAll(buf) {
  const parts = [];
  let idx = 0;
  while (true) {
    const i = buf.indexOf(MAGIC, idx);
    if (i < 0) break;
    idx = i + 4;
    try {
      const d = zlib.zstdDecompressSync(buf.subarray(i)).toString('utf8');
      if (d && d.includes('"type"')) parts.push(d);
    } catch (_) { /* 压缩数据里偶然出现的魔数，跳过 */ }
  }
  return parts.join('');
}

function parseLines(text) {
  const events = [];
  for (const l of text.split('\n')) {
    if (!l.trim()) continue;
    try { events.push(JSON.parse(l)); } catch (_) { /* ignore */ }
  }
  return events;
}

function cleanText(s, n) {
  return String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
}

function main() {
  const limit = argNum('limit', 80);
  const root = path.join(os.homedir(), '.dsh');
  const sessionsRoot = path.join(root, 'sessions');
  const out = { ok: true, sessions: [] };
  try {
    let wsJson = {};
    try { wsJson = JSON.parse(fs.readFileSync(path.join(root, 'storages', 'workspace.json'), 'utf8')); } catch (_) {}
    const archived = new Set((wsJson.global && wsJson.global.archivedSessionIds) || []);
    const wsByPath = new Map();
    const workspaces = (wsJson.tables && wsJson.tables.workspaces) || {};
    for (const w of Object.values(workspaces)) {
      if (w && w.path) wsByPath.set(String(w.path).toLowerCase(), w.title || path.basename(w.path));
    }
    if (!fs.existsSync(sessionsRoot)) { console.log(JSON.stringify(out)); return; }
    const dirs = fs.readdirSync(sessionsRoot, { withFileTypes: true }).filter((d) => d.isDirectory());
    for (const d of dirs) {
      const groupDir = path.join(sessionsRoot, d.name);
      let subs = [];
      try { subs = fs.readdirSync(groupDir, { withFileTypes: true }).filter((x) => x.isDirectory()); } catch (_) { continue; }
      for (const s of subs) {
        const sdir = path.join(groupDir, s.name);
        let file = null;
        try {
          const f = fs.readdirSync(sdir).find((x) => /^session(\.v\d+)?\.jsonl(\.zstd)?$/.test(x));
          if (f) file = path.join(sdir, f);
        } catch (_) {}
        if (!file) continue;
        let buf;
        try { buf = fs.readFileSync(file); } catch (_) { continue; }
        // 第一帧就是 session 头，先只解第一帧判断是否子代理会话
        let header = null;
        try {
          const first = file.endsWith('.zstd') ? zlib.zstdDecompressSync(buf).toString('utf8') : buf.toString('utf8');
          header = JSON.parse(first.split('\n')[0]);
        } catch (_) { continue; }
        if (!header || header.type !== 'session') continue;
        const id = header.id || s.name;
        if (archived.has(id)) continue;
        if (header.delegationDepth > 0 || header.parentSession || header.origin === 'subagent') continue;

        let events;
        try {
          const text = file.endsWith('.zstd') ? decodeAll(buf) : buf.toString('utf8');
          events = parseLines(text);
        } catch (_) { continue; }

        let title = '';
        let firstUser = '';
        let updated = header.createdAt || 0;
        let hasContent = false;
        for (const ev of events) {
          if (typeof ev.time === 'number' && ev.time > updated) updated = ev.time;
          if (ev.type === 'session/title' && ev.data && ev.data.title) title = String(ev.data.title);
          if (ev.type === 'user/message') {
            hasContent = true;
            if (!firstUser) {
              const content = (ev.data && ev.data.content) || [];
              for (const c of content) {
                if (c && c.type === 'text' && c.text) { firstUser = String(c.text); break; }
              }
            }
          }
        }
        if (!hasContent && !title) continue; // 空会话不上列表
        if (!title) title = cleanText(firstUser, 28) || '未命名对话';
        const cwd = header.cwd || '';
        const project = wsByPath.get(String(cwd).toLowerCase()) || '未分组';
        out.sessions.push({ id, title: cleanText(title, 60), project, updated_at: updated });
      }
    }
    out.sessions.sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0));
    out.sessions = out.sessions.slice(0, limit);
  } catch (e) {
    out = { ok: false, error: String(e && e.message || e), sessions: [] };
  }
  console.log(JSON.stringify(out));
}

main();
