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

function rankSessions(rawText, sessions, aliases) {
  const list = Array.isArray(sessions) ? sessions : [];
  const aliasMap = aliases && typeof aliases === 'object' ? aliases : {};
  const raw = String(rawText || '').trim();
  const norm = normalizeText(raw);
  const probes = makeProbes(raw);
  if (!norm) return { mode: 'none', probe: raw, probes, best: null, candidates: [], margin: 0 };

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

  if (!scored.length || scored[0].score < 0.45) {
    return { mode: 'none', probe: raw, probes, best: null, candidates: scored.slice(0, 3), margin: 0 };
  }
  const top = scored[0];
  const second = scored[1];
  const margin = top.score - (second ? second.score : 0);
  const direct = (top.score >= 0.97 && margin >= 0.04)
    || (top.score >= 0.80 && margin >= 0.12);
  const candidates = scored.slice(0, 6);
  return { mode: direct ? 'direct' : 'candidates', probe: raw, probes, best: top, candidates, margin };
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

  const r = rankSessions(raw, list, aliasMap);
  const out = { mode: r.mode, heard: raw, probes: r.probes, candidates: r.candidates };
  if (r.best) { out.best = r.best; out.margin = r.margin; }
  return out;
}

// ---------- 句子开头的“选对话”前缀（点大按钮直接说话时用） ----------
// 例：「在网申那个对话里，帮我写周报」「帮我选网申那个对话」「切换到算法二，看下报错」「跟网申说：你好」
const FILL = '(?:(?:嗯+|呃+|啊+|那个|这个|请|麻烦|帮我|帮忙|你帮我|你给我|你|给我|先|就|好的|然后|再|接着)+)?';
const NAME = '([^\\s，,。.、！!？?；;：:]{1,24}?)';

const RE_LOC = new RegExp(
  '^' + FILL + '?在\\s*' + NAME + '\\s*(?:(这个|那个)\\s*)?((?:对话|会话|聊天|窗口|页面)(?:群|组|列表)?)?\\s*(里面|里|中|内)(?:面|边)?\\s*(.*)$', 's');
const RE_SAY = new RegExp(
  '^' + FILL + '?(?:跟|和|对)\\s*' + NAME + '\\s*(?:说|讲|问)(?:一下|一句|两句|一声)?\\s*(?:[，,。.、；;：:]\\s*)?(.*)$', 's');
const RE_VERB = new RegExp(
  '^' + FILL + '?(?:把|给我)?\\s*(切换到|切换|切到|换到|换成|换|打开|去|找到|找一下|找找|寻找|搜寻|搜索|搜一下|搜到|翻到|翻出|找出|定位到|定位|带我去|领我去|让我去|找|选择|选|发给|发送给|发到|发消息给)\\s*' + NAME + '\\s*' +
  '(?:(这个|那个)\\s*)?((?:对话|会话|聊天|窗口|页面)(?:群|组|列表)?)?\\s*(里面|里|中|内)?(?:面|边)?\\s*' +
  // 允许“帮我问一下 / 说一句 / 告诉它”这类口头尾缀，再接标点或正文
  '(?:(?:帮我|帮忙|你帮我|给我|请|麻烦)?\\s*(?:问问|问一下|问一句|问|说说|说一下|说一句|说|讲讲|讲一下|讲|发一下|发|告诉(?:它|他|她)?)(?:一下|一句|一声|两句)?\\s*)?' +
  '([，,。.、；;：:!！?？\\s].*)?$', 's');
const RE_NAME = new RegExp(
  '^' + FILL + NAME + '\\s*(?:(这个|那个)\\s*)?((?:对话|会话|聊天|窗口|页面)(?:群|组|列表)?)\\s*(里面|里|中|内)?(?:面|边)?\\s*' +
  '([，,。.、；;：:!！?？\\s].*)?$', 's');

function tidyName(n) {
  let t = String(n || '').trim();
  t = t.replace(/^(?:这个|那个|一下|下|一个|一遍|一下子)+/, '');
  t = t.replace(/的$/, ''); // 「搜索神圣套的对话」→ 神圣套
  return t.trim();
}

function cleanRemainder(s) {
  let t = String(s || '');
  for (let i = 0; i < 4; i++) {
    const before = t;
    t = t.replace(/^[\s，,。.、；;：:!！?？~～\-—…]+/, '');
    t = t.replace(/^(?:然后|接着|接下来|另外|那|好的|好|嗯|呃|对|并且|并|再)\s*[，,、：:]?\s*/, '');
    t = t.replace(/^(?:跟它|和它|对它|给它|跟我说|和我说|对我说)\s*(?:说|讲|问)(?:一下|一句|两句|一声)?\s*[，,。.、；;：:]?\s*/, '');
    t = t.replace(/^(?:帮我|帮忙|你帮我|给我|请|麻烦)\s*(?:问问|问一下|问一句|问|说说|说一下|说一句|说|讲讲|讲一下|讲|发一下|发|告诉(?:它|他|她)?)(?:一下|一句|两句|一声)?\s*[，,。.、；;：:!！?？]?\s*/, '');
    t = t.replace(/^(?:发|说|问|讲)(?:一句话|一句|一下|一条|一声)\s*[，,。.、；;：:]?\s*/, '');
    t = t.replace(/^(?:说|问|讲)(?!一下|一句|点什么|个|什么|情况|明|清楚|法|完|了|过|着|起|到|不定|不准|实话)\s*/, '');
    if (t === before) break;
  }
  return t.trim();
}

