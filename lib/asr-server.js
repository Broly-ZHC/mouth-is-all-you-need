'use strict';
// 本地离线语音识别服务：stdin 收任务（JSON 行），stdout 回结果
// 任务: {id, cmd:"recognize", b64:"<Float32 PCM 16k mono base64>"}
// 结果: {id, ok:true, text:"..."} / {id, ok:false, error:"..."}

const path = require('path');
const fs = require('fs');
const readline = require('readline');
const sherpa = require('sherpa-onnx-node');

// 用法: node asr-server.js [--model <模型目录>]（默认 models/sensevoice）
function arg(name, def) {
  const p = process.argv.find((x) => x.startsWith('--' + name + '='));
  if (p) return p.slice(name.length + 3);
  const i = process.argv.indexOf('--' + name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return def;
}

const MODEL_DIR = path.resolve(arg('model', path.join(__dirname, '..', 'models', 'sensevoice')));
const MODEL_FILE = path.join(MODEL_DIR, 'model.int8.onnx');
const TOKENS_FILE = path.join(MODEL_DIR, 'tokens.txt');

if (!fs.existsSync(MODEL_FILE) || !fs.existsSync(TOKENS_FILE)) {
  process.stderr.write('MODEL_MISSING: ' + MODEL_FILE + '\n');
  process.exit(2);
}

let recognizer;
try {
  recognizer = new sherpa.OfflineRecognizer({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      senseVoice: {
        model: MODEL_FILE,
        language: 'zh',
        useInverseTextNormalization: 1
      },
      tokens: TOKENS_FILE,
      numThreads: 2,
      provider: 'cpu',
      debug: 0
    }
  });
  process.stdout.write(JSON.stringify({ ready: true }) + '\n');
} catch (e) {
  process.stderr.write('INIT_FAILED: ' + (e && e.stack ? e.stack : String(e)) + '\n');
  process.exit(3);
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on('line', (line) => {
  if (!line.trim()) return;
  let m;
  try { m = JSON.parse(line); } catch (e) { return; }
  const id = m.id;
  try {
    if (m.cmd === 'recognize') {
      const buf = Buffer.from(m.b64 || '', 'base64');
      const len = Math.floor(buf.byteLength / 4);
      const samples = new Float32Array(len);
      for (let i = 0; i < len; i++) samples[i] = buf.readFloatLE(i * 4);
      const stream = recognizer.createStream();
      stream.acceptWaveform({ sampleRate: 16000, samples });
      recognizer.decode(stream);
      const r = recognizer.getResult(stream);
      process.stdout.write(JSON.stringify({ id, ok: true, text: (r && r.text) || '' }) + '\n');
    } else {
      process.stdout.write(JSON.stringify({ id, ok: false, error: 'unknown_cmd' }) + '\n');
    }
  } catch (e) {
    process.stdout.write(JSON.stringify({ id, ok: false, error: String(e && e.message || e) }) + '\n');
  }
});
