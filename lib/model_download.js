// model_download.js — 应用内模型下载器：断点续传、分片并行、进度回调、可取消、镜像失败自动换源
// 只依赖 Node 自带 fetch/fs；下载完成后才把文件重命名到最终位置，不会让半成品被识别引擎加载。
'use strict';
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { modelDir, filePath } = require('./models_catalog');

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function formatError(e) {
  if (!e) return '未知错误';
  if (e.name === 'AbortError' || /cancelled/i.test(String(e.message))) return '已取消';
  if (e.name === 'TimeoutError') return '连接超时';
  const cause = e.cause && (e.cause.code || e.cause.message);
  const msg = String(e.message || e);
  return (msg === 'fetch failed' && cause ? '网络连接失败（' + cause + '）' : msg).slice(0, 200);
}

function isCancelErr(e, ctx) {
  return (ctx && ctx.isCancelled()) || /cancelled/i.test(String(e && e.message)) || (e && e.name === 'AbortError');
}

// 探测文件大小并选一个可用的源：手动跟随重定向，从 Content-Range / x-linked-size / Content-Length 里取总字节数
async function probeSize(urls, signal, knownSize) {
  let lastErr = null;
  for (const url of urls) {
    let ctrl = null;
    const onAbort = () => { try { ctrl && ctrl.abort(); } catch (_) {} };
    try {
      if (signal) {
        if (signal.aborted) throw new Error('cancelled');
        signal.addEventListener('abort', onAbort, { once: true });
      }
      let current = url;
      let res = null;
      for (let hop = 0; hop < 6; hop++) {
        ctrl = new AbortController();
        res = await fetch(current, {
          headers: { 'User-Agent': 'Mozilla/5.0', Range: 'bytes=0-0' },
          signal: ctrl.signal,
          redirect: 'manual'
        });
        if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
          const next = new URL(res.headers.get('location'), current).toString();
          try { await res.arrayBuffer(); } catch (_) {}
          current = next;
          continue;
        }
        break;
      }
      if (!res) throw new Error('redirect_failed');
      if (!res.ok && res.status !== 206) throw new Error('HTTP ' + res.status);
      const linked = Number(res.headers.get('x-linked-size') || 0);
      const cr = res.headers.get('content-range') || '';
      const crTotal = Number((cr.split('/')[1] || '').trim());
      const cl = Number(res.headers.get('content-length') || 0);
      // 清空响应体，避免连接占着
      try { await res.arrayBuffer(); } catch (_) {}
      const total = crTotal || linked || (knownSize > 0 ? knownSize : cl);
      if (total > 0) return { url, total };
      throw new Error('无法获取文件大小');
    } catch (e) {
      lastErr = e;
      if (signal && signal.aborted) throw new Error('cancelled');
    } finally {
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }
  throw lastErr || new Error('download_probe_failed');
}

async function fetchChunkToFile(url, start, end, partPath, ctx) {
  const need = end - start + 1;
  for (let attempt = 0; attempt < 5; attempt++) {
    if (ctx.isCancelled()) throw new Error('cancelled');
    let have = 0;
    try { have = (await fsp.stat(partPath)).size; } catch (_) {}
    if (have > need) { await fsp.truncate(partPath, 0); have = 0; }
    if (have === need) return;
    const ctrl = new AbortController();
    ctx.controllers.add(ctrl);
    const onAbort = () => { try { ctrl.abort(); } catch (_) {} };
    ctx.signal.addEventListener('abort', onAbort, { once: true });
    let reader = null;
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0', Range: `bytes=${start + have}-${end}` },
        signal: ctrl.signal,
        redirect: 'follow'
      });
      // 单分片且从 0 开始时，部分 CDN 会忽略 Range 直接返回 200 全量，这是可以接受的
      if (res.status !== 206 && !(res.status === 200 && start + have === 0)) {
        throw new Error('HTTP ' + res.status);
      }
      reader = res.body.getReader();
      const fh = await fsp.open(partPath, 'a');
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (ctx.isCancelled()) throw new Error('cancelled');
          if (value && value.byteLength) {
            await fh.write(value);
            ctx.onBytes(value.byteLength);
          }
        }
      } finally {
        try { await fh.close(); } catch (_) {}
      }
      const now = (await fsp.stat(partPath)).size;
      if (now === need) return;
      throw new Error('分片大小不符 ' + now + '/' + need);
    } catch (e) {
      if (isCancelErr(e, ctx)) throw new Error('cancelled');
      if (attempt === 4) throw e;
      await sleep(600 * (attempt + 1));
    } finally {
      try { if (reader) await reader.cancel(); } catch (_) {}
      ctx.controllers.delete(ctrl);
      ctx.signal.removeEventListener('abort', onAbort);
    }
  }
}

function openPartStreams(parts, tempDest) {
  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(tempDest);
    out.on('error', reject);
    (async () => {
      try {
        for (const p of parts) {
          await new Promise((res2, rej2) => {
            const rs = fs.createReadStream(p.part);
            rs.on('error', rej2);
            rs.on('end', res2);
            rs.pipe(out, { end: false });
          });
          await fsp.unlink(p.part).catch(() => {});
        }
        out.end(resolve);
      } catch (e) { try { out.destroy(); } catch (_) {} reject(e); }
    })();
  });
}

