// session_match.js — 把语音识别出的一句话匹配到某个对话（标题 / 本地别名 / 拼音容错）
// 纯函数，无 IO；main.js 通过 IPC 调用，便于单独测试。
'use strict';
const { pinyin } = require('pinyin-pro');

const CN_NUM = { '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };

function normalizeText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[^\w\u4e00-\u9fff]/g, '');
}

// 去掉“切换到 / 在…那个对话里 / 发给 / 帮我选”等口语壳，得到可能的对话名
function stripScaffold(s) {
  let t = s;
  for (let i = 0; i < 4; i++) {
    const before = t;
    t = t.replace(/^(?:请|帮我|帮忙|麻烦|我想|我要|把|给|我)+/, '');
    t = t.replace(/^(?:切换到|切换|切到|换到|换成|换|打开|发给|发送给|发到|发消息给|对|跟|和|选择|选|找|去|在)/, '');
    if (t === before) break;
  }
  // 末尾的“那个对话里 / 吧 / 呀”等；只去一层，保留“主对话”这类原名由 raw 探针兜底
  t = t.replace(/(?:这个|那个)?(?:对话|会话|聊天|窗口|页面)?(?:里面|里|中)?(?:吧|啊|呀|呢|吗|哦|一下|呗)*$/, '');
  t = t.replace(/(?:这个|那个)$/, '');
  return t;
}

function makeProbes(raw) {
  const norm = normalizeText(raw);
  const set = new Set();
  if (norm) set.add(norm);
  const a = stripScaffold(norm);
  if (a) set.add(a);
  // 再加一层：如果还以“在/对/给”等开头再剥一次
  const b = stripScaffold(a);
  if (b) set.add(b);
  return [...set].filter((x) => x.length > 0);
}

function toPinyinSyllables(s) {
  try {
    return pinyin(s, { toneType: 'none', type: 'array' })
      .map((x) => String(x || '').toLowerCase())
      .filter(Boolean);
  } catch (_) {
    return [...s];
  }
}

function bigramDice(a, b) {
  const sa = Array.isArray(a) ? a : [...a];
  const sb = Array.isArray(b) ? b : [...b];
  if (!sa.length || !sb.length) return 0;
  if (sa.length === 1 || sb.length === 1) {
    return sa.filter((x) => sb.includes(x)).length / Math.max(sa.length, sb.length);
  }
  const map = new Map();
  for (let i = 0; i < sa.length - 1; i++) {
    const k = sa[i] + '\u0001' + sa[i + 1];
    map.set(k, (map.get(k) || 0) + 1);
  }
  let inter = 0;
  for (let i = 0; i < sb.length - 1; i++) {
    const k = sb[i] + '\u0001' + sb[i + 1];
    const c = map.get(k) || 0;
    if (c > 0) { map.set(k, c - 1); inter++; }
  }
  return (2 * inter) / ((sa.length - 1) + (sb.length - 1));
}

