<div align="center">
  <img src="docs/banner.svg" alt="Mouth is all you need" width="100%">

  <p>
    <a href="README.md">简体中文</a> &nbsp;·&nbsp; <a href="README_EN.md"><b>English</b></a>
  </p>

  <p>
    <img alt="Name" src="https://img.shields.io/badge/Mouth%20is%20all%20you%20need-hands--free-ec4899">
    <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078D6?logo=windows&logoColor=white">
    <img alt="Electron" src="https://img.shields.io/badge/Electron-33-47848F?logo=electron&logoColor=white">
    <img alt="Node.js" src="https://img.shields.io/badge/Node.js-20%2B-339933?logo=nodejs&logoColor=white">
    <img alt="Models" src="https://img.shields.io/badge/models-SenseVoice%20%7C%20Qwen3--ASR-8b5cf6">
    <img alt="License" src="https://img.shields.io/badge/license-MIT-green">
  </p>

  <h3>Free your hands. Let your mouth run your AI.</h3>

  <p>
    In 2017, a paper called <i>Attention Is All You Need</i> kicked off the modern AI era.<br>
    Nearly a decade later, AI can write code, edit papers and run analyses —<br>
    yet getting it to work still means switching windows, hunting for a chat and typing.<br>
    The AI got smart; your hands still do the chores.<br><br>
    <b>Mouth is all you need</b> closes that last mile: all the dispatching is done with your mouth.
  </p>

  <p>
    <img src="docs/screenshot-home.png" alt="Mouth is all you need main window" width="470">
  </p>

  <p>
    <a href="https://github.com/Broly-ZHC/mouth-is-all-you-need/releases/latest"><b>⬇️ Download the Windows portable EXE (no Node / Python needed)</b></a>
    &nbsp;·&nbsp;
    <a href="#-three-steps-for-beginners">See the 3-step quick start</a>
  </p>
</div>

---

## 📦 No code? Just download the EXE

