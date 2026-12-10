<p align="center">
  <img src="frontend/app_icon.png" width="96" height="96" alt="PaperWriter Studio Icon">
</p>

<h1 align="center">PaperWriter Studio</h1>

<p align="center">
  <strong>本地优先的双语学术论文写作、划词 AI 批注与 LaTeX 一键编译工作台</strong><br>
  同时开源 <strong>跨平台网页版 (Web UI)</strong> 与 <strong>原生 macOS 桌面应用 (Swift + WKWebView)</strong>
</p>

<p align="center">
  <strong>简体中文</strong> · <a href="README_EN.md">English</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.9%2B_(Zero_Runtime_Deps)-3776AB?logo=python&logoColor=white" alt="Python 3.9+">
  <img src="https://img.shields.io/badge/Web-macOS_%7C_Linux_%7C_Windows-0F766E" alt="Cross-platform Web">
  <img src="https://img.shields.io/badge/macOS-Native_Swift_App_(13.0%2B)-000000?logo=apple&logoColor=white" alt="macOS Native App">
  <img src="https://img.shields.io/badge/PDF-Offline_PDF.js_%2B_SyncTeX-2563EB" alt="Offline PDF.js">
  <img src="https://img.shields.io/badge/License-MIT-green" alt="MIT License">
</p>

---

## 目录

