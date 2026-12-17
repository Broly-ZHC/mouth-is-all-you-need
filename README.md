<div align="center">
  <img src="docs/banner.svg" alt="Mouth is all you need" width="100%">

  <p>
    <a href="README.md"><b>简体中文</b></a> &nbsp;·&nbsp; <a href="README_EN.md">English</a>
  </p>

  <p>
    <img alt="Name" src="https://img.shields.io/badge/Mouth%20is%20all%20you%20need-hands--free-ec4899">
    <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078D6?logo=windows&logoColor=white">
    <img alt="Electron" src="https://img.shields.io/badge/Electron-33-47848F?logo=electron&logoColor=white">
    <img alt="Node.js" src="https://img.shields.io/badge/Node.js-20%2B-339933?logo=nodejs&logoColor=white">
    <img alt="Models" src="https://img.shields.io/badge/models-SenseVoice%20%7C%20Qwen3--ASR-8b5cf6">
    <img alt="License" src="https://img.shields.io/badge/license-MIT-green">
  </p>

  <h3>解放双手，只用嘴巴调度你的 AI。</h3>

  <p>
    2017 年，一篇叫《Attention Is All You Need》的论文开启了今天的大模型时代。<br>
    快十年过去，AI 已经会写代码、改论文、做分析；<br>
    可我们让它干活，还是得切窗口、翻对话、敲键盘。<br>
    最聪明的是 AI，最忙的却是你的手。<br><br>
    <b>Mouth is all you need</b> 想补上最后一公里：把调度 AI 这件事，全部交给你的嘴。
  </p>

  <p>
    <img src="docs/screenshot-home.png" alt="Mouth is all you need 主界面" width="470">
  </p>
</div>

---

## 💡 为什么叫这个名字

> *Attention is all you need.* —— 2017 年，那篇论文教会了机器如何“注意”。
>
> *Mouth is all you need.* —— 我们想说的是：当 AI 已经足够聪明，你和它之间只该隔一张嘴。

你的桌面上可能同时开着四个 AI：WorkBuddy、豆包、DeepSeek、Gemini。它们各自很强，但彼此不认识，也不会主动走到你面前。每次你想找其中某一个，都要先找到它的窗口，翻到那个对话，点一下输入框，再开始打字。五个动作，五次打断——等找到地方，刚才想说什么可能已经忘了。

**Mouth is all you need** 是常驻在屏幕角落的一个悬浮小窗，四个大按钮对应四个 AI。点一下按钮，说出你想说的话：它在本机把语音转成文字，自动切到你要的 AI 和对话，把话送进去，按下发送。手可以继续留在键盘上写你的东西，也可以端着咖啡——**你只需要动嘴**。

| | 以前 | 现在 |
|---|---|---|
| 找对 AI | 抬头看任务栏，Alt+Tab 切窗口 | 点一下大按钮 |
| 找对对话 | 翻侧栏、搜索、回忆标题 | 说一句「网申」「流星雨」 |
| 输入 | 点输入框 → 敲键盘 → 按发送 | 说完就已经发出去了 |
| 代价 | 五次打断，思路断线 | 一次开口 |

**三个瞬间**

- **写到一半，想起要问另一个 AI。** 手还停在编辑器里，点一下「豆包」，说「这个正则帮我改写一下」——文字已经出现在对应对话里，视线没有离开过屏幕。
- **手上正忙。** 端着咖啡，或者刚洗完手。没关系，你要做的只是开口说一句。
- **嘴本来就比手快。** 说一句 5 秒的话大约二十个字，敲出来要十几秒。更值钱的不是省下的那几秒，而是**不用再被打断**。

## ✨ 它能做什么