> **Windows portable build**: one single EXE. Double-click to run — no Node.js / Python install, no command line needed.
> Download from [Releases](https://github.com/Broly-ZHC/mouth-is-all-you-need/releases/latest) (file name like `Mouth-is-all-you-need-1.3.0-portable.exe`).

<p align="center">
  <img src="docs/quickstart.svg" alt="Three steps: download EXE, download a speech model, click a big button and talk" width="100%">
</p>

### 🧑‍🍳 Three steps for beginners

| Step | What to do | Notes |
|---|---|---|
| **① Download & run** | Double-click `Mouth-is-all-you-need-*-portable.exe` | No install. A floating window appears in the bottom-right corner; `Ctrl+Alt+Space` hides / shows it. On first run a config file is created under `%APPDATA%\mouth-is-all-you-need\data\` (`config.json` / `state.json` / `aliases.json` / `logs\` / `models\`).<br>If Windows shows “Windows protected your PC”: click **More info → Run anyway** (personal project without a code-signing certificate — expected). |
| **② Download a speech model** | Click **「模型」** (top-right) → click **「下载」** on the “轻量 · SenseVoice-Small” card (~229 MB) → click **「使用」** when done | The download shows progress, speed and ETA; it can be cancelled and resumed. When the footer says ready (识别就绪), you can talk. The “medium / large” tiers are more accurate (need an NVIDIA GPU + extra Python env, see [Speech models](#-speech-models)). |
| **③ Click a big button & talk** | Click the button of the AI you want (`WorkBuddy` / `豆包` / `DeepSeek` / `Gemini`) and just speak | e.g. 「在网申那个对话里，帮我写周报」 (“in the 网申 chat, write my weekly report”). It stops after ~1.5 s of silence (or click again). Then it recognizes → switches (or creates) the chat → focuses the window → clicks the input → pastes → presses Enter → the button turns green “已发送”. |

> **Tips**
> - If the client is **already running**, it works right away (the window is found by process name) — no path setup needed. To let it launch a closed client automatically, set that app's `launch` path in 「配置」.
> - Say “新开一个对话，我们来做一个新的问题” → the client really creates a new chat and sends the rest. Say “新开一个工作空间，帮我分析这个项目” → a folder picker opens, then WorkBuddy creates a new group/workspace from that folder and sends the message.
> - Don't remember the exact chat title? Say any short piece of it (“神圣套”, “大论文”, “算法二”). Ambiguous names are listed with numbers and re-prompted; just say “第二个” (the second one).

---

## 💡 Why the name

> *Attention is all you need.* — the 2017 paper that taught machines where to look.
>
> *Mouth is all you need.* — our point: once AI is smart enough, the only thing between you and it should be your mouth.

You probably have four AIs open on your desktop: WorkBuddy, Doubao (豆包), DeepSeek and Gemini. Each is powerful, but they don't know each other and won't come to you. Every time you want one of them, you find its window, scroll to the right chat, click the input box and start typing. Five actions, five interruptions — by the time you get there, you may have forgotten what you wanted to say.

**Mouth is all you need** is a tiny floating window in the corner of your screen with four big buttons, one per AI. Click a button and speak: it transcribes your voice locally, switches to the right AI and chat, delivers the words and presses send. Your hands can stay on the keyboard writing something else — or hold the coffee. **All you have to do is move your mouth.**

| | Before | Now |
|---|---|---|
| Find the AI | glance at the taskbar, Alt+Tab | one click on a big button |
| Find the chat | scroll the sidebar, search, recall the title | say “网申” or “流星雨” |
| Type | click the input → type → press send | it's already sent when you finish speaking |
| Cost | five interruptions, train of thought lost | one sentence |

**Three moments**

- **Mid-paragraph, you need another AI.** Your hands stay in the editor. Click 「豆包」 and say “rewrite this regex for me” — the words are already in the right chat; your eyes never left the screen.
- **Your hands are busy.** Holding coffee, or just out of the shower. Fine — all you have to do is say it.
- **Your mouth was faster all along.** A 5-second sentence is ~20 characters; typing it takes ten-plus seconds. The real saving isn't the seconds — it's **not being interrupted**.

## ✨ What It Does

- **Your mouth dispatches, your hands stay free** — finding the AI, switching chats, starting new chats, clicking the input, typing and sending are all handled; you just speak.
- **Four big buttons, one for each AI** — `WorkBuddy`, `豆包` (Doubao), `DeepSeek`, `Gemini` (Antigravity). Click to start listening; recording stops automatically after ~1.5 s of silence (or click again).
- **Local, offline speech recognition** — ships with the lightweight SenseVoice model (~229 MB, CPU-only); switch to Qwen3-ASR 0.6B / 1.7B on GPU for much better accuracy on proper nouns and mixed Chinese/English. Audio is never stored or uploaded.
- **Models downloaded on demand, never bundled** — open **「模型」 (Models)** at the top right, pick **Light / Medium / Large**, click **「下载」 (Download)** (mirror + fallback, parallel chunks, resumable, cancellable), then **「使用」 (Use)** to switch and restart the recognizer.
- **Pick a conversation by voice (no extra button needed)** — click a big button and start your sentence with the chat: “在网申那个对话里，帮我写周报” (“in the 网申 chat, help me write the weekly report”), “帮我选算法二那个对话” (“pick the 算法二 chat”), “找到神圣套那个对话，帮我问一下…” (“find the 神圣套 chat and ask …”), “切换到代码仓库，看下报错” (“switch to 代码仓库 and look at this error”). It switches to that chat and sends only the rest of the sentence; if you only named a chat, it switches and keeps listening for the message. Ambiguous names are listed with numbers and re-prompted, so you can just say “第二个” (the second one). Click 「选对话」 when you prefer to browse or search manually.
- **Start a new chat / new workspace by voice** — begin with “新开一个对话，我们来做一个新的问题” (“start a new chat, let's work on a new question”) or “新开，帮我写周报” (“new chat, help me write the weekly report”): it clicks the client's own “New chat / New conversation” button, then sends the rest of the sentence. Say only “新开一个对话” and it just creates the chat and keeps listening; the next sentence goes straight into that new chat. In WorkBuddy, “新开一个工作空间，…” (“create a new workspace, …”) first opens a folder picker, then walks the new-task page through “选择分组 → 选择本地文件夹 → confirm” and sends the text.
- **Conversation aliases** — give each chat a short, easy-to-say alias in `aliases.json`. Aliases, full titles and fragments all match, and edits take effect without restarting.
- **Close everything at once** — the status bar shows which clients are running; **「全部关闭」 (Close all)** shuts them down cleanly (graceful exit first, then process tree).
- **Floating window** — frameless, always on top, global hotkey `Ctrl+Alt+Space` to hide / show. Buttons, click positions and session lists are re-read every time, so most config edits need no restart.
- **Zero cloud dependency** — recognition and matching happen entirely on your machine; the only network access is downloading models from the mirror or Hugging Face.
- **Packaged as an EXE** — ships with Electron and a portable Python, ready to run; or rebuild it with one command (see [Build the EXE yourself](#-build-the-exe-yourself)).

## 🖼 Window tour

<p align="center">
  <img src="docs/ui-guide.svg" alt="Window tour: what each part of the floating window does" width="100%">
</p>

<p align="center">
  <img src="docs/screenshot-listening.png" width="46%" alt="Listening">
  &nbsp;
  <img src="docs/screenshot-picker.png" width="46%" alt="Voice chat picker">
</p>
<p align="center">
  <sub>Left: listening after clicking a button &nbsp;|&nbsp; Right: the picker starts listening automatically; blue tags are aliases</sub>
</p>

<p align="center">
  <img src="docs/screenshot-candidates.png" width="42%" alt="Candidates">
  &nbsp;
  <img src="docs/screenshot-models.png" width="42%" alt="Models panel">
</p>
<p align="center">
  <sub>Left: ambiguous names become a numbered shortlist and it re-listens &nbsp;|&nbsp; Right: three model tiers, download or switch on demand</sub>
</p>

<p align="center">
  <img src="docs/screenshot-models-downloading.png" width="46%" alt="Downloading a model">
</p>
<p align="center">
  <sub>Live progress, speed and ETA while downloading; cancel any time — finished chunks are kept</sub>
</p>

## 🎬 Where does one sentence go?

<p align="center">
  <img src="docs/voice-router.svg" alt="Voice command routing flow-chart" width="100%">
</p>

**Only three rules** (the first sentence is checked in the order `new chat` → `pick chat` → `plain message`):

1. Starts with **“新开…”** → the client creates a new chat / workspace first, then the rest is sent;
2. Starts with **“在XX那个对话里 / 帮我选XX / 切换到XX / 找到XX那个对话 / 跟XX说”** → matching runs locally: a single hit switches and sends the rest; several candidates are numbered and re-prompted; no hit falls back to a plain message;
3. **Anything else** → goes to the selected chat (the blue “对话：xx” tag) or to whatever chat the client has open.

Sentences that don't clearly look like a command are always sent as plain messages — **it never steals your text**.

## 🗣️ Voice command cheat-sheet

### The easiest way: click a big button and name the chat first

| What you say | What happens |
|---|---|
| `在网申那个对话里，帮我写周报` | switches to 网申 and sends only “帮我写周报” |
| `帮我选算法二那个对话` / `切换到算法二，看下这个报错` | switches to the target chat; if you only named a chat, it keeps listening for the message |
| `找到神圣套那个对话，帮我问一下射手后期用什么弓` / `搜索神圣套的对话` | “找到 / 搜索 / 翻到 XX 那个对话” also switches; “帮我问一下” is stripped and only the message body is sent |
| `跟网申说：你好` / `网申那个对话，帮我改一下简历` | switches to the target and sends the text after it |
| `在算法那个对话里，帮我分析一下` | ambiguous name: only numbered candidates are shown and it re-listens; say “第二个” or click one, and “帮我分析一下” is sent automatically |
| `新开一个对话，我们来做一个新的问题` | creates a new chat and sends “我们来做一个新的问题” as its first message |
| `重新新建一个会话，我们来做一个新的问题` / `新开，帮我写周报` / `新对话：总结一下今天的新闻` | same (`新开 / 新建 / 重开 / 重新开 / 再开 / 另开` + `对话 / 会话 / 聊天 / 话题`; a comma or “新开，…” both work) |
| `新开一个对话` (nothing after it) | only creates the chat, focuses the input and keeps listening; the next sentence is sent straight into that new chat without creating another one |
| `新开一个工作空间，帮我分析这个项目` | opens the native folder picker → on WorkBuddy walks “新建任务 → 选择分组 → 选择本地文件夹 → paste path → confirm” → then sends the text (creates a new group/workspace from the chosen folder) |
| `新开一个工作空间，名字叫周报，…` | same (only WorkBuddy has “分组 / 工作空间”; other clients show a note and fall back to a new chat) |

### Or use the 「选对话」 panel (click / search / speak)

Click the small **「选对话」 (Select chat)** button inside a big button (or right-click the big button). The panel opens and **starts listening immediately**:

| What you say | What happens |
|---|---|
| `网申` / `在网申那个对话里` / `切到毕业论文` | matches by alias, title and pinyin; a confident hit switches right away and starts listening for the message |
| `第二个` / `选第 2 个` | pick by number from a shortlist |
| `取消` / `算了` / `不用了` / `返回` | close the panel |
| `当前打开的对话` / `不切换` | clear the pinned target; send to whatever chat the client is on |
| `最近` / `刚才那个` / `上一个` | pick the most recent chat |

- Ambiguous names show only the numbered candidates and automatically listen again; clicking, searching, `↑↓` / `Enter` / `Esc` all work too.
- The **停止 / 重新说** button at the top of the panel stops or restarts listening; the search box filters by title / alias / project.
- Your choice is saved to `state.json`, and the button label becomes `对话：<alias or title>`.
- Saying `新开一个对话，…` inside the panel closes it, creates the new chat and sends the text.

### Aliases (`aliases.json`)

A plain JSON object grouped by client; **edits take effect immediately** (re-read on every match):

```json
{
  "workbuddy": { "<sessionId>": "周报" },
  "doubao": { "<conversationId>": "旅行" },
  "deepseek": { "<sessionId>": "读书" },
  "gemini": { "<conversationId>": "数学题" }
}
```

Copy `aliases.example.json` to `aliases.json` and edit it for your own chats. It is optional — without it, matching still works on titles, just without the alias boost.
> In the EXE build, `aliases.json` / `state.json` / `config.json` live under `%APPDATA%\mouth-is-all-you-need\data\`.

<details>
<summary><b>Matching rules (click to expand)</b></summary>

- Strip spoken filler first (“请 / 帮我 / 切换到 / 在…那个对话里 / 发给 / 选择 / 找 / 去 / 在 … 吧 / 呀” etc.), keeping the raw utterance as a fallback probe;
- **Aliases win**: an alias hit gets an extra boost (aliases are unique within a client and shown as blue tags in the UI);
- Containment, character similarity (edit distance + Dice), and **pinyin tolerance** via `pinyin-pro` (e.g. “流心雨” → “流星雨”, “往深信息” → “网申信息”);
- A high score with a clear lead → direct pick; otherwise the top few become candidates; too low → “not found”;
- Ordinals and the cancel / current / recent commands are parsed here too.

Try it from the command line:

```bat
node lib\session_match.js "在网申那个对话里" "[{\"id\":\"a\",\"title\":\"网申信息\"},{\"id\":\"b\",\"title\":\"流星雨\"}]" "{\"a\":\"网申\"}"
```

</details>

## 🧭 How It Works

<p align="center">
  <img src="docs/flow.svg" alt="Workflow" width="100%">
</p>

1. **Speak** — click a big button and talk (e.g. “在网申那个对话里，帮我写周报”); you can name the chat at the start of the sentence, and it switches to that chat and sends only the rest. Saying only “帮我选网申那个对话” switches the target and keeps listening for the message; “新开一个对话，…” starts a new chat first and then sends; without any chat / new-chat phrase it goes to the selected chat or the currently open one.
2. **Recognize** — a local recognizer subprocess turns the recording into text (SenseVoice via Node, Qwen3-ASR via Python).
3. **Match** — if the sentence starts with a chat-selection phrase, the local matcher finds the target by alias, title and pinyin; ambiguous matches are numbered and re-prompted. Plain messages skip this step.
4. **Deliver** — bring the target client to the foreground → click its input box → paste the text → press the send key (default `Enter`). If the client isn't running, it is launched from your config.
5. **Done** — the button flashes green with 「已发送」 (sent); details go to `logs/app.log`.

## 🚀 Run from Source (development / tinkering)

> If you just want to use it, the **EXE build** above is enough. This section is for changing code or packaging yourself.

### Requirements

| Component | Requirement | Purpose |
|---|---|---|
| OS | Windows 10 / 11 | window activation, clipboard, process management |
| Node.js | 20+ (tested on 22) | Electron app, model downloader, SenseVoice engine |
| Python | 3.10+ (tested on 3.14), available as `python` | delivery helper, WorkBuddy / Antigravity session readers, closing clients (**bundled in the EXE build**) |
| NVIDIA GPU (optional) | ≥ 4 GB VRAM (~3 GB for 0.6B) | only for the Qwen3-ASR engine; SenseVoice doesn't need it |
| Python ASR env (optional) | only for Qwen3-ASR | torch + transformers, see below |

You can pin the Node / Python executables with `node` / `python` in `config.json`; leave them empty to use whatever is on `PATH`.

### Three Steps

```bat
:: 1. Install dependencies
npm install

:: 2. On first launch, config.example.json is copied to config.json automatically.
::    Edit apps[].launch (client exe path), apps[].proc (process name) and the click position.

:: 3. Start
start.bat
:: or: npm start
```

After launching:

1. A floating window appears at the bottom-right of the screen. **No speech model is installed yet**, so the status line says so.
2. Click **「模型」 (Models)** at the top right:
   - Easiest start: click **「下载」** next to **Light SenseVoice-Small** (~229 MB), then **「使用」 (Use)**;
   - Better accuracy: set up the optional Python environment first (below), then download **Medium** or **Large** and click 「使用」.
3. Click a big button and talk: start your sentence with the chat if you want (e.g. “在网申那个对话里，帮我写周报”); or click 「选对话」 inside the button to pick a chat first.

> You never download models by hand or touch `models/` — file lists, exact byte sizes, and both mirror and official URLs are defined in `lib/models_catalog.js` (pinned to specific commits).

## 🎙️ Speech Models

### Three Tiers

| Tier | Model | Size | Engine | Needs | Notes |
|---|---|---|---|---|---|
| Light | SenseVoice-Small (int8) | ~229 MB | Node (`sherpa-onnx-node`) | works out of the box | quick download, runs on CPU; weaker on proper nouns — good for a fast start |
| Medium | Qwen3-ASR-0.6B | ~1.5 GB | Python (GPU) | Python env + NVIDIA GPU | higher accuracy, ~3 GB VRAM |
| Large | Qwen3-ASR-1.7B | ~4.1 GB | Python (GPU) | Python env + NVIDIA GPU | most accurate (proper nouns & mixed language all correct in tests), ~4 GB VRAM |

**Download manager**:

- Model files are **not in the repository**. Download them from the in-app 「模型」 panel, or place them manually under `models/<model dir>` (directory names match `lib/models_catalog.js`; the EXE build defaults to `%APPDATA%\mouth-is-all-you-need\data\models\`).
- Files are split automatically into 1 / 4 / 6 parallel chunks by size; failed chunks retry and resume. Data is written to hidden `.part*` files and **only renamed into place after assembly and byte-size verification**, so a half-downloaded model is never loaded.
- Cancelling keeps finished chunks for next time; the progress bar shows percentage, speed and ETA.
- The selected model lives in `config.json` under `asr.model` (`sensevoice` / `qwen3-asr-0.6b` / `qwen3-asr-1.7b`); switching restarts the recognizer.
- If the Qwen engine fails to load (no torch / no GPU / out of VRAM), the log says `fallback to SenseVoice`, the app falls back to the installed lightweight model, and the panel shows a yellow warning.
- Downloads try `hf-mirror.com` first and fall back to `huggingface.co`; set `HF_ENDPOINT` to use another mirror and `VH_MODELS_DIR` to move the models directory.

### Qwen3-ASR Engine (Optional Python Environment)

The Qwen engine is `lib/asr_server.py`. It talks to the main process over stdin/stdout JSON and loads a local Hugging Face model with `transformers`.

```bat
:: Create a virtual environment in the project root
python -m venv asr_env

:: Install the torch build matching your CUDA (example: CUDA 13.0; see https://pytorch.org/get-started/locally/)
asr_env\Scripts\pip install torch --index-url https://download.pytorch.org/whl/cu130

:: Install the remaining dependencies (transformers / numpy / soundfile / librosa / zhconv ...)
asr_env\Scripts\pip install -r requirements-asr.txt
```

Point `asr.python` in `config.json` at that interpreter (once; switching between 0.6B / 1.7B in the Models panel updates `asr.model` automatically):

```json
"asr": {
  "model": "qwen3-asr-1.7b",
  "python": "C:/path/to/mouth-is-all-you-need/asr_env/Scripts/python.exe",
  "device": "cuda",
  "dtype": "bfloat16",
  "language": "Chinese",
  "context": "Vocabulary: 语音台, WorkBuddy, DeepSeek, 豆包, Gemini, Clash, Electron, Python, Node.js"
}
```

- Without an NVIDIA GPU you can set `device` to `cpu` and `dtype` to `float32`, but it is much slower (not recommended).
- `context` is a hot-word / domain hint that noticeably improves proper-noun accuracy — edit freely. Leave `language` empty to auto-detect.
- Traditional Chinese output is converted to Simplified via `zhconv` when available.
- Model loading takes from tens of seconds to about a minute; speaking during that window waits for readiness (up to 75 s). The recognizer restarts automatically if it exits unexpectedly.
- In the EXE build: the bundled portable Python only has the standard library (enough for delivery / session reading) — **the torch env for Qwen is not bundled**. Point `asr.python` at your own torch-enabled Python if you want the GPU tiers. Beginners: just use the light SenseVoice tier.

## 🆕 New Chat & New Workspace

Lead with “新开” (new chat / start fresh) and it won't send into the old conversation — it lets the client create a new one first:

| What you say | What happens |
|---|---|
| `新开一个对话，我们来做一个新的问题` | creates a new chat and sends “我们来做一个新的问题” as its first message |
| `重新新建一个会话，我们来做一个新的问题` / `新开，帮我写周报` / `新对话：总结一下今天的新闻` | same (`新开 / 新建 / 重开 / 重新开 / 再开 / 另开` + `对话 / 会话 / 聊天 / 话题`; a comma or “新开，…” both work) |
| `新开一个对话` (nothing after it) | only creates the chat, focuses the input and keeps listening; the next sentence is sent straight into that new chat without creating another one |
| `新开一个工作空间，帮我分析这个项目` | opens the native folder picker → on WorkBuddy walks “新建任务 → 选择分组 → 选择本地文件夹 → paste path → confirm” → then sends the text (this creates a new group/workspace from the chosen folder) |
| `新开一个工作空间，名字叫周报，…` | same (only WorkBuddy has “分组 / 工作空间”; other clients show a note and fall back to a new chat) |
| `新开一个对话，…` inside the 「选对话」 panel | closes the panel, creates the new chat and sends the text |

- How “new chat” is implemented per client: WorkBuddy uses UI automation (sidebar 「新建任务」 + the new-task composer; workspaces go through 「选择分组」); DeepSeek / Doubao / Antigravity click the client's own “new session / new chat / New Conversation” button through their CDP debug port and then focus the new input with JS.
- New-chat deliveries ignore the pinned target from `state.json` and clear it (the next sentence goes to the currently open chat by default).
- No false positives: “新建一个文件 / 项目 / 文件夹 / 表格”, “开个玩笑”, “在网申那个对话里…” are still handled as before; “在XX那个对话里” keeps priority as a chat selection phrase.
- WorkBuddy's new-task coordinates were measured at a 1412×788 window. If a WorkBuddy update moves things, override them under that app in `config.json` with `"new_chat": {"new_task":[x,y],"group_chip":[x,y],"choose_folder":[x,y],"composer":[rx,ry]}` (first three are pixels from the window's top-left, `composer` is a 0–1 ratio).
- Antigravity needs `--remote-debugging-port=9337` to support new chat (already in the example `launch_args`; a manually opened instance is closed cleanly and relaunched once with `launch_args` when a new chat is requested). If it needs a proxy, put the proxy flags / env vars in `launch_args` / `launch_env` (see `config.example.json`). If the new chat fails to load models because the proxy is down, its Send button stays disabled until the proxy is back.
- While the folder picker is open the floating window is blocked; choosing a folder or cancelling resumes normally, and cancelling changes nothing.

## 🤖 Supported Clients

| Client | Where the chat list comes from (local, read-only) | How it switches |
|---|---|---|
| WorkBuddy | `sessions` table in `~/.workbuddy/workbuddy.db` (scheduled background tasks excluded, up to 80, prefers `custom_title`) | deep link `workbuddy://chat/<sessionId>`, waits ~1.8 s |
| 豆包 (Doubao) | sidebar DOM items via the client's CDP debug port (default 9335), scrolling to lazy-load, up to 80 | `lib/cdp_switch.js` dispatches real mouse clicks through CDP |
| DeepSeek (DSH) | parses `~/.dsh/sessions/**/session.v4.jsonl.zstd` (frame-by-frame zstd; skips sub-agents / archived / empty) | launched with `--remote-debugging-port=9334`; CDP click on the sidebar item |
| Gemini (Antigravity) | `conversation_summaries` table in `~/.gemini/antigravity/conversation_summaries.db` | click blank window area → `Ctrl+K` → clear → paste title keywords → `Enter` |

Notes:

- **Doubao blank screen / renderer crash**: on some versions Doubao's renderer crashes when launched with debug flags (`renderer start failure ... exit_code=5`); `--no-sandbox` works around it (already in the example `launch_args`). `--no-sandbox` disables Chromium's sandbox — your call. If you opened Doubao manually without debug flags, Mouth is all you need closes it cleanly and relaunches it with `launch_args` before delivering or picking a chat (~10–15 s).
- **DeepSeek** behaves the same way: if it was opened manually without the debug port, the first delivery to a specific chat relaunches it with `--remote-debugging-port=9334` (nothing is lost).
- **Gemini (Antigravity)**: use `launch_cmd` to point at your own launcher (e.g. a script that sets a proxy or keeps your login session). For voice new-chat support, also add `--remote-debugging-port=9337 --remote-allow-origins=*` (and any proxy flags / env) to `launch_args` / `launch_env` and set `cdp_port` to 9337.
- Doubao sends with `ENTER`; if a client sends with `Ctrl+Enter`, change `send_key` to `CTRL+ENTER`; set it to `NONE` to paste without sending.

## ⚙️ Configuration (`config.json`)

Created from `config.example.json` into the writable data directory on first launch: the project root for source runs, and **`%APPDATA%\mouth-is-all-you-need\data\config.json` for the EXE build** (the 「配置」 button opens it). Buttons / click positions / session lists apply immediately (re-read every time); top-level `hotkey`, `node`, `python`, and `asr` need a restart. Switching models in the Models panel updates `asr.model` for you.

Top-level fields:

| Field | Description |
|---|---|
| `hotkey` | global hotkey, default `Control+Alt+Space` |
| `node` | path to Node; empty = `node` on `PATH`; **empty in the EXE build uses the app's own Electron as Node** |
| `python` | path to Python; empty = `python` on `PATH`; **empty in the EXE build uses the bundled portable Python** |
| `asr.model` | active model id: `sensevoice` / `qwen3-asr-0.6b` / `qwen3-asr-1.7b` |
| `asr.python` | Python interpreter for the Qwen engine (a venv with torch / transformers); unused by SenseVoice |
| `asr.device` / `asr.dtype` | Qwen device & precision, default `cuda` / `bfloat16`; use `cpu` / `float32` without a GPU |
| `asr.language` | recognition language, default `Chinese`; empty = auto |
| `asr.context` | hot-word / domain hint for better proper-noun accuracy |
| `apps[]` | button list, see below |

Per-button fields:

| Field | Description |
|---|---|
| `id` / `name` | internal id / label shown on the button |
| `proc` | target process name (the exe name in Task Manager), used to find the window |
| `launch_cmd` | (optional) `.cmd` / script to run first when no window is found |
| `launch` | full path to the exe to launch when no window is found and no `launch_cmd` is set |
| `click` | input-box click position: `rx` horizontal ratio (0–1), `ry` vertical ratio from the top (0–1); or `fromBottom` (pixels from the bottom) instead of `ry`, which survives window-height changes better (e.g. `{"rx":0.5,"fromBottom":105}`) |
| `send_key` | send key: `ENTER` / `CTRL+ENTER` / `NONE` (paste only) |
| `settle_ms` | (optional) extra wait after cold-launching a client before clicking (default 3000) |
| `closable` | participates in Close all? default `true` |
| `sessions` | (optional) enables chat picking: `workbuddy` / `doubao` / `dsh` / `antigravity` |
| `launch_args` | (optional) extra command-line flags when launching the client (Doubao / DeepSeek / Antigravity debug ports live here; Antigravity defaults to 9337) |
| `launch_env` | (optional) extra / overridden environment variables when launching the client (e.g. Antigravity's `HTTP_PROXY` / `HTTPS_PROXY`) |
| `cdp_port` | (optional) debug port: Doubao 9335, DeepSeek 9334, Antigravity 9337 — must match `launch_args` |
| `new_chat` | (optional) coordinate overrides for new-chat UI automation (WorkBuddy: `new_task` / `group_chip` / `choose_folder` / `composer`, see “New Chat & New Workspace”) |
| `nav_wait_ms` | (optional) wait after switching chats (WorkBuddy deep link 1800, Doubao 1200, DeepSeek 900) |
| `switch_wait_ms` | (optional) wait after Antigravity `Ctrl+K → Enter` (2200) |
| `switch_timeout_ms` | (optional) timeout for the page / sidebar item to appear / be clicked (Doubao 25000, DeepSeek 20000) |

**Calibrating the click position**: if text lands outside the input box, `click` is off. Put the mouse inside the input box and note its horizontal / vertical ratio within the window, then set `rx` / `ry` (full-window chat UIs are usually `ry` 0.85–0.90; split-pane clients may have the input at the bottom-left, e.g. `rx 0.18 / ry 0.81`). Avoid the toolbar at the bottom of the input (DeepSeek's `+ / 权限 / 模型` sits at `ry≈0.93` and opens a menu). Use the fake client in `dev/fake-target.js` to tune it:

```bat
set ELECTRON_RUN_AS_NODE=& node_modules\electron\dist\electron.exe dev\fake-target.js
```

## 🛠 FAQ & Troubleshooting

**Do I need Node.js or Python?**
The portable EXE from [Releases](https://github.com/Broly-ZHC/mouth-is-all-you-need/releases/latest) needs **neither** (Electron and a portable Python are bundled). Running from source needs Node 20+ and Python 3.10+.

**Does it need the internet? Does it cost anything?**
Free and open source (MIT). Recognition and matching run locally; only the first model download goes online (hf-mirror first, huggingface.co as fallback).

**Windows says “Windows protected your PC” on first run?**
The personal build isn't code-signed: click **More info → Run anyway**. You can also build it yourself with `npm run dist`.

**The footer says no speech model is installed?**
Click 「模型」 (top-right) and download at least one model (the 229 MB light one is fastest), then click 「使用」.

**Qwen falls back to SenseVoice / a yellow hint?**
The Python engine didn't start. Check the `ASR stderr:` lines in the log (EXE build: `%APPDATA%\mouth-is-all-you-need\data\logs\app.log`) — common causes: `asr.python` empty or wrong, torch / transformers missing, no NVIDIA GPU or driver, not enough VRAM. `IMPORT_FAILED` / `CUDA_UNAVAILABLE` / `INIT_FAILED` map to import failure, CUDA unavailable and model load failure.

**Recognition is slow / `ASR ready` never appears?**
Qwen takes from ~15 s up to a minute on first load; saying something meanwhile waits up to 75 s. The light SenseVoice loads in a few seconds.

**Model download is slow or fails?**
Tries `hf-mirror.com` first, then `huggingface.co`; retries resume; cancelling keeps chunks. Hidden `.part*` files and `.tmp` assembly files under `models/` can be deleted safely (gives up resuming).

**Can't find the client window / launch fails?**
Check `proc`, `launch` / `launch_cmd` in `config.json` (if the client is already open, paths aren't needed).

**Send fails with `switch_failed` / `cdp_unavailable`?**
The client lacks the debug port or its page isn't ready; relaunch it once with its own flags as described above, or wait until it finishes loading.

**I said a chat name but it didn't switch?**
Use a selection-style opening (`在XX那个对话里…` / `帮我选XX` / `切换到XX` / `找到XX那个对话` / `跟XX说…`), or shorten the name (any piece of the title is enough). With several matches it lists numbers — just say “第二个”.

**First launch of DeepSeek via a button takes ~10 s?**
The client itself is slow to start — normal.

**What is `ELECTRON_RUN_AS_NODE`?**
It is stripped when launching third-party Electron clients so they aren't mistaken for Node scripts and exit immediately.

## 📦 Build the EXE Yourself

`electron-builder.yml` is ready; one command produces the Windows portable single-file EXE:

```bat
:: 1. (once) prepare the bundled portable Python: unzip the Windows embeddable package into build\python\
::    download: https://www.python.org/ftp/python/3.12.7/python-3.12.7-embed-amd64.zip
::    afterwards build\python\python.exe should exist (~22 MB)
:: 2. install dependencies (includes electron-builder)
npm install
:: 3. build (output in dist\)
npm run dist
::    → dist\Mouth-is-all-you-need-1.3.0-portable.exe (~110–130 MB, single file, no install)
```

What packaging does (details in `electron-builder.yml` and the `PACKAGED` branch at the top of `main.js`):

- **asar + unpacking**: the `.py` files under `lib\**` and the `sherpa-onnx` native modules are unpacked into `app.asar.unpacked` (an external Python can't read files inside asar);
- **Portable Python**: `build\python\` goes to `resources\python\` via `extraResources`; when `config.python` is empty it's used automatically;
- **Node scripts without system Node**: the packaged app runs `asr-server.js` / `dsh_sessions.js` / `db_sessions.js` / `cdp_switch.js` with its own Electron in `ELECTRON_RUN_AS_NODE=1` mode;
- **Data directory**: in the EXE build `config.json`, `state.json`, `aliases.json`, `logs\` and `models\` live under `%APPDATA%\mouth-is-all-you-need\data\` (not in the install folder, so reinstalling / upgrading keeps config and models);
- **Icon**: `build\icon.ico` (generated pink-violet gradient microphone icon, 256/128/64/48/32/16).

> The portable build extracts itself to a temp folder on each launch (first launch ~2–4 s). For an installer, add `nsis` to `win.target` in `electron-builder.yml` and run `npm run distall`.

## 🔐 Privacy & Security

- Recognition and chat-name matching run entirely on your machine; **recordings are never stored or uploaded**. The only network access is downloading models from the mirror / Hugging Face.
- It pastes text into a local AI client and sends it — what happens to it afterwards is governed by that client's own policies.
- `config.json` (personal paths), `aliases.json` (chat aliases), `state.json` (last selected chat titles), `logs/`, `models/`, and `asr_env/` are all ignored by `.gitignore`. **Never commit them to a public repo.**
- Doubao's `--no-sandbox` flag disables Chromium's sandbox; evaluate whether that trade-off is acceptable for you.
- The screenshots in `docs/screenshot-*.png` use demo data and contain no personal conversations.

## 📁 Project Structure

```
mouth-is-all-you-need/
├─ start.bat                 double-click launcher for source mode (reminds you to npm install if needed)
├─ electron-builder.yml      EXE packaging config (asar unpack / portable Python / icon / portable target)
├─ build/
│  ├─ icon.ico / icon.png    app icon (multiple sizes)
│  └─ python/                portable Python (unzipped locally, not in the repo; packed into resources/python)
├─ config.example.json       config template (auto-copied to config.json on first launch)
├─ aliases.example.json      alias table example (copy to aliases.json)
├─ requirements-asr.txt      Python dependencies for the Qwen3-ASR engine
├─ main.js                   main process: window, hotkey, recognizer process, model download/switch, delivery, sessions
├─ preload.js                renderer bridge (IPC)
├─ renderer/                 UI: index.html / style.css / app.js (buttons, status bar, chat picker, models panel)
├─ lib/
│  ├─ session_match.js       voice chat selection / new chat / new workspace parser (alias > title > pinyin)
│  ├─ models_catalog.js      three model tiers: files, byte sizes, mirror/official URLs (pinned commits)
│  ├─ model_download.js      in-app downloader (parallel chunks, resume, cancel, fallback source)
│  ├─ asr-server.js          lightweight engine: sherpa-onnx + SenseVoice (Node subprocess)
│  ├─ asr_server.py          Qwen3-ASR engine (Python subprocess, GPU/CPU)
│  ├─ deliver.py             activate window / switch chat / new chat → click input → Ctrl+V → Enter
│  ├─ cdp_switch.js          DeepSeek / Doubao / Antigravity: click chats and new-chat buttons through CDP
│  ├─ wb_sessions.py         WorkBuddy session reader
│  ├─ dsh_sessions.js        DeepSeek session reader (zstd)
│  ├─ agy_sessions.py        Antigravity (Gemini) session reader
│  ├─ db_sessions.js         Doubao sidebar session reader (CDP, relaunch with flags if needed)
│  └─ close_apps.py          Close all: graceful exit first, then process tree
├─ dev/                      dev helpers (fake-target.js fake client window)
├─ docs/                     screenshots, banner and diagrams (quickstart / voice-router / ui-guide / flow)
├─ models/                   model directory for source mode (not committed; downloaded in-app)
├─ dist/                     build output (not committed)
└─ logs/app.log              runtime log (EXE build: %APPDATA%\mouth-is-all-you-need\data\logs\)
```

## 🧑‍💻 Development

```bat
npm run check     :: syntax check
npm run dist      :: build the portable EXE into dist\
node lib\session_match.js "text" "[{\"id\":\"a\",\"title\":\"Title\"}]" "{\"a\":\"Alias\"}"   :: matcher self-test
```

- The voice chat matcher is pure functions with no IO, easy to extend with new cases.
- The model downloader runs without Electron: point `VH_MODELS_DIR` at a temp directory and pass any `{id, dir, files:[{name,size,urls}]}` model object.
- For UI debugging, start with `--remote-debugging-port=9336 --remote-allow-origins=*` and drive `renderer/app.js` functions (`handleSelectText`, `modelsPanel`, ...) over CDP.

## ⚠️ Known Limitations

- Windows only.
- Session reading / switching / click positions depend on each client's UI structure; major client updates may require re-calibrating `click` or fixing selectors.
- Voice chat matching is local string / pinyin matching, not semantic (e.g. “that chat about my thesis” won't map automatically — use an alias or words from the title).
- Depends on each client being logged in and running; it does not handle logins.
- The portable EXE is not code-signed (SmartScreen prompts once); the Qwen3-ASR GPU tiers still need your own Python env and are not bundled.

## 📄 License

[MIT](LICENSE)
