# -*- coding: utf-8 -*-
"""Mouth is all you need 本地语音识别服务（Qwen3-ASR，GPU / CPU）：stdin 收任务（JSON 行），stdout 回结果。

任务: {id, cmd:"recognize", b64:"<Float32 PCM 16k mono base64>"}
结果: {id, ok:true, text:"...", ms:123} / {id, ok:false, error:"..."}
启动完成后输出 {"ready": true}。

调试单独运行:
  asr_env/Scripts/python.exe lib/asr_server.py --model models/qwen3-asr-1.7b --context "语音台,豆包,Mouth is all you need"
"""
import argparse
import base64
import json
import os
import sys
import tempfile
import time
import wave

import numpy as np


def log(*a):
    sys.stderr.write('[asr] ' + ' '.join(str(x) for x in a) + '\n')
    sys.stderr.flush()


def write_wav(path, samples, sr=16000):
    pcm = np.clip(samples, -1.0, 1.0)
    pcm = (pcm * 32767.0).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def trim_silence(x, sr=16000, thresh=0.008):
    """去掉首尾静音（保留 120ms 余量），避免把 1.5 秒尾部静音喂给模型。"""
    if x.size == 0:
        return x
    win = max(1, int(sr * 0.02))
    n = x.size // win
    if n <= 0:
        return x
    frames = np.abs(x[:n * win].reshape(n, win)).max(axis=1)
    active = np.where(frames > thresh)[0]
    if active.size == 0:
        return x
    a = max(0, active[0] * win - int(sr * 0.12))
    b = min(x.size, (active[-1] + 1) * win + int(sr * 0.12))
    return x[a:b].copy()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model', required=True, help='本地模型目录（Qwen3-ASR-1.7B-hf）')
    ap.add_argument('--device', default='cuda')
    ap.add_argument('--dtype', default='bfloat16')
    ap.add_argument('--language', default='Chinese', help='Chinese / English / ...，留空为自动检测')
    ap.add_argument('--context', default='', help='热词/领域上下文提示（如专有名词列表）')
    ap.add_argument('--max-new-tokens', type=int, default=512)
    ap.add_argument('--no-warmup', action='store_true')
    args = ap.parse_args()

    try:
        import torch
        from transformers import AutoProcessor, AutoModelForMultimodalLM
        from transformers.utils import logging as hf_logging
        hf_logging.disable_progress_bar()
        try:
            from zhconv import convert as zh_convert
        except Exception:  # noqa: BLE001
            zh_convert = None
    except Exception as e:  # noqa: BLE001
        sys.stderr.write('IMPORT_FAILED: %r\n' % (e,))
        sys.exit(3)

    if args.device.startswith('cuda') and not torch.cuda.is_available():
        sys.stderr.write('CUDA_UNAVAILABLE\n')
        sys.exit(4)

    t0 = time.time()
    try:
        processor = AutoProcessor.from_pretrained(args.model, local_files_only=True)
        model = AutoModelForMultimodalLM.from_pretrained(args.model, dtype=torch.bfloat16 if args.dtype == 'bfloat16' else torch.float16, local_files_only=True)
        model = model.to(args.device)
        model.eval()
    except Exception as e:  # noqa: BLE001
        import traceback
        sys.stderr.write('INIT_FAILED: %s\n' % traceback.format_exc())
        sys.exit(3)
    log('model loaded in %.1fs on %s' % (time.time() - t0, args.device))

    def transcribe(samples):
        samples = trim_silence(np.asarray(samples, dtype=np.float32), 16000)
        dur = samples.size / 16000.0
        if dur < 0.15:
            return ''
        tmp = os.path.join(tempfile.gettempdir(), 'vh_asr_%d.wav' % os.getpid())
        write_wav(tmp, samples, 16000)
        kw = {'audio': tmp}
        if args.language:
            kw['language'] = args.language
        if args.context:
            kw['prompt'] = args.context
        inputs = processor.apply_transcription_request(**kw)
        inputs = inputs.to(model.device, model.dtype)
        max_new = int(min(args.max_new_tokens, max(64, dur * 12 + 32)))
        with torch.inference_mode():
            out = model.generate(**inputs, max_new_tokens=max_new, do_sample=False)
        gen = out[:, inputs['input_ids'].shape[1]:]
        texts = processor.decode(gen, return_format='transcription_only')
        text = (texts[0] if texts else '').strip()
        if zh_convert and text:
            text = zh_convert(text, 'zh-cn')  # 统一输出简体中文
        return text

    if not args.no_warmup:
        try:
            t1 = time.time()
            transcribe(np.zeros(int(16000 * 0.5), dtype=np.float32))
            log('warmup ok in %.1fs' % (time.time() - t1))
        except Exception as e:  # noqa: BLE001
            log('warmup failed:', repr(e))

    sys.stdout.write(json.dumps({'ready': True}) + '\n')
    sys.stdout.flush()

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            m = json.loads(line)
        except Exception:  # noqa: BLE001
            continue
        rid = m.get('id')
        try:
            if m.get('cmd') != 'recognize':
                raise ValueError('unknown_cmd')
            raw = base64.b64decode(m.get('b64') or '')
            samples = np.frombuffer(raw, dtype='<f4').astype(np.float32)
            t1 = time.time()
            text = transcribe(samples)
            ms = int((time.time() - t1) * 1000)
            out = {'id': rid, 'ok': True, 'text': text, 'ms': ms}
        except Exception as e:  # noqa: BLE001
            out = {'id': rid, 'ok': False, 'error': str(e)[:300]}
        sys.stdout.write(json.dumps(out, ensure_ascii=False) + '\n')
        sys.stdout.flush()


if __name__ == '__main__':
    main()