- **嘴巴调度，双手自由** — 找 AI、切对话、点输入框、打字、按发送，全部交给它；你只负责开口。
- **四个大按钮，点谁发谁** — `WorkBuddy`、`豆包`、`DeepSeek`、`Gemini`（Antigravity）。点一下立刻开始听，停顿约 1.5 秒自动结束（再点一下也能手动结束）。
- **本地离线语音识别** — 默认轻量 SenseVoice（约 229 MB，CPU 即可）；可切换 Qwen3-ASR 0.6B / 1.7B 走 GPU 识别，专有名词、中英混说更准。录音不保存、不上传。
- **模型按需下载，不随仓库分发** — 右上角「模型」面板里选 **轻量 / 中等 / 大**，点「下载」即可（镜像加速、分片并行、断点续传、可取消）；下载完点「使用」自动切换并重启识别服务。
- **语音选对话（不用先点小按钮）** — 点大按钮直接开口，**第一句先说在哪个对话**：如“在网申那个对话里，帮我写周报”“帮我选算法二那个对话”“切换到代码仓库，看下报错”——自动切到该对话，只把剩下的正文发出去；只说了选对话就切好目标接着听正文。名称有歧义时编号列出并自动复听，说“第二个”就行。想手动挑 / 搜索时再点「选对话」。
- **语音新开对话 / 新开工作空间** — 句首说“新开一个对话，我们来做个新问题”“新开，帮我写周报”：直接让客户端点它自己的“新建对话”，再把剩下的内容发出去；只说了“新开一个对话”就停在输入框，下一句直接发进新对话。在 WorkBuddy 里说“新开一个工作空间，…”会先弹出文件夹选择框，选完自动在新建任务页走「选择分组 → 选择本地文件夹 → 确认」，再发送正文。
- **对话别名** — 每个对话可配一个好念的短别名（`aliases.json`）；说别名、说标题或标题片段都能匹配，改完不用重启。
- **一键全部关闭** — 顶部状态条显示哪些客户端正在运行，点「全部关闭」一次性关掉（先正常退出，超时再结束进程树）。
- **悬浮小窗** — 无边框置顶，全局热键 `Ctrl+Alt+Space` 隐藏 / 唤出；按钮、点击位置、会话列表每次现读，改配置不用重启。
- **零云端依赖** — 识别、对话匹配全部在本机完成；只有下载模型时才会访问模型镜像或官方站点。

## 📸 界面预览

<p align="center">
  <img src="docs/screenshot-listening.png" width="46%" alt="正在听">
  &nbsp;
  <img src="docs/screenshot-picker.png" width="46%" alt="语音选对话">
</p>
<p align="center">
  <sub>左：点按钮后「正在听…」 &nbsp;|&nbsp; 右：打开「选对话」自动聆听，直接说名字，蓝色小标签是别名</sub>
</p>

<p align="center">
  <img src="docs/screenshot-candidates.png" width="42%" alt="多候选">
  &nbsp;
  <img src="docs/screenshot-models.png" width="42%" alt="模型面板">
</p>
<p align="center">
  <sub>左：名字有歧义时编号列出并自动复听 &nbsp;|&nbsp; 右：三档模型按需下载 / 切换</sub>
</p>

<p align="center">
  <img src="docs/screenshot-models-downloading.png" width="46%" alt="模型下载中">
</p>
<p align="center">
  <sub>下载中实时显示进度、速度与剩余时间，可随时取消，已下好的分片会保留</sub>
</p>

## 🧭 工作流程

<p align="center">
  <img src="docs/flow.svg" alt="工作流程" width="100%">
</p>

1. **说话**：点大按钮直接说（例如“在网申那个对话里，帮我写周报”）；第一句可以带上对话名 / 别名，会自动切到那个对话并把剩下的内容发出去。只说“帮我选网申那个对话”就切好目标接着听正文；说“新开一个对话，…”会新建对话再发送；不带选对话 / 新开指令就发给已选对话或当前打开的对话。
2. **识别**：本地识别子进程把录音转成文字（SenseVoice 走 Node，Qwen3-ASR 走 Python）。
3. **匹配**：句首带选对话指令时，匹配器在本地按别名、标题、拼音找到目标对话；多候选时编号列出并复听。普通消息跳过这步。
4. **投递**：把目标客户端唤到前台 → 点输入框 → 粘贴文字 → 按发送键（默认 `Enter`）。客户端没开就按配置自动启动。
5. **完成**：按钮短暂变绿显示「已发送」，日志记到 `logs/app.log`。

## 🚀 快速开始

### 环境要求

