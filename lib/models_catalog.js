// models_catalog.js — 可选的本地语音识别模型目录（不含模型文件；由应用内“模型”面板按需下载）
'use strict';
const fs = require('fs');
const path = require('path');

const MIRROR = process.env.HF_ENDPOINT || 'https://hf-mirror.com';
const OFFICIAL = 'https://huggingface.co';

// 允许用环境变量覆盖模型根目录（主要用于测试空目录 / 自定义位置）
const MODEL_ROOT = process.env.VH_MODELS_DIR
  ? path.resolve(process.env.VH_MODELS_DIR)
  : path.join(__dirname, '..', 'models');

function file(relUrl, name, size) {
  return {
    name,
    size,
    urls: [
      MIRROR + '/' + relUrl,
      OFFICIAL + '/' + relUrl
    ]
  };
}

// 固定到具体提交，保证文件清单和字节数不会随上游更新变化（URL 里的字节数是实测值）
const SV = 'csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/resolve/2365baeacb507f821a0c8120fcee3d484dba7a07/';
const Q06 = 'Qwen/Qwen3-ASR-0.6B-hf/resolve/7f1569a48a89f3e3f4dc3a5c9d28bddd903bc76c/';
const Q17 = 'Qwen/Qwen3-ASR-1.7B-hf/resolve/bcd2b5b7f32b480ab5790554cfa8347f246a14f3/';

const QWEN_SMALL_FILES = [
  ['chat_template.jinja', 1434],
  ['config.json', 2398],
  ['generation_config.json', 165],
  ['model.safetensors', 1564928088],
  ['processor_config.json', 487],
  ['tokenizer.json', 11429653],
  ['tokenizer_config.json', 998]
];
const QWEN_LARGE_FILES = [
  ['chat_template.jinja', 1434],
  ['config.json', 2399],
  ['generation_config.json', 165],
  ['model.safetensors', 4076193080],
  ['processor_config.json', 487],
  ['tokenizer.json', 11429653],
  ['tokenizer_config.json', 998]
];

const MODELS = [
  {
    id: 'sensevoice',
    tier: 'light',
    tierLabel: '轻量',
    name: 'SenseVoice-Small',
    desc: '约 229 MB · CPU 即可运行 · 中英日韩粤 · 下载快、速度快',
    approx: '229 MB',
    engine: 'node',
    dir: 'sensevoice',
    requires: [],
    files: [
      file(SV + 'tokens.txt', 'tokens.txt', 315894),
      file(SV + 'model.int8.onnx', 'model.int8.onnx', 239233841)
    ]
  },
  {
    id: 'qwen3-asr-0.6b',
    tier: 'medium',
    tierLabel: '中等',
    name: 'Qwen3-ASR-0.6B',
    desc: '约 1.5 GB · 准确率更高 · 需要 Python 识别环境 + NVIDIA 显卡（约 3 GB 显存）',
    approx: '1.5 GB',
    engine: 'python',
    dir: 'qwen3-asr-0.6b',
    requires: ['python', 'gpu'],
    files: QWEN_SMALL_FILES.map(([n, s]) => file(Q06 + n, n, s))
  },
  {
    id: 'qwen3-asr-1.7b',
    tier: 'large',
    tierLabel: '大',
    name: 'Qwen3-ASR-1.7B',
    desc: '约 4.1 GB · 识别最准（实测专有名词/中英混说全对）· 需要 Python 识别环境 + NVIDIA 显卡（约 4 GB 显存）',
    approx: '4.1 GB',
    engine: 'python',
    dir: 'qwen3-asr-1.7b',
    requires: ['python', 'gpu'],
    files: QWEN_LARGE_FILES.map(([n, s]) => file(Q17 + n, n, s))
  }
];

function getModel(id) {
  return MODELS.find((m) => m.id === id) || null;
}
function modelDir(model) {
  return path.join(MODEL_ROOT, model.dir);
}
function filePath(model, f) {
  return path.join(modelDir(model), f.name);
}
function isModelInstalled(model) {
  if (!model || !model.files || !model.files.length) return false;
  try {
    return model.files.every((f) => {
      const st = fs.statSync(filePath(model, f));
      return st.isFile() && st.size > 0;
    });
  } catch (_) { return false; }
}
function totalBytes(model) {
  return (model && model.files || []).reduce((a, f) => a + (f.size || 0), 0);
}

module.exports = {
  MIRROR, OFFICIAL, MODEL_ROOT, MODELS,
  getModel, modelDir, filePath, isModelInstalled, totalBytes
};