- [简介与核心特性](#简介与核心特性)
- [网页版 vs macOS 桌面版对比](#网页版-vs-macos-桌面版对比)
- [快速开始](#快速开始)
  - [方式一：跨平台网页版（macOS / Linux / Windows）](#方式一跨平台网页版macos--linux--windows)
  - [方式二：原生 macOS 桌面应用（PaperWriter.app）](#方式二原生-macos-桌面应用paperwriterapp)
  - [LaTeX 编译环境配置](#latex-编译环境配置)
- [完整使用教程](#完整使用教程)
  - [1. 首次启动与内置 ACL 示例模板](#1-首次启动与内置-acl-示例模板)
  - [2. 多项目库与嵌套分类文件夹管理](#2-多项目库与嵌套分类文件夹管理)
  - [3. @block 1:1 双语对照格式与旧论文迁移](#3-block-11-双语对照格式与旧论文迁移)
  - [4. 三种工作台视图与双编辑模式](#4-三种工作台视图与双编辑模式)
  - [5. 划词高亮批注与待同步改动追踪](#5-划词高亮批注与待同步改动追踪)
  - [6. 与 AI 编程助手的闭环协作工作流](#6-与-ai-编程助手的闭环协作工作流)
  - [7. 离线 PDF.js 渲染与三向同步跟随](#7-离线-pdfjs-渲染与三向同步跟随)
  - [8. 论文内部文件树与图表预览](#8-论文内部文件树与图表预览)
- [快捷键速查](#快捷键速查)
- [项目结构与配置项](#项目结构与配置项)
- [常见问题排查 (FAQ)](#常见问题排查-faq)
- [开发与测试](#开发与测试)
- [致谢与开源协议](#致谢与开源协议)

---

## 简介与核心特性

在撰写 ACL、EMNLP、NeurIPS、ICML、CVPR 等英文顶会论文时，许多研究者习惯用中文打磨逻辑与行文，再同步到英文 LaTeX 源码并反复编译核对 PDF 排版。传统方式往往在聊天窗口、翻译文档与 Overleaf 之间频繁复制粘贴，容易破坏公式引用、丢失修改脉络，也难以把修改意见精准交给 AI 编程助手。

**PaperWriter Studio** 专为这一科研写作痛点打造——**完全本地运行、零第三方 Python 运行依赖、保护未投稿论文隐私**，通过段落级 `@block` 锚点打通「中文对照稿 ↔ 英文 LaTeX 源码 ↔ 编译后 PDF」与 AI 编程助手（Claude Code、Cursor、Codex、Antigravity、Gemini CLI 等）：

<p align="center">
  <img src="examples/acl-demo/figures/workflow.png" width="88%" alt="PaperWriter Studio Workflow">
</p>

- **多项目论文库与真实文件系统分类**：在本地 `library/` 下自建任意层级的分类目录（例如 `ACL 2026/Agents`）；支持**新建空白双语论文**、**原地关联已有 LaTeX 目录**（不复制文件，移除关联绝不删除原论文）或**复制托管**，支持拖拽卡片归类。
- **1:1 `@block` 双语段落对齐与改动追踪**：`zh/*.md`（`<!-- @block: id -->`）与 `sections/*.tex`（`% @block: id`）按块一一对应。直接修改中文后自动比对同步基线并标出「待同步 EN」，保存时自动汇总生成完整中文阅读稿 `zh_full.md`。
- **划词高亮批注 + 一键生成 AI 同步指令**：在中文段落中选中任意句子添加结构化批注，正文即时高亮显示；点击顶部「复制 AI 同步指令」自动打包当前项目路径、所有未处理批注与待同步中文改动，粘贴到任意 AI 助手即可自动完成中英文同步修订与 PDF 编译，并回写 `resolution_note` 修改说明；切回窗口后自动热重载最新文件与 PDF。
- **离线 PDF.js 高清预览与三向同步跟随**：内置完整离线版 Mozilla PDF.js（含 CMap 与标准字体，断网可用），支持 Retina HiDPI 渲染、文本选中与 HTTP Range 流式加载；结合 `latexmk -synctex=1` 精确锚点与页面文本几何回退算法，实现**中文 ↔ LaTeX ↔ PDF 三栏平滑联动**。
- **论文内部完整文件树浏览器**：递归查看与管理当前论文的真实目录（`sections/`、`zh/`、`figures/`、`main.tex`、`references.bib`、`.sty` 等），支持一键创建配对双语章节、编辑任意文本源码、弹窗高清预览图片与 PDF、拖拽移动及在 Finder / 资源管理器中定位。
- **双形态开源，零运行依赖**：后端仅使用 Python 标准库，前端为原生 ES Module + 离线 PDF.js；提供跨平台 **Web 网页版** 与 **原生 Swift macOS 桌面应用** 两套完整源码。

```mermaid
flowchart LR
    A["中文对照稿<br/>zh/*.md (@block)"] <-->|"1:1 块级同步 & 联动滚动"| B["英文 LaTeX 源码<br/>sections/*.tex (@block)"]
    B -->|"latexmk -pdf -synctex=1"| C["本地编译 PDF<br/>main.pdf + SyncTeX"]
    C <-->|"离线 PDF.js 文本层 & 锚点"| A
    A -->|"划词批注 & 脏块记录"| D["studio/annotations.json"]
    D -->|"一键复制 AI 同步指令"| E["任意 AI 编程助手<br/>Claude Code / Cursor / Codex / Antigravity"]
    E -->|"同步改写 + 编译 + 回写说明"| B
    E -->|"返回窗口自动刷新"| A
```

---

## 网页版 vs macOS 桌面版对比

两套形态共用同一套本地后端与前端界面，数据目录完全互通，可根据系统与使用习惯自由选择：

| 特性 | 网页版（Web Mode） | 原生 macOS 应用（`PaperWriter.app`） |
| --- | --- | --- |
| 支持平台 | macOS / Linux / Windows | macOS 13.0+（Apple Silicon & Intel） |
| 启动方式 | `./run.sh --web 8788` 或 `python3 -m paper_writer.server` | 双击 `PaperWriter.app` 或执行 `./run.sh` |
| 依赖要求 | 仅需 Python 3.9+ 与现代浏览器 | 仅需 macOS 自带 Python 3 + Command Line Tools (`swiftc`) |
| 独立窗口与 Dock 图标 | 浏览器标签页 | 原生 `WKWebView` 窗口 + macOS 菜单栏 + 独立 Dock 图标 |
| 原生文件夹选择器 (`NSOpenPanel`) | 手动粘贴本地目录路径 | 点击「选择目录」或 `⌘O` 呼出原生系统弹窗 |
| 后台进程管理 | 终端内手动 `Ctrl+C` 停止 | 启动自动拉起后端、关闭窗口自动优雅退出后端 |
| 端口冲突处理 | 手动指定 `--port` | 自动探测 `8788 / 8789 / 8831..8860` 空闲端口 |
| 独立安装包模式 | — | 支持 `--standalone` 打包为独立 `.app`，直接拖入 `/Applications` |

---

## 快速开始

### 克隆仓库

```bash
git clone https://github.com/chidaic/PaperWriter.git
cd PaperWriter
```

> **提示**：运行时后端**零第三方 Python 依赖**（纯 Python 3 标准库），无需安装 Node.js 或创建虚拟环境即可直接运行！

---

### 方式一：跨平台网页版（macOS / Linux / Windows）

#### macOS / Linux

```bash
# 默认在 http://127.0.0.1:8788 启动
./run.sh --web 8788

# 或使用任意自定义端口 / 直接打开指定本地论文目录
./run.sh --web 9000 --project-dir /path/to/your-latex-paper
```

随后用 Chrome / Edge / Safari / Firefox 打开 **http://127.0.0.1:8788** 即可使用。

#### Windows（PowerShell）

```powershell
$env:PYTHONPATH = "backend"
python -m paper_writer.server --host 127.0.0.1 --port 8788
```

#### Windows（CMD）

```cmd
set PYTHONPATH=backend
python -m paper_writer.server --host 127.0.0.1 --port 8788
```

#### 常用命令行启动参数

```bash
PYTHONPATH=backend python3 -m paper_writer.server \
  --host 127.0.0.1 \
  --port 8788 \
  --project-dir /path/to/my-paper \
  --library-dir /path/to/my-library
```

- `--host`：监听地址（默认 `127.0.0.1`，仅本机可访问以保证安全；如需局域网访问可设为 `0.0.0.0`）。
- `--port`：服务端口（默认 `8788`）。
- `--project-dir`：启动时自动原地关联并打开指定的本地 LaTeX 论文目录。
- `--library-dir`：自定义托管项目库根目录（默认使用仓库下的 `library/`）。

---

### 方式二：原生 macOS 桌面应用（`PaperWriter.app`）

前置要求：macOS 13.0+ 且已安装 Xcode Command Line Tools（如未安装，运行 `xcode-select --install` 即可）。

#### 1. 仓库联动模式（推荐开发者与 `git pull` 更新）

```bash
# 首次运行会自动编译 PaperWriter.app 并直接打开窗口
./run.sh
```

也可以单独重新编译 `.app`：

```bash
bash desktop_shell/build_app.sh
open PaperWriter.app
```

- 生成的 `PaperWriter.app` 会直接引用当前仓库中的 `backend/`、`frontend/`、`library/` 与 `config/`；后续执行 `git pull` 更新代码后立即生效。
- 可直接将 `PaperWriter.app` 拖入 macOS Dock 固定使用。

#### 2. 独立便携版模式（可拖入 `/Applications`）

如果你希望生成一个完全独立、不依赖源代码目录位置的 `.app`：

```bash
bash desktop_shell/build_app.sh --standalone
# 或指定输出路径：
# bash desktop_shell/build_app.sh --standalone -o dist/PaperWriter.app
```

- 该命令会将 `backend/`、`frontend/` 与 `examples/` 一起打入 `PaperWriter.app/Contents/Resources/`。
- 你可以将生成的 `PaperWriter.app` 直接拖到 `/Applications`（应用程序）文件夹中双击使用。
- 独立版的用户数据保存在 `~/Library/Application Support/PaperWriter/`（包含 `library/` 与 `config/`），运行日志保存在 `~/Library/Logs/PaperWriter.log`。

> **关于高质量圆角图标**：若已通过 `uv sync` 安装开发依赖（Pillow + NumPy），`build_app.sh` 会自动生成苹果 Sequoia 风格超椭圆（Squircle）带柔光阴影的高清 `AppIcon.icns`；若未安装任何 Python 第三方包，脚本会自动降级使用 macOS 内置的 `sips + iconutil` 完成图标构建，确保零依赖也能顺利编译。

---

### LaTeX 编译环境配置

如果你只需要双语编辑、批注和浏览已有 PDF，可以不安装 LaTeX；但如需使用「一键编译 PDF」和「SyncTeX 精确同步定位」，请安装任意一套 TeX 发行版（确保包含 `latexmk` 与 `pdflatex`）：

| 操作系统 | 推荐安装方式 | 默认可执行目录 |
| --- | --- | --- |
| **macOS** | [MacTeX](https://www.tug.org/mactex/)（完整版）或 `brew install --cask mactex-no-gui` / [TinyTeX](https://yihui.org/tinytex/) | `/Library/TeX/texbin` 或 `~/texlive/<年份>/bin/universal-darwin` |
| **Linux (Ubuntu/Debian)** | `sudo apt install texlive-full latexmk`（或 `texlive-latex-extra latexmk`） | `/usr/bin` |
| **Windows** | [TeX Live](https://www.tug.org/texlive/) 或 [MiKTeX](https://miktex.org/)（MiKTeX 使用 `latexmk` 需同时安装 Strawberry Perl） | 自动加入系统 `PATH` |

**自动检测与手动配置**：
- PaperWriter 启动时会自动检测 `PATH`、`/Library/TeX/texbin`、`~/texlive/*/bin/*`、`/usr/local/texlive/*/bin/*` 与 TinyTeX 路径。
- 如果你的 TeX Live 安装在自定义位置，点击界面右上角 **「设置」** → 填写 **TeX Live 可执行文件目录** → 保存即可生效（无需重启）。

---

## 完整使用教程

### 1. 首次启动与内置 ACL 示例模板

首次启动时，若本地 `library/` 为空，PaperWriter 会自动将仓库内置的 **ACL 双语示例模板**（[`examples/acl-demo/`](examples/acl-demo)）复制一份到 `library/acl-demo/` 作为你的入门演示项目（原始模板目录保持只读整洁，不会污染 Git 状态）。

示例项目包含完整的双栏 ACL 风格论文结构：
- `main.tex`、`references.bib`、`figures/workflow.png` 与预编译的 `main.pdf`（零配置即可立即体验三栏联动）
- 7 个已做好 1:1 `@block` 块对齐的双语章节（`abstract`、`introduction`、`method`、`experiments`、`related_work`、`conclusion`、`limitations`）
- 2 条示例批注（1 条待处理批注 + 1 条带 `resolution_note` 的已处理批注），让你直观体验划词高亮与 AI 修改说明效果。

你可以直接在示例项目中尝试编辑、加批注、点右上角 **「编译 PDF」**，熟悉操作后在左侧「项目库」中删除或归类该示例项目即可。

---

### 2. 多项目库与嵌套分类文件夹管理

点击左侧栏顶部的 **「项目库」** 标签（或点击左上角应用标题）即可进入多论文管理面板：

1. **自建嵌套分类文件夹**：
   - 点击分类栏右侧 **「+ 新建」**，输入分类路径（支持 `/` 创建多层嵌套目录，如 `ACL 2026/Agents`、`NeurIPS 2026/Benchmarks`）。
   - 分类直接映射到本地 `library/` 下的真实操作系统文件夹，支持重命名与安全删除（**删除分类文件夹时，内部所有论文会自动安全移回「未分类」，绝不会删除论文内容**）。
2. **添加论文项目的 3 种方式**（点击 **「+ 项目」**）：
   - **原地关联本地目录（推荐）**：选择你电脑上已有的论文目录（如某个 Git 仓库下的 `paper/` 文件夹）。macOS 桌面版可直接点「选择目录」或按 `⌘O` 弹出系统选择框；网页版直接粘贴绝对路径。PaperWriter 原地读写该目录，不复制文件；**移除关联时仅删除索引，绝不删除你的原始论文文件**。
   - **复制到托管库**：将已有文件夹完整拷贝到 `library/` 内独立托管。
   - **新建空白双语论文**：自动生成包含 `main.tex`、`references.bib`、`sections/*.tex`、`zh/*.md`、`figures/`、`studio/` 的标准双语骨架。
3. **拖拽归类与快速切换**：
   - 直接按住左侧任意项目卡片，拖拽到某个分类文件夹或「未分类」上即可完成物理移动归类。
   - 卡片上会实时展示该论文的**章节数、待同步改动数、未处理批注数和 PDF 页数**。

---

### 3. `@block` 1:1 双语对照格式与旧论文迁移

PaperWriter 通过极其轻量的注释行实现中英文 1:1 段落级对齐——**完全兼容标准 LaTeX 与 Markdown 编译器，不需要任何自定义宏包**：

**英文 LaTeX（`sections/introduction.tex`）**：
```latex
% @block: intro-title
\section{Introduction}

% @block: intro-p1
Preparing submissions for venues such as ACL requires iterating on claims and evidence.

% @block: intro-p2
We propose a structure-aware bilingual drafting workflow.
```

**中文对照稿（`zh/introduction.md`）**：
```markdown
<!-- @block: intro-title -->
### 1 引言 (Introduction)

<!-- @block: intro-p1 -->
筹备 ACL 等会议投稿时，作者需要在科学论点与实验证据之间反复迭代。

<!-- @block: intro-p2 -->
本文提出一种结构化的双语论文写作工作流。
```

**章节自动发现规则**：
- 后端会解析 `main.tex` 中所有未被注释的 `\input{...}` / `\include{...}`，并按引入顺序自动匹配 `sections/<name>.tex` 与 `zh/<name>.md`，同时自动扫描目录中其他独立章节文件。
- 如果某个已有论文尚未添加 `@block` 标记，PaperWriter 也会自动降级为整文件单块展示，保证任何 LaTeX 项目都能即连即用。

**如何把你已有的纯英文 LaTeX 论文快速改造成 `@block` 双语项目？**
先在 PaperWriter 中「原地关联」你的论文目录，然后把下面这段提示词直接发给你的 AI 编程助手（Claude Code / Cursor / Codex / Antigravity 等）：

> 请为本地论文目录 `<你的论文绝对路径>` 初始化 PaperWriter Studio 的 1:1 `@block` 双语对照结构：
> 1. 保持 `main.tex`、公式、引用和所有 LaTeX 内容语义完全不变，仅在 `sections/*.tex` 的每个标题、自然段、图表环境前插入简洁唯一的 `% @block: <sec>-<id>` 注释标记。
> 2. 在 `zh/` 目录下为每个章节生成同名的 `<section>.md` 中文对照稿，使用一一对应的 `<!-- @block: <sec>-<id> -->` 标记，准确翻译对应英文内容，确保两侧 `@block` ID 与顺序严格一致。
> 3. 完成后使用 `latexmk -pdf -synctex=1 -interaction=nonstopmode -outdir=build main.tex && cp build/main.pdf main.pdf` 验证编译无报错。

执行完毕后切回 PaperWriter 窗口，它会自动刷新并呈现完整的双语分块工作台！

---

### 4. 三种工作台视图与双编辑模式

- **顶部三视图切换**：
  - **中文 + PDF**（默认）：左栏打磨中文论点与批注，右栏实时对照编译后的论文 PDF 排版与页数。
  - **中文 + LaTeX**：左栏中文、右栏英文 LaTeX 源码逐块对照精修。
  - **三栏同屏**：宽屏显示器推荐，中文、LaTeX、PDF 三栏同步联动。
- **双编辑模式**：
  - 中文栏支持在 **「分段卡片」**（带划词高亮、内联批注与同步状态标签）与 **「Markdown 源码」** 之间随时切换。
  - LaTeX 栏支持在 **「`@block` 对照」** 与 **「完整源码」** 之间随时切换；点击左侧「工程核心文件」中的 `main.tex` 或 `references.bib` 可直接编辑整份源码。

---

### 5. 划词高亮批注与待同步改动追踪

PaperWriter 用两种互补机制记录你的全部修改意图，全部持久化在论文目录内的 `studio/annotations.json` 中：

1. **直接编辑中文（待同步改动 / Dirty Blocks）**：
   - 当你直接在中文段落卡片中改写内容并按 `⌘S / Ctrl+S` 保存后，后端会自动对比当前文本与基线 `baselines`，将该块标记为琥珀色 **`待同步 EN`**。
   - 顶部栏会实时显示 `待同步改动: N`，点击该药丸可直接跳转到下一处待同步段落；如果你已手动同步好英文，点击段落上的 **「标为已同步」** 即可更新基线。
2. **划词高亮批注（Inline Annotations）**：
   - 在任意中文段落文本框内**用鼠标划选你想修改的句子或短语**，然后点击该段落右上角的 **`+ 批注`**，选中的文本会自动填入引用框并在正文中高亮显示。
   - 输入修改意见（例如：「这里删掉过于绝对的表述，并补充引用 Table 2 的消融结果」）并保存。
   - 点击任意批注中的引用片段可自动滚动定位并闪烁高亮正文对应位置；支持随时编辑、删除、手动「标为完成 / 重新打开」；点击顶部 **`未处理批注: N`** 可在总览弹窗中集中查看所有章节的待处理与已处理批注。

---

### 6. 与 AI 编程助手的闭环协作工作流

这是 PaperWriter Studio 最核心的高效写作闭环：

1. **批注与草拟**：在 PaperWriter 中通读整篇论文的中文对照稿和 PDF，边读边直接修改中文段落，或在有问题的地方划词添加多条批注。
2. **一键复制指令**：点击顶部栏 **`复制 AI 同步指令`**（会自动先保存所有未保存的编辑器内容，再将完整指令复制到剪贴板）。指令会自动包含：
   - 当前论文项目的绝对路径与 `studio/annotations.json` 位置
   - 当前未处理批注数量与待同步中文改动数量
   - 严格的 `@block` ID 对齐规范与 `zh_full.md` 更新要求
   - 本地 `latexmk -pdf -synctex=1` 编译命令与状态回写要求（将批注置为 `"status": "resolved"`、填写 `"resolution_note"` 修改说明、更新 `baselines` 并清空已同步 `dirty_blocks`）
3. **交给 AI 执行**：直接粘贴到任意支持本地文件读写的 AI 编程助手（如 Claude Code、Cursor、Codex、Antigravity、Gemini CLI 等）。
4. **自动热重载验收**：AI 改写并编译完成后，切回 PaperWriter 窗口——界面在获得焦点时会自动检测磁盘变化并静默刷新所有章节、批注状态、AI 修改说明（绿底 `AI 修改说明` 标签）与最新 PDF（也可按 `⌘R / Ctrl+R` 手动强制刷新）。

---

### 7. 离线 PDF.js 渲染与三向同步跟随

右侧 PDF 预览面板使用完全本地化的 **Mozilla PDF.js v4** 渲染（不依赖浏览器原生 PDF 插件差异，完全断网可用）：

- **双引擎定位**：
  - 若项目存在由 `latexmk -synctex=1` 生成的 `build/main.synctex.gz`，后端会直接解析 SyncTeX 坐标，实现段落到 PDF 精确页码与纵坐标的锚点映射。
  - 即使没有 `.synctex.gz`，前端也会自动提取 PDF 页面文本几何索引，通过智能匹配实现高质量跨栏对齐。
- **三向双向联动**：
  - 切换章节、点击或聚焦中文/LaTeX 段落、滚动中文栏或 LaTeX 栏时，PDF 会平滑滚动到对应位置并显示蓝色定位脉冲条。
  - 滚动右侧 PDF 时，左侧中文与中间 LaTeX 也会自动跟随切换章节并滚动到对应段落。
  - 可通过 PDF 工具栏上的 **`联动: 开/关`** 按钮或右上角 **「设置」** 弹窗随时开关并持久化。
- **内置编译日志抽屉**：点击 **`编译 PDF`**（或 `⌘Enter / Ctrl+Enter`）运行本地 `latexmk`；若出现 LaTeX 语法错误会自动弹出日志抽屉显示错误行数与完整尾部日志，编译成功则自动刷新 PDF 并保留当前阅读位置。

---

### 8. 论文内部文件树与图表预览

切换到左侧栏的 **「文件树」** 标签，可以像在 Overleaf / VS Code 中一样管理当前论文的真实目录：

- **一键新建配对双语章节**：在 `sections/` 下新建 `.tex` 文件（或点击「论文章节」栏的 **`+ 章节`**）时，勾选「同时在 `zh/` 下创建配对的中文 `@block` 对照文件」，自动生成带 `@block` 骨架的配对文件。
- **编辑任意源码文件**：点击 `main.tex`、`references.bib`、`.sty`、`.cls`、`*.md`、`*.json` 等任意文本文件即可在中间编辑器直接编辑并保存。
- **高清预览图表**：点击 `figures/` 下的 `.png` / `.jpg` / `.svg` / `.webp` 图片或子 `.pdf` 矢量图，弹出大图预览窗口。
- **完整文件操作**：支持新建文件/文件夹、重命名、拖拽移动到目标目录或根目录、删除、切换显示/隐藏 `build/` 编译输出目录，以及一键在 Finder / 文件管理器中定位。

---

## 快捷键速查

| 快捷键（macOS / Windows & Linux） | 功能说明 |
| --- | --- |
| `⌘S` / `Ctrl+S` | 保存当前所有未保存的编辑器改动（中文 / LaTeX / 任意源码文件） |
| `⌘Enter` / `Ctrl+Enter` | 立即触发本地 `latexmk` 编译 PDF |
| `⌘R` / `Ctrl+R` | 从磁盘强制重新加载当前论文的文件、批注与 PDF |
| `⌘O`（macOS 桌面版） | 打开系统目录选择面板，快速关联或导入本地论文目录 |
| `Esc` | 关闭当前打开的弹窗 |

---

## 项目结构与配置项

```text
PaperWriter/
├── backend/
│   └── paper_writer/
│       ├── config.py              # 路径解析、配置读写与 TeX Live 自动检测
│       ├── workspace.py           # 多项目库、嵌套分类、动态章节发现与文件树操作
│       └── server.py              # 零依赖 ThreadingHTTPServer、SyncTeX 解析与全部 REST API
├── frontend/
│   ├── index.html                 # 工作台界面结构与弹窗
│   ├── styles.css                 # 现代紧凑三栏样式与高亮体系
│   ├── app.js                     # 多项目库、双语卡片、划词批注、文件树与三向同步逻辑
│   ├── pdf_viewer.js              # 离线 PDF.js v4 Retina 渲染与文本几何索引
│   ├── app_icon.png               # Web Favicon & 品牌图标
│   └── vendor/pdfjs/              # 内置离线 Mozilla PDF.js (含 cmaps & standard_fonts)
├── desktop_shell/
│   ├── PaperWriterApp.swift       # 原生 macOS Swift + Cocoa + WKWebView 桌面外壳
│   ├── build_app.sh               # 一键编译 PaperWriter.app（支持 --standalone 独立打包）
│   ├── make_icon.py               # macOS Sequoia Squircle 图标生成脚本
│   └── app_icon_source.jpg        # 1024x1024 源图标素材
├── examples/
│   └── acl-demo/                  # 内置可编译 ACL 双语示例模板（零个人数据）
├── config/
│   └── settings.example.json      # 配置文件示例（实际运行配置保存在 config/settings.json，已 gitignore）
├── tests/
│   └── test_server.py             # 隔离后端集成测试
├── run.sh                         # 统一启动脚本（自动区分 macOS App 与 Web 模式）
├── pyproject.toml                 # 项目元信息与开发测试依赖
└── LICENSE                        # MIT 开源协议
```

### 环境变量与配置文件

运行时配置自动保存在 `config/settings.json`（已加入 `.gitignore`，不会被提交到仓库；格式参考 [`config/settings.example.json`](config/settings.example.json)），同时也支持通过环境变量覆盖：

| 环境变量 | 说明 |
| --- | --- |
| `PAPER_WRITER_LIBRARY_DIR` | 覆盖托管项目库 `library/` 路径 |
| `PAPER_WRITER_CONFIG_DIR` | 覆盖配置文件 `settings.json` 所在目录 |
| `PAPER_WRITER_ACL_DIR` | 首次启动且库为空时自动关联的默认论文目录 |
| `PAPER_WRITER_TEXLIVE_BIN` | 手动指定包含 `latexmk` 的 TeX 可执行文件目录 |

---

## 常见问题排查 (FAQ)

<details>
<summary><strong>1. 点击「编译 PDF」提示找不到 <code>latexmk</code> 怎么办？</strong></summary>

- 先在终端执行 `which latexmk`（Windows 执行 `where latexmk`）确认已安装 TeX Live / MacTeX / TinyTeX / MiKTeX。
- 若终端能找到但应用找不到，打开 PaperWriter 右上角 **「设置」**，将 `latexmk` 所在的目录路径（例如 `/Library/TeX/texbin` 或 `~/texlive/2026/bin/universal-darwin`）填入「TeX Live 可执行文件目录」并保存即可。

</details>

<details>
<summary><strong>2. macOS 首次编译或打开 <code>PaperWriter.app</code> 提示缺少 <code>swiftc</code> 或无法验证开发者？</strong></summary>

- 若提示缺少 `swiftc`，运行 `xcode-select --install` 安装 Apple Command Line Tools 后重新运行 `./run.sh`。
- 本地编译出的 `.app` 使用 Ad-hoc 签名（`codesign --sign -`），在自己电脑上编译后可直接打开；若从其他设备拷贝后被 Gatekeeper 拦截，可在「系统设置 → 隐私与安全性」点击「仍要打开」，或在终端执行 `xattr -dr com.apple.quarantine PaperWriter.app`。

</details>

<details>
<summary><strong>3. 网页版点击「选择目录」按钮没有弹出系统文件夹选择框？</strong></summary>

- 出于浏览器安全沙箱限制，网页无法直接获取本机文件夹的完整绝对路径。
- 在网页版中，请直接复制文件夹的绝对路径粘贴到输入框即可（macOS 访达中右键文件夹按住 `Option` 即可「拷贝路径名称」；Windows 资源管理器按 `Ctrl+Shift+C` 即可复制路径）。
- 如希望使用原生文件夹选择弹窗，建议使用 macOS 桌面应用版 `PaperWriter.app`。

</details>

<details>
<summary><strong>4. 中文 / LaTeX / PDF 三向同步不够精确或想暂时关闭怎么办？</strong></summary>

- 点击右上角 **「编译 PDF」** 重新编译一次，PaperWriter 会自动附带 `-synctex=1` 参数生成 `build/main.synctex.gz`，即可启用精确到段落级别的 SyncTeX 锚点定位。
- 如想独立翻阅 PDF 而不带动左侧编辑区，点击 PDF 工具栏上的 **`联动: 开`** 即可一键切换为 **`联动: 关`**。

</details>

<details>
<summary><strong>5. 移除「原地关联」的论文项目会删掉我电脑上的原文件吗？</strong></summary>

- **绝对不会**。对于「原地关联」项目，PaperWriter 仅在 `library/<project-id>/meta.json` 中记录指针；移除时仅删除该 `meta.json` 索引目录，原始论文目录里的所有文件 100% 保留。
- 只有「新建空白论文」或「复制到托管库」创建的**托管项目**，在删除时才会清理 `library/` 下对应的托管副本（删除前会有明确确认提示）。

</details>

---

## 开发与测试

推荐使用 [`uv`](https://docs.astral.sh/uv/) 管理开发测试环境（仅运行测试与生成高清图标需要 dev 依赖，软件本体零第三方运行依赖）：

```bash
# 安装开发依赖 (pytest, pillow, numpy)
uv sync

# 运行全部后端集成测试
uv run pytest -v

# 重新生成 macOS 图标与 Web Favicon
uv run python desktop_shell/make_icon.py AppIcon.icns
```

---

## 致谢与开源协议

- 本项目基于 [MIT License](LICENSE) 开源，欢迎 Star、Issue 与 Pull Request。
- 内置的离线 PDF 渲染引擎采用 [Mozilla PDF.js](https://github.com/mozilla/pdf.js)（Apache License 2.0），完整版权声明保留于 `frontend/vendor/pdfjs/` 文件头部。