| 组件 | 要求 | 用途 |
|---|---|---|
| 操作系统 | Windows 10 / 11 | 窗口激活、剪贴板、进程管理 |
| Node.js | 20+（实测 22） | Electron 主程序、模型下载器、SenseVoice 引擎 |
| Python | 3.10+（实测 3.14），命令行可用 `python` | 投递助手、WorkBuddy / Antigravity 会话读取、关闭客户端 |
| NVIDIA 显卡（可选） | 显存 ≥ 4 GB（0.6B 约 3 GB） | 仅 Qwen3-ASR 引擎需要；SenseVoice 不需要 |
| Python ASR 环境（可选） | 只在用 Qwen3-ASR 时需要 | torch + transformers，见下文 |

Node / Python 路径可以在 `config.json` 里用 `node` / `python` 指定；留空则用 `PATH` 里的 `node` / `python`。

### 三步启动

```bat
:: 1. 安装依赖
npm install

:: 2. 首次启动会自动把 config.example.json 复制成 config.json
::    按本机情况修改 apps[].launch（客户端 exe 路径）、apps[].proc（进程名）和 click 点击位置

:: 3. 启动
start.bat
:: 或者： npm start
```

启动后：

1. 屏幕右下角出现悬浮小窗。**首次启动还没有语音模型**，底部会提示「还没安装语音模型」。
2. 点右上角 **「模型」**：
   - 想开箱即用：点 **轻量 SenseVoice-Small** 旁边的「下载」（约 229 MB），下载完点「使用」；
   - 想要更准：先装好 Python 识别环境（见下文），再下载 **中等** 或 **大** 模型并点「使用」。
3. 点大按钮说话：第一句可以直接带上对话（如「在网申那个对话里，帮我写周报」）；也可以点按钮里的「选对话」先挑对话。

> 不用手动下载模型，也不用改 `models/` 目录——三档模型的下载地址、文件清单和字节数都在 `lib/models_catalog.js` 里（固定到具体提交，内置 hf-mirror 镜像 + huggingface 官方双源）。

## 🎙️ 语音识别模型

### 三档可选

| 档位 | 模型 | 大小 | 引擎 | 需要 | 特点 |
|---|---|---|---|---|---|
| 轻量 | SenseVoice-Small（int8） | 约 229 MB | Node（`sherpa-onnx-node`） | 只要 `npm install` | 下载快、CPU 即可；专有名词准确率一般，适合快速起步 |
| 中等 | Qwen3-ASR-0.6B | 约 1.5 GB | Python（GPU） | Python 环境 + NVIDIA 显卡 | 准确率更高，显存约 3 GB |
| 大 | Qwen3-ASR-1.7B | 约 4.1 GB | Python（GPU） | Python 环境 + NVIDIA 显卡 | 识别最准（实测专有名词、中英混说全对），显存约 4 GB |

**下载管理**：

- 模型文件**不放在仓库里**，在应用内「模型」面板按需下载，或手动放进 `models/<模型目录>`（目录名与 `lib/models_catalog.js` 一致）。
- 文件按大小自动分 1 / 4 / 6 片并行下载，单分片失败自动重试续传；先下载为隐藏的 `.part*` 分片，**拼装并校验字节数后才原子改名**，不会让半成品被识别引擎加载。
- 取消后已下好的分片保留，下次继续；进度条实时显示百分比、速度与预计剩余时间。
- 当前选择的模型写在 `config.json` 的 `asr.model`（`sensevoice` / `qwen3-asr-0.6b` / `qwen3-asr-1.7b`）；切换模型会重启识别子进程。
- Qwen 引擎加载失败（没装 torch / 没显卡 / 显存不够）时日志会写 `fallback to SenseVoice`，自动回退轻量模型，界面给出黄色提示。
- 下载默认先走 `hf-mirror.com` 镜像，失败自动换 `huggingface.co` 官方源；环境变量 `HF_ENDPOINT` 可换镜像，`VH_MODELS_DIR` 可换模型目录。

### Qwen3-ASR 引擎（Python 环境，可选）

Qwen 引擎是 `lib/asr_server.py`，通过 stdin/stdout JSON 与主进程通信，用 `transformers` 加载本地 Hugging Face 格式模型。