async function downloadModel(model, opts) {
  opts = opts || {};
  const dir = modelDir(model);
  await fsp.mkdir(dir, { recursive: true });
  const signal = opts.signal || new AbortController().signal;
  const onProgress = opts.onProgress || (() => {});

  // 目录里带了精确字节数就直接用（不额外发探测请求）；没有才去探测
  const metas = [];
  for (const f of model.files) {
    const dest = filePath(model, f);
    let existing = 0;
    try { existing = (await fsp.stat(dest)).size; } catch (_) {}
    if (existing > 0 && (!f.size || existing === f.size)) {
      metas.push({ f, dest, total: existing, skip: true, urls: f.urls });
    } else if (f.size > 0) {
      metas.push({ f, dest, total: f.size, skip: false, urls: f.urls });
    } else {
      const probe = await probeSize(f.urls, signal, 0);
      metas.push({ f, dest, total: probe.total, skip: false, urls: [probe.url].concat(f.urls.filter((u) => u !== probe.url)) });
    }
  }
  const grandTotal = metas.reduce((a, m) => a + m.total, 0);
  let doneBytes = metas.reduce((a, m) => a + (m.skip ? m.total : 0), 0);
  let lastSent = 0;
  const startedAt = Date.now();
  let lastTime = startedAt;
  let lastDone = doneBytes;

  const ctx = {
    signal,
    controllers: new Set(),
    isCancelled: () => !!opts.isCancelled && opts.isCancelled(),
    onBytes(n) {
      doneBytes += n;
      if (Date.now() - lastSent >= 300) emit('downloading', { file: ctx.currentFile });
    },
    currentFile: ''
  };

  function emit(status, extra) {
    const now = Date.now();
    const dt = now - lastTime;
    const speed = (status === 'downloading' && dt > 0) ? (doneBytes - lastDone) / (dt / 1000) : (extra && extra.speed !== undefined ? extra.speed : 0);
    const ev = {
      id: model.id,
      status,
      done: doneBytes,
      total: grandTotal,
      percent: grandTotal > 0 ? Math.min(100, (doneBytes / grandTotal) * 100) : 0,
      speed: Math.max(0, speed || 0),
      elapsedMs: now - startedAt
    };
    Object.assign(ev, extra || {});
    lastTime = now;
    lastDone = doneBytes;
    lastSent = now;
    onProgress(ev);
  }

  emit('downloading', { file: '' });
  try {
    for (const m of metas) {
      if (ctx.isCancelled()) throw new Error('cancelled');
      if (m.skip) continue;
      ctx.currentFile = m.f.name;
      const tempDest = m.dest + '.tmp';
      // 目标文件其实已经完整（比如上次在检查之后才写完）：直接跳过
      try {
        const st = await fsp.stat(m.dest);
        if (st.size === m.total) continue;
      } catch (_) {}

      const partCount = m.total <= 8 * 1024 * 1024 ? 1 : (m.total <= 64 * 1024 * 1024 ? 4 : 6);
      const chunk = Math.ceil(m.total / partCount);
      const parts = [];
      for (let i = 0; i < partCount; i++) {
        const a = i * chunk;
        const b = Math.min(m.total - 1, a + chunk - 1);
        if (a <= b) parts.push({ i, a, b, part: path.join(dir, `.${m.f.name}.part${i}`) });
      }
      // 预先把已存在的分片（上次取消/中断留下的）计入进度，避免进度条从头开始
      let preDone = 0;
      for (const p of parts) {
        try {
          const st = await fsp.stat(p.part);
          preDone += Math.min(st.size, p.b - p.a + 1);
        } catch (_) {}
      }
      if (preDone > 0) doneBytes += preDone;

      let lastFileErr = null;
      let assembled = false;
      for (let ui = 0; ui < m.urls.length; ui++) {
        const url = m.urls[ui];
        if (ui > 0) {
          // 换源：清掉上一源没下完的分片，重新开始（进度回退，避免拼出坏文件）
          for (const p of parts) {
            try {
              const st = await fsp.stat(p.part);
              doneBytes = Math.max(0, doneBytes - Math.min(st.size, p.b - p.a + 1));
            } catch (_) {}
            await fsp.unlink(p.part).catch(() => {});
          }
          emit('downloading', { file: m.f.name, speed: 0 });
        }
        try {
          await Promise.all(parts.map((p) => fetchChunkToFile(url, p.a, p.b, p.part, ctx)));
          assembled = true;
          break;
        } catch (e) {
          if (isCancelErr(e, ctx)) throw new Error('cancelled');
          lastFileErr = e;
        }
      }
      if (!assembled) throw lastFileErr || new Error('下载失败');
      // 拼装成最终文件（写 .tmp 再原子改名）
      await openPartStreams(parts, tempDest);
      const st = await fsp.stat(tempDest);
      if (st.size !== m.total) throw new Error(`文件大小不符：${m.f.name} ${st.size}/${m.total}`);
      await fsp.rename(tempDest, m.dest);
      emit('downloading', { file: m.f.name });
    }
    emit('done', { percent: 100, speed: 0 });
    return { ok: true, files: metas.map((m) => ({ name: m.f.name, size: m.total })), bytes: grandTotal, elapsedMs: Date.now() - startedAt };
  } catch (e) {
    const cancelled = isCancelErr(e, ctx);
    emit(cancelled ? 'cancelled' : 'error', { error: formatError(e), speed: 0 });
    if (cancelled) return { ok: false, error: 'cancelled' };
    return { ok: false, error: formatError(e) };
  } finally {
    // 取消 / 出错时断掉所有还在飞的请求
    for (const c of ctx.controllers) { try { c.abort(); } catch (_) {} }
  }
}

module.exports = { downloadModel, formatError };