function levDist(a, b) {
  const sa = Array.isArray(a) ? a : [...a];
  const sb = Array.isArray(b) ? b : [...b];
  const m = sa.length, n = sb.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    const cur = new Array(n + 1);
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = sa[i - 1] === sb[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[n];
}

function charSim(p, k) {
  if (!p || !k) return 0;
  if (p === k) return 1;
  if (k.length >= 2 && p.includes(k)) {
    return 0.80 + Math.min(0.12, 0.12 * (k.length / p.length));
  }
  if (p.length >= 2 && k.includes(p)) {
    return 0.76 + Math.min(0.12, 0.12 * (p.length / k.length));
  }
  const dice = bigramDice([...p], [...k]);
  const lev = 1 - levDist([...p], [...k]) / Math.max(p.length, k.length);
  return Math.max(dice, lev) * 0.85;
}

function pinyinSim(p, k) {
  const pa = toPinyinSyllables(p);
  const ka = toPinyinSyllables(k);
  if (!pa.length || !ka.length) return 0;
  const pj = pa.join('');
  const kj = ka.join('');
  if (!pj || !kj) return 0;
  if (pj === kj) return 0.94;
  if (kj.length >= 4 && pj.includes(kj)) return 0.86;
  if (pj.length >= 4 && kj.includes(pj)) return 0.84;
  const dice = bigramDice(pa, ka);
  const lev = 1 - levDist(pa, ka) / Math.max(pa.length, ka.length);
  // 按拼音字符比较对多音节同音/近音更宽容（如 流心雨 vs 流星雨：liuxinyu / liuxingyu 只差 1 个字符）
  const charLev = 1 - levDist([...pj], [...kj]) / Math.max(pj.length, kj.length);
  const charDice = bigramDice([...pj], [...kj]);
  return Math.max(lev * 0.82, dice * 0.82, charLev * 0.94, charDice * 0.85);
}

function keyScore(probes, key) {
  if (!key) return 0;
  let best = 0;
  for (const p of probes) {
    const s = Math.max(charSim(p, key), pinyinSim(p, key));
    if (s > best) best = s;
  }
  return best;
}

const CANCEL_RE = /^(?:取消|算了|不用了|不选了|别选了|返回|退回|关闭|退出|没事了)$/;
const CURRENT_RE = /^(?:当前|当前对话|当前打开的对话|现在这个|现在这个对话|现在打开的|原来的|原来那个|保持当前|不切换|当前打开的)$/;
const LATEST_RE = /^(?:最近|最近的|最近那个|最新|最新的|最新那个|刚才|刚才那个|刚刚|刚刚那个|上一个|上一个对话)$/;

function parseOrdinal(norm) {
  const s = norm.replace(/^(?:我?[选就要是]|选择|换成|换到|切换到|切到|打开)+/, '');
  const m = s.match(/^第?([一二两三四五六七八九十0-9]+)个?(?:对话|会话)?$/);
  if (!m) return null;
  const raw = m[1];
  let n = 0;
  if (/^\d+$/.test(raw)) n = Number(raw);
  else if (CN_NUM[raw]) n = CN_NUM[raw];
  if (!n || n < 1 || n > 20) return null;
  return n;
}

function matchSessions(rawText, sessions, aliases) {
  const list = Array.isArray(sessions) ? sessions : [];
  const aliasMap = aliases && typeof aliases === 'object' ? aliases : {};
  const raw = String(rawText || '').trim();
  const norm = normalizeText(raw);
  const probes = makeProbes(raw);

  if (!norm) return { mode: 'none', heard: raw, probes, candidates: [] };
  if (CANCEL_RE.test(norm)) return { mode: 'command', command: 'cancel', heard: raw, probes, candidates: [] };
  if (CURRENT_RE.test(norm)) return { mode: 'command', command: 'current', heard: raw, probes, candidates: [] };
  if (LATEST_RE.test(norm)) return { mode: 'command', command: 'latest', heard: raw, probes, candidates: [] };
  const ord = parseOrdinal(norm);
  if (ord) return { mode: 'ordinal', index: ord - 1, heard: raw, probes, candidates: [] };

  const scored = list.map((s) => {
    const alias = String(aliasMap[s.id] || '').trim();
    const aliasKey = alias ? normalizeText(alias) : '';
    const titleKey = normalizeText(s.title || '');
    let score = 0;
    let by = '';
    if (aliasKey) {
      const as = keyScore(probes, aliasKey);
      if (as > 0) { score = Math.min(1, as + 0.04); by = 'alias'; }
    }
    const ts = keyScore(probes, titleKey);
    if (ts > score) { score = ts; by = 'title'; }
    return { session: s, id: s.id, title: s.title || '', alias, score, by };
  }).filter((x) => x.score >= 0.42)
    .sort((a, b) => b.score - a.score);

  if (!scored.length || scored[0].score < 0.45) return { mode: 'none', heard: raw, probes, candidates: scored.slice(0, 3) };

  const top = scored[0];
  const second = scored[1];
  const margin = top.score - (second ? second.score : 0);
  const direct = (top.score >= 0.97 && margin >= 0.04)
    || (top.score >= 0.80 && margin >= 0.12);
  const candidates = scored.slice(0, 6);
  return {
    mode: direct ? 'direct' : 'candidates',
    heard: raw,
    probes,
    best: top,
    candidates,
    margin
  };
}

module.exports = { matchSessions, normalizeText, makeProbes };

// 简单的命令行自测：node session_match.js "语音文本" '[{"id":"1","title":"网申信息"}]' '{"1":"网申"}'
if (require.main === module) {
  const text = process.argv[2] || '';
  let sessions = [];
  let aliases = {};
  try { sessions = JSON.parse(process.argv[3] || '[]'); } catch (_) {}
  try { aliases = JSON.parse(process.argv[4] || '{}'); } catch (_) {}
  console.log(JSON.stringify(matchSessions(text, sessions, aliases), null, 2));
}