```bat
:: 在项目根目录创建虚拟环境
python -m venv asr_env

:: 安装与本机 CUDA 匹配的 torch（示例为 CUDA 13.0，其他版本见 https://pytorch.org/get-started/locally/）
asr_env\Scripts\pip install torch --index-url https://download.pytorch.org/whl/cu130

:: 安装其余依赖（transformers / numpy / soundfile / librosa / zhconv 等）
asr_env\Scripts\pip install -r requirements-asr.txt
```

在 `config.json` 里把 `asr.python` 指向这个虚拟环境（只需填一次；之后在「模型」面板切换 0.6B / 1.7B 会自动改 `asr.model`）：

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

- 没有 NVIDIA 显卡时可把 `device` 改成 `cpu`、`dtype` 改成 `float32`，能跑但慢很多（不推荐）。
- `context` 是热词 / 领域上下文提示，能明显提高专有名词识别率，可自行增删；`language` 留空自动检测语种。
- 繁体结果自动转简体（`zhconv`，没装则跳过）。
- 模型加载需要十几秒到一分钟，期间点按钮说话会等它就绪（最多 75 秒）；识别服务异常退出会自动重启。

## 🗣️ 语音选对话

### 最顺手：点大按钮，开口第一句带上对话名

不用先点小按钮，也不用手动切对话。点大按钮（如 WorkBuddy）后直接说：

| 你说的话 | 效果 |
|---|---|
| `在网申那个对话里，帮我写周报` | 切到「网申」，只把「帮我写周报」发出去 |
| `帮我选算法二那个对话` / `切换到算法二，看下这个报错` | 切到目标对话；如果只说了选对话，会接着听你要发的内容 |
| `找到神圣套那个对话，帮我问一下射手后期用什么弓` / `搜索神圣套的对话` | 「找到 / 搜索 / 翻到 XX 那个对话」也会切过去；后面的「帮我问一下」会剥掉，只发正文 |
| `跟网申说：你好` / `网申那个对话，帮我改一下简历` | 切到目标并发送后面的内容 |
| `在算法那个对话里，帮我分析一下` | 名称有歧义：只列出编号候选并自动复听，说“第二个”或点选后，自动把「帮我分析一下」发出去 |

- 只有「在XX那个对话里 / 帮我选XX / 切换到XX / 找到XX那个对话 / 跟XX说」这类**明确的选对话句式**才会触发；普通句子（如「在网申系统里加个功能」「帮我写一段自我介绍」）原样按消息发送，不会误切。
- 匹配仍按别名、标题、拼音容错；选中的对话写进 `state.json`，按钮上显示 `对话：<别名或标题>`。

### 也可以点「选对话」面板（点选 / 搜索 / 语音）

点大按钮里的 **「选对话」** 小按钮（或右键大按钮）→ 面板打开并**自动开始听**：

| 你说的话 | 效果 |
|---|---|
| `网申` / `在网申那个对话里` / `切到毕业论文` | 按别名、标题、拼音匹配，命中直接切换，并马上开始听你要发的正文 |
| `第二个` / `选第 2 个` | 多候选时按编号选 |
| `取消` / `算了` / `不用了` / `返回` | 关闭面板 |
| `当前打开的对话` / `不切换` | 取消固定目标，发给客户端当前停留的对话 |
| `最近` / `刚才那个` / `上一个` | 选最近使用的那个对话 |

- 名称有歧义时只列出编号的候选行，并自动再听一轮；直接点选、搜索、`↑↓` / `Enter` / `Esc` 也都可以。
- 面板顶部「停止 / 重新说」按钮可随时中断或重听；搜索框支持标题 / 别名 / 项目名过滤。
- 选完后写进 `state.json`，按钮上显示 `对话：<别名或标题>`。

### 别名表（`aliases.json`）

普通的 JSON，按客户端分组，**修改后不用重启**（每次匹配现读）：

```json
{
  "workbuddy": { "<sessionId>": "周报" },
  "doubao": { "<conversationId>": "旅行" },
  "deepseek": { "<sessionId>": "读书" },
  "gemini": { "<conversationId>": "数学题" }
}
```

从 `aliases.example.json` 复制成 `aliases.json` 再按自己的对话修改；不建也能用，只是没有别名加权。

### 匹配规则（`lib/session_match.js`，纯函数、不联网）