function extractSelectionCandidates(rawText) {
  const raw = String(rawText || '').trim();
  const out = [];
  if (!raw) return out;
  let m;
  m = RE_LOC.exec(raw);
  if (m) {
    const name = tidyName(m[1]);
    if (name) {
      const hasNoun = !!m[3];
      out.push({ kind: 'loc', name, altName: '', remainder: m[5] || '', hasNoun, phrase: name + (m[2] || '') + (m[3] || '') + (m[4] || '') });
    }
  }
  m = RE_SAY.exec(raw);
  if (m) {
    const name = tidyName(m[1]);
    if (name) out.push({ kind: 'say', name, altName: '', remainder: m[2] || '', hasNoun: true, phrase: name });
  }
  m = RE_VERB.exec(raw);
  if (m) {
    const name = tidyName(m[2]);
    if (name) {
      // 分组：m[1]=动词 m[2]=名字 m[3]=这个/那个 m[4]=对话/会话… m[5]=里面/里 m[6]=剩余文本
      out.push({
        kind: 'verb', verb: m[1], name,
        altName: m[4] ? (name + (m[3] || '') + m[4]) : '',
        remainder: m[6] || '', hasNoun: !!m[4],
        phrase: m[1] + name + (m[3] || '') + (m[4] || '')
      });
    }
  }
  m = RE_NAME.exec(raw);
  if (m) {
    const name = tidyName(m[1]);
    if (name) {
      out.push({
        kind: 'name', name,
        altName: name + (m[2] || '') + (m[3] || ''),
        remainder: m[5] || '', hasNoun: true,
        phrase: m[1] + (m[2] || '') + (m[3] || '') + (m[4] || '')
      });
    }
  }
  // 去重（同一名字 + 同一剩余文本）
  const seen = new Set();
  return out.filter((c) => {
    const k = c.name + '\u0001' + (c.remainder || '');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// 只做语法判断：这句话看起来像不像开头在选对话（不用查会话列表）
function looksLikeSelection(rawText) {
  return extractSelectionCandidates(rawText).length > 0;
}

// 句子开头带选对话指令时：命中返回选中的对话（direct / candidates）和剩余要发送的内容；
// 不像选对话或匹配不到可靠结果 → hit:false，调用方按普通消息整句发送。
function parseSelection(rawText, sessions, aliases) {
  const raw = String(rawText || '').trim();
  const out = { hit: false, heard: raw, remainder: raw, candidates: [] };
  if (!raw) return out;
  const cands = extractSelectionCandidates(raw);
  if (!cands.length) return out;
  const list = Array.isArray(sessions) ? sessions : [];
  if (!list.length) return out;
  const aliasMap = aliases && typeof aliases === 'object' ? aliases : {};
  let chosen = null;
  for (const c of cands) {
    let bestRank = null;
    for (const nm of [c.name, c.altName].filter(Boolean)) {
      const r = rankSessions(nm, list, aliasMap);
      if (r.mode === 'none' || !r.best) continue;
      if (!bestRank || r.best.score > bestRank.best.score) bestRank = r;
    }
    if (!bestRank) continue;
    // “在XX里”没有“对话/会话”字样时：必须几乎精确命中，且后面要么有标点/空、要么直接接指令，
    // 避免把“在网申系统里…”“在工作里我觉得…”当成选对话
    if (c.kind === 'loc' && !c.hasNoun) {
      if (bestRank.best.score < 0.97) continue;
      const rr = String(c.remainder || '').replace(/^\s+/, '');
      if (rr && !/^(?:[，,。.、；;：:!！?？]|帮我|给我|请|你|把|发|说|问|讲|告诉|然后|再|接着|麻烦)/.test(rr)) continue;
    }
    if (!chosen || bestRank.best.score > chosen.rank.best.score) chosen = { c, rank: bestRank };
  }
  if (!chosen) return out;
  const rem = cleanRemainder(chosen.c.remainder);
  // “跟XX说的那样…”不是选对话，是普通陈述
  if (chosen.c.kind === 'say' && /^(?:的|了|过|着|得|完|到|起|吗|呢|吧|什么|怎么|为什么|是不是|有没有|那样|这样|一样)/.test(rem)) return out;
  const rank = chosen.rank;
  const accept = rank.mode === 'direct' || (rank.mode === 'candidates' && rank.best.score >= 0.60);
  if (!accept) return out;
  return {
    hit: true,
    mode: rank.mode,
    heard: raw,
    probes: rank.probes,
    best: rank.best,
    candidates: rank.candidates,
    margin: rank.margin,
    remainder: rem,
    phrase: chosen.c.phrase,
    kind: chosen.c.kind,
    name: chosen.c.name
  };
}

// ---------- 句首的“新开对话 / 新开工作空间”指令 ----------
// 例：「新开一个对话」「帮我重新新建一个会话，我们来做一个新的问题」「新开，帮我写周报」
//     「新开一个工作空间，帮我写周报」「新建一个工作空间，叫抖音运营，…」
const NFILL = '(?:(?:嗯+|呃+|啊+|那个|这个|请|麻烦|你帮我|帮我|帮忙|你|给我|我想|我要|想|要|先|然后|那|就|好的|再|接着|接下来)+)?';
const NSEP = '(?:[，,。.、；;：:!！?？~～\\s]+)';
const RE_NEW_WS = new RegExp(
  '^' + NFILL + '\\s*(?:重新)?(?:新开|新建|创建|新创建|再建|新增|新加|加|开)\\s*(?:一个|个|一下)?\\s*(?:新的|新)?\\s*' +
  '(?:工作空间|工作区|空间|分组|项目空间)' +
  '(?:\\s*[，,、]?\\s*(?:名字|名称)?(?:叫做|叫|名为|为|是)\\s*([^\\s，,。.、；;：:!！?？]{1,20}))?' +
  '\\s*(.*)$', 's');
const RE_NEW_CHAT_A = new RegExp(
  '^' + NFILL + '\\s*(?:重新)?(?:新开|新建|重开|重新开|再开|另开|开)\\s*(?:一个|个|一下)?\\s*(?:新的|新)?\\s*' +
  '(?:对话|会话|聊天窗口|聊天|话题)\\s*(.*)$', 's');
const RE_NEW_CHAT_B = new RegExp(
  '^' + NFILL + '\\s*(?:重新)?(?:新开|重开|重新开|重新新建)\\s*(?:一下)?(?:' + NSEP + '(.*)|$)', 's');
const RE_NEW_CHAT_C = new RegExp(
  '^' + NFILL + '\\s*(?:新对话|新会话|新的对话|新的会话)(?:' + NSEP + '(.*)|$)', 's');

// 去掉“新开工作空间，选文件夹，…”里的“选文件夹”口头语
function cleanNewChatRemainder(s) {
  let t = cleanRemainder(s);
  // “开个新会话吧”这种只有语气词尾巴的不算正文
  t = t.replace(/^[吧呀啊呢嘛哦呗]+(?:[，,。.、；;：:!！?？~～\s]*)$/, '');
  for (let i = 0; i < 3; i++) {
    const before = t;
    t = t.replace(/^(?:选|选择|挑|关联|添加)(?:一个|个|一下)?(?:本地)?(?:文件夹|目录)(?:的话)?\s*[，,。.、；;：:]?\s*/, '');
    if (t === before) break;
  }
  return t.trim();
}

// 只做语法判断：这句话是不是开头在说“新开一个对话 / 新开一个工作空间”
// 不是的话返回 hit:false，调用方按普通消息发送。
function parseNewChat(rawText) {
  const raw = String(rawText || '').trim();
  const out = { hit: false, heard: raw, mode: '', name: '', remainder: raw };
  if (!raw) return out;
  let m = RE_NEW_WS.exec(raw);
  if (m) {
    const rest = m[2] || '';
    const phrase = raw.slice(0, raw.length - rest.length).replace(/[\s，,。.、；;：:!！?？]+$/, '');
    return { hit: true, heard: raw, mode: 'workspace', name: (m[1] || '').trim(), remainder: cleanNewChatRemainder(rest), phrase };
  }
  for (const re of [RE_NEW_CHAT_A, RE_NEW_CHAT_B, RE_NEW_CHAT_C]) {
    m = re.exec(raw);
    if (m) {
      const rest = m[1] || '';
      const phrase = raw.slice(0, raw.length - rest.length).replace(/[\s，,。.、；;：:!！?？]+$/, '');
      return { hit: true, heard: raw, mode: 'chat', name: '', remainder: cleanNewChatRemainder(rest), phrase };
    }
  }
  return out;
}

module.exports = { matchSessions, parseSelection, looksLikeSelection, extractSelectionCandidates, cleanRemainder, parseNewChat, normalizeText, makeProbes };

// 简单的命令行自测：node session_match.js "语音文本" '[{"id":"1","title":"网申信息"}]' '{"1":"网申"}'
if (require.main === module) {
  const text = process.argv[2] || '';
  let sessions = [];
  let aliases = {};
  try { sessions = JSON.parse(process.argv[3] || '[]'); } catch (_) {}
  try { aliases = JSON.parse(process.argv[4] || '{}'); } catch (_) {}
  console.log(JSON.stringify(matchSessions(text, sessions, aliases), null, 2));
}