- 先去掉口语壳（“请 / 帮我 / 切换到 / 在…那个对话里 / 发给 / 选择 / 找 / 去 / 在 … 吧 / 呀”等），同时保留原文兜底；
- **别名优先**：命中别名额外加权（同一客户端内别名不重名，界面用蓝色小标签显示）；
- 标题 / 别名的包含关系、字符相似度（编辑距离 + Dice）、以及**拼音容错**（`pinyin-pro`，如“流心雨”→“流星雨”、“往深信息”→“网申信息”）；
- 最高分足够高且领先明显 → 直选；否则取前几名作为候选；最高分过低 → 提示没找到；
- 序号、取消 / 当前 / 最近等命令也在这里解析。

命令行自测：

```bat
node lib\session_match.js "在网申那个对话里" "[{\"id\":\"a\",\"title\":\"网申信息\"},{\"id\":\"b\",\"title\":\"流星雨\"}]" "{\"a\":\"网申\"}"
```

## 🆕 新开对话与新开工作空间

句首明确说“新开”，就不会往旧对话里发，而是先让客户端自己新建：

| 你说的话 | 效果 |
|---|---|
| `新开一个对话，我们来做一个新的问题` | 新建对话，并把「我们来做一个新的问题」作为第一条消息发出去 |
| `重新新建一个会话，我们来做一个新的问题` / `新开，帮我写周报` / `新对话：总结一下今天的新闻` | 同上（`新开 / 新建 / 重开 / 重新开 / 再开 / 另开` + `对话 / 会话 / 聊天 / 话题`，带逗号或“新开，…”都能识别） |
| `新开一个对话`（后面没内容） | 只新建并停在输入框，接着自动听下一句；下一句直接发进这个新对话，不会重复新建 |
| `新开一个工作空间，帮我分析这个项目` | 先弹系统文件夹选择框 → 选完在 WorkBuddy 里「新建任务 → 选择分组 → 选择本地文件夹 → 粘贴路径 → 确认」→ 再发送正文（即用所选文件夹新建一个分组/工作空间） |
| `新开一个工作空间，名字叫周报，…` | 同上（目前只有 WorkBuddy 有“分组/工作空间”，其他客户端会提示并改成新开对话） |
| 在「选对话」面板里说 `新开一个对话，…` | 直接关掉面板并新建对话，把内容发出去 |

- 各客户端“新建”的方式：WorkBuddy 走界面自动化（侧栏「新建任务」+ 新任务页输入框，工作空间走「选择分组」）；DeepSeek / 豆包 / Antigravity 通过各自 CDP 调试端口点击客户端自己的「新建会话 / 新对话 / New Conversation」按钮，再用 JS 聚焦新输入框。
- 新开对话时不再按 `state.json` 里旧的固定目标发送，并会把固定目标清空（下一句默认发给当前对话）。
- 不会误伤普通句子：「新建一个文件 / 项目 / 文件夹 / 表格」「开个玩笑」「新开一个话题」「在网申那个对话里…」等仍按原样处理；“在XX那个对话里”的旧句式依然优先按选对话处理。
- WorkBuddy 新任务页的点击位置是按 1412×788 窗口测的；如果 WorkBuddy 改版后点不中，可在 `config.json` 该 app 里用 `"new_chat": {"new_task":[x,y],"group_chip":[x,y],"choose_folder":[x,y],"composer":[rx,ry]}` 覆盖（前三个是相对窗口左上角的像素，`composer` 是 0~1 比例）。
- Antigravity 要支持新开对话，需要带 `--remote-debugging-port=9337` 启动（示例配置的 `launch_args` 已包含；手动打开的实例会在需要新开时被正常关闭并按 `launch_args` 重开一次）。如果它依赖代理，把代理参数 / 环境变量也写进 `launch_args` / `launch_env`（参考 `config.example.json`）。新开的对话如果模型因为代理没起来而加载失败，发送按钮会是禁用状态，需要先恢复代理。
- 弹文件夹选择框时语音台窗口会暂时失去响应，选好文件夹或点取消后继续；取消时不会做任何改动。

## 🤖 支持的客户端

| 客户端 | 对话列表来源（只读本地） | 切换方式 |
|---|---|---|
| WorkBuddy | `~/.workbuddy/workbuddy.db` 的 `sessions` 表（排除后台定时任务，最多 80 条，标题优先 `custom_title`） | 深链 `workbuddy://chat/<会话id>`，等约 1.8 秒 |
| 豆包 | 客户端调试端口（CDP，默认 9335）读侧栏 DOM 的会话项，向下滚动懒加载，最多 80 条 | `lib/cdp_switch.js` 通过 CDP `Input.dispatchMouseEvent` 真实点击侧栏项 |
| DeepSeek（DSH） | 解析 `~/.dsh/sessions/**/session.v4.jsonl.zstd`（逐帧 zstd 解压，跳过子代理 / 归档 / 空会话） | 带 `--remote-debugging-port=9334` 启动，CDP 点击侧栏会话项 |
| Gemini（Antigravity） | `~/.gemini/antigravity/conversation_summaries.db` 的 `conversation_summaries` 表 | 点击窗口上部空白 → `Ctrl+K` → 清空旧词 → 粘贴标题关键词 → `Enter` |

注意事项：

- **豆包白屏 / 渲染进程崩溃**：部分版本的豆包带调试参数启动时渲染进程会崩（`renderer start failure ... exit_code=5`），加 `--no-sandbox` 可以绕开（示例配置的 `launch_args` 已包含）。`--no-sandbox` 会关闭 Chromium 沙箱隔离，请自行评估。如果你手动打开的豆包没带调试参数，它会在投递 / 选对话时先正常关掉豆包，再按 `launch_args` 重开（约 10~15 秒）。
- **DeepSeek** 同理：手动打开没带调试端口时，第一次对指定对话发送会自动重开一次并带上 `--remote-debugging-port=9334`（会话记录不会丢）。
- **Gemini（Antigravity）** 的路径可以通过 `launch_cmd` 指向你自己的启动脚本（例如带代理、保持登录态的命令脚本）。语音新开对话还需要带 `--remote-debugging-port=9337 --remote-allow-origins=*`（和代理参数 / 环境变量），写进 `launch_args` / `launch_env` 并把 `cdp_port` 设为 9337。
- 豆包发送键为 `ENTER`；若某个客户端用 `Ctrl+Enter` 发送，把 `send_key` 改成 `CTRL+ENTER`；只想粘贴不发送设为 `NONE`。

## ⚙️ 配置说明（`config.json`）

首次启动会自动从 `config.example.json` 复制。修改后：按钮 / 点击位置 / 会话列表立即生效（每次现读），顶层 `hotkey`、`node`、`python`、`asr` 需要重启应用；在「模型」面板里切换模型会自动更新 `asr.model`。

顶层字段：

| 字段 | 说明 |
|---|---|
| `hotkey` | 全局热键，默认 `Control+Alt+Space` |
| `node` | Node 路径；留空用 `PATH` 里的 `node` |
| `python` | Python 路径；留空用 `PATH` 里的 `python`（投递助手、会话读取、关闭客户端脚本用） |
| `asr.model` | 当前语音模型：`sensevoice` / `qwen3-asr-0.6b` / `qwen3-asr-1.7b`（点「使用」自动改这里） |
| `asr.python` | Qwen 引擎的 Python 解释器（装好 torch / transformers 的虚拟环境）；SenseVoice 用不到 |
| `asr.device` / `asr.dtype` | Qwen 引擎设备与精度，默认 `cuda` / `bfloat16`；无显卡可改 `cpu` / `float32` |
| `asr.language` | 识别语言，默认 `Chinese`；留空自动检测 |
| `asr.context` | 热词 / 领域上下文提示，提高专有名词准确率 |
| `apps[]` | 按钮列表，见下表 |

每个按钮的字段：

| 字段 | 说明 |
|---|---|
| `id` / `name` | 内部 id / 按钮上显示的名字 |
| `proc` | 目标进程名（任务管理器里的 exe 名），用来找窗口 |
| `launch_cmd` | （可选）没找到窗口时优先运行的 `.cmd` / 脚本 |
| `launch` | 没找到窗口且没有 `launch_cmd` 时启动的 exe 完整路径 |
| `click` | 输入框点击位置：`rx` 横向比例（0~1），`ry` 纵向比例（0~1，从顶部算）；或用 `fromBottom`（距底边像素数）代替 `ry`，窗口高度变化时更稳（如 `{"rx":0.5,"fromBottom":105}`） |
| `send_key` | 发送键：`ENTER` / `CTRL+ENTER` / `NONE`（只粘贴不发送） |
| `settle_ms` | （可选）冷启动客户端后、点击输入框前额外等待的毫秒数（默认 3000） |
| `closable` | 是否参与「全部关闭」，默认 `true` |
| `sessions` | （可选）支持选对话时填：`workbuddy` / `doubao` / `dsh` / `antigravity`；不写则没有「选对话」小按钮 |
| `launch_args` | （可选）启动客户端时附加的命令行参数（豆包 / DeepSeek / Antigravity 的调试端口都在这里；Antigravity 默认 9337） |
| `launch_env` | （可选）启动客户端时附加 / 覆盖的环境变量（例如 Antigravity 的 `HTTP_PROXY` / `HTTPS_PROXY`） |
| `cdp_port` | （可选）调试端口：豆包默认 9335，DeepSeek 默认 9334，Antigravity 默认 9337，要与 `launch_args` 一致 |
| `new_chat` | （可选）新开对话界面自动化的坐标覆盖（WorkBuddy：`new_task` / `group_chip` / `choose_folder` / `composer`，见“新开对话与新开工作空间”） |
| `nav_wait_ms` | （可选）切换对话后等待界面完成的毫秒数（WorkBuddy 深链 1800、豆包 1200、DeepSeek 900） |
| `switch_wait_ms` | （可选）Antigravity `Ctrl+K → Enter` 后等待会话加载的毫秒数（2200） |
| `switch_timeout_ms` | （可选）等待页面 / 侧栏点中会话的超时（豆包 25000、DeepSeek 20000） |

**校准点击位置**：如果文字没进输入框，多半是 `click` 没对准。把鼠标放到输入框里，记下它在窗口里的横向 / 纵向比例来改 `rx` / `ry`（整窗聊天类 `ry` 通常 0.85~0.90；左右分栏的输入框可能在左下，如 `rx 0.18 / ry 0.81`）。注意别点到输入框底部的工具栏（DeepSeek 的 `+ / 权限 / 模型` 在 `ry≈0.93`，点那里会弹出权限菜单）。可用 `dev/fake-target.js` 启动一个写着「目标窗口」的假客户端来调点击位置：

```bat
set ELECTRON_RUN_AS_NODE=& node_modules\electron\dist\electron.exe dev\fake-target.js
```

## 🛠 排错

- **底部提示「还没安装语音模型」**：点右上角「模型」下载至少一个模型（轻量 229 MB 最快），下载完点「使用」。
- **Qwen 切过去后又回到 SenseVoice / 面板黄色提示回退**：Python 引擎没起来。看 `logs/app.log` 里 `ASR stderr:` 后面的报错——常见原因：`asr.python` 没填或路径不对、没装 torch / transformers、没有 NVIDIA 显卡或驱动、显存不足。`IMPORT_FAILED` / `CUDA_UNAVAILABLE` / `INIT_FAILED` 分别对应导入失败、CUDA 不可用、模型加载失败。
- **识别很慢 / 一直没出现 `ASR ready`**：Qwen 首次加载需要十几秒到一分钟；期间点按钮说话最多等 75 秒。
- **模型下载慢或失败**：默认先走 `hf-mirror.com`，失败自动换 `huggingface.co`；下载失败重试会续传，取消后分片保留。`models/` 下以 `.` 开头的 `.part*` 是未完成分片，以 `.tmp` 结尾的是拼装中的文件，可安全删除（等于放弃续传）。
- **找不到客户端窗口 / 启动失败**：检查 `config.json` 里 `proc`、`launch` / `launch_cmd` 路径。
- **发送失败 `switch_failed` / `cdp_unavailable`**：客户端没带调试端口或页面没就绪；先按上文让它用自己的参数重开一次，或等客户端加载完再试。
- **首次通过按钮启动 DeepSeek 约 10 秒才出窗口**：客户端启动本身较慢，属正常。
- **`ELECTRON_RUN_AS_NODE`**：启动第三方客户端时它会清掉这个环境变量，避免 Electron 客户端被误当成 Node 脚本直接退出。

## 🔐 隐私与安全

- 语音识别、对话名称匹配全部在本机完成，**录音不保存、不上传**；只有下载模型时会访问模型镜像 / 官方站点。
- 它会把文字粘贴到本机 AI 客户端里发送——发出去的内容由对应客户端按其自身规则处理。
- `config.json`（个人路径）、`aliases.json`（对话别名）、`state.json`（上次选的对话标题）、`logs/`、`models/`、`asr_env/` 都已在 `.gitignore` 里排除，**不要提交到公开仓库**。
- 豆包的 `--no-sandbox` 参数会关闭 Chromium 沙箱，请自行评估是否接受。
- 仓库里的 `docs/screenshot-*.png` 是演示数据界面截图，不含个人对话信息。

## 📁 目录结构

```
mouth-is-all-you-need/
├─ start.bat               双击启动（缺依赖时会提示 npm install）
├─ config.example.json     配置模板（首次启动自动复制为 config.json）
├─ aliases.example.json    对话别名表示例（复制为 aliases.json 使用）
├─ requirements-asr.txt    Qwen3-ASR Python 引擎依赖
├─ main.js                 主进程：悬浮窗、热键、识别子进程管理、模型下载/切换、投递、会话列表
├─ preload.js              渲染进程桥接（IPC）
├─ renderer/               界面：index.html / style.css / app.js（四按钮、状态条、选对话面板、模型面板）
├─ lib/
│  ├─ session_match.js     语音选对话匹配器（别名 > 标题包含 > 拼音容错）
│  ├─ models_catalog.js    三档模型清单：文件、字节数、镜像/官方双源（固定提交）
│  ├─ model_download.js    应用内模型下载器（分片并行、续传、取消、换源）
│  ├─ asr-server.js        轻量引擎：sherpa-onnx + SenseVoice（Node 子进程）
│  ├─ asr_server.py        Qwen3-ASR 引擎（Python 子进程，GPU/CPU）
│  ├─ deliver.py           激活窗口 / 切对话 → 点输入框 → Ctrl+V → 回车
│  ├─ cdp_switch.js        DeepSeek / 豆包：CDP 点击侧栏会话
│  ├─ wb_sessions.py       WorkBuddy 本地会话读取
│  ├─ dsh_sessions.js      DeepSeek 本地会话读取（zstd）
│  ├─ agy_sessions.py      Antigravity(Gemini) 本地会话读取
│  ├─ db_sessions.js       豆包侧栏会话读取（CDP，可带参数重开）
│  └─ close_apps.py        「全部关闭」：先正常关闭，超时结束进程树
├─ dev/                    开发调试（fake-target.js 假目标窗口）
├─ docs/                   截图、banner 与流程图
├─ models/                 模型目录（不提交，应用内按需下载）
└─ logs/app.log            运行日志
```

## 🧑‍💻 开发

```bat
npm run check     :: 语法检查
node lib\session_match.js "文本" "[{\"id\":\"a\",\"title\":\"标题\"}]" "{\"a\":\"别名\"}"   :: 匹配器自测
```

- 语音选对话匹配器是纯函数，无 IO，方便直接扩展用例。
- 模型下载器可脱离 Electron 测试：`VH_MODELS_DIR` 指定临时目录，传入任意 `{id, dir, files:[{name,size,urls}]}` 模型对象即可。
- 调试界面可以带 `--remote-debugging-port=9336 --remote-allow-origins=*` 启动，用 CDP 驱动 `renderer/app.js` 里的函数（`handleSelectText`、`modelsPanel` 等）。

## ⚠️ 已知限制

- 仅支持 Windows。
- 四个客户端的会话读取 / 切换 / 点击位置依赖各自客户端的界面结构，客户端大版本更新后可能需要重新校准 `click` 或修复选择器。
- 语音选对话的匹配是本地字符串 / 拼音匹配，不理解语义（例如“那个聊毕业设计的对话”不会自动联想到；请用别名或标题里的词）。
- 依赖各客户端本身的登录 / 可用状态；它不处理登录。

## 📄 License

[MIT](LICENSE)
