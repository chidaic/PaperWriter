<div align="center">

<img src="frontend/app_icon.png" width="76" height="76" alt="PaperWriter Studio">

# PaperWriter Studio

**本地优先的双语学术论文写作、划词 AI 批注与 LaTeX 编译工作台**  
零第三方运行依赖 · 同时提供 **跨平台网页版** 与 **原生 macOS 桌面版**

**简体中文** · [English](README_EN.md)

[![Python](https://img.shields.io/badge/Python-3.9%2B_Stdlib-3776AB?style=flat-square&logo=python&logoColor=white)](#快速开始)
[![macOS](https://img.shields.io/badge/macOS-Native_Swift_App-111827?style=flat-square&logo=apple&logoColor=white)](#macos-原生桌面版)
[![Web](https://img.shields.io/badge/Web-macOS_%7C_Linux_%7C_Windows-0F766E?style=flat-square)](#跨平台网页版)
[![License](https://img.shields.io/badge/License-MIT-2563EB?style=flat-square)](LICENSE)

<br>

<img src="examples/acl-demo/figures/workflow.png" width="90%" alt="PaperWriter Studio Workflow">

</div>

---

## 核心特性

- **多论文库 & 真实文件夹分类**：在 `library/` 下自建多层嵌套分类、拖拽归类；支持新建空白双语论文或**原地关联**本地已有 LaTeX 目录（移除关联绝不删除原文件）。
- **1:1 `@block` 双语对齐与改动追踪**：通过轻量注释对齐 `zh/*.md` 与 `sections/*.tex`，修改中文自动标记「待同步 EN」并汇总生成 `zh_full.md`。
- **划词高亮批注 + 一键 AI 同步指令**：正文划词记录批注，一键打包当前项目路径、未处理批注与待同步改动，粘贴给 Claude Code / Cursor / Codex / Antigravity 等 AI 助手自动改写并编译，切回窗口自动热重载。
- **离线 PDF.js + 三向同步跟随**：内置离线 Mozilla PDF.js v4（Retina 高清渲染），结合 `latexmk -synctex=1` 精确锚点与文本几何回退定位，实现**中文 ↔ LaTeX ↔ PDF**三栏平滑联动。
- **论文内部文件树**：完整浏览并编辑 `main.tex`、`references.bib`、`.sty`、章节文件，一键创建配对双语章节，弹窗高清预览 `figures/` 图片与 PDF。

---

## 快速开始

```bash
git clone https://github.com/chidaic/PaperWriter.git
cd PaperWriter
```

> 后端仅依赖 Python 3.9+ 标准库，**无需 `pip install` 或 Node.js**；首次启动会自动拷贝内置示例 [`examples/acl-demo`](examples/acl-demo) 到 `library/acl-demo` 供零配置体验。

### macOS 原生桌面版

前置：macOS 13.0+ 与 Command Line Tools（`xcode-select --install`）。

```bash
# 方式 A：仓库联动版（首次自动编译 PaperWriter.app 并打开，git pull 后即时生效）
./run.sh

# 方式 B：独立便携版（内嵌前后端，可直接拖入 /Applications 使用）
bash desktop_shell/build_app.sh --standalone
```

### 跨平台网页版

```bash
# macOS / Linux（默认访问 http://127.0.0.1:8788）
./run.sh --web 8788

# 打开指定本地论文目录
./run.sh --web 8788 --project-dir /path/to/your-paper
```

```powershell
# Windows (PowerShell)
$env:PYTHONPATH = "backend"; python -m paper_writer.server --host 127.0.0.1 --port 8788
```

### 网页版 vs macOS 桌面版

| 差异点 | 网页版（Web） | 原生 macOS 应用（`PaperWriter.app`） |
| --- | --- | --- |
| 运行平台 | macOS / Linux / Windows | macOS 13.0+（Apple Silicon & Intel） |
| 目录选择 | 手动粘贴本地绝对路径 | 原生系统弹窗（`NSOpenPanel` / `⌘O`） |
| 进程与端口 | 终端启动与停止，手动指定端口 | 自动启停后端，自动避让冲突端口 |
| 独立部署 | 浏览器访问 `127.0.0.1:8788` | 支持 `--standalone` 拖入 `/Applications` 与 Dock |

### LaTeX 编译环境（可选）

仅编辑和看已有 PDF 无需安装；使用「一键编译 PDF」需安装任意含 `latexmk` 的发行版：

- **macOS**：[MacTeX](https://www.tug.org/mactex/)（`/Library/TeX/texbin`）或 `brew install --cask mactex-no-gui` / [TinyTeX](https://yihui.org/tinytex/)
- **Linux**：`sudo apt install texlive-latex-extra latexmk`（或 `texlive-full`）
- **Windows**：[TeX Live](https://www.tug.org/texlive/) 或 [MiKTeX](https://miktex.org/)

启动时自动检测常见 TeX 路径，也可在右上角 **设置** 中手动指定。

---

## 使用教程

### 1. 接入论文项目

点击左侧 **项目库 → `+ 项目`**，任选一种方式：
- **原地关联（推荐）**：直接指向电脑里已有的 LaTeX 论文目录，原地读写不复制；删除项目仅移出索引，**绝不删原文件**。
- **复制到托管库 / 新建空白论文**：在本地 `library/` 下独立托管，自动生成标准双语目录结构。
- 支持点击 **分类目录 → `+ 新建`** 创建多级分类（如 `ACL 2026/Agents`），直接拖拽项目卡片归类。

### 2. `@block` 双语对照格式

仅使用标准注释标记，与 Overleaf 及所有 LaTeX 编译器 100% 兼容：

```latex
% sections/introduction.tex
% @block: intro-p1
We propose a structure-aware bilingual drafting workflow.
```

```markdown
<!-- zh/introduction.md -->
<!-- @block: intro-p1 -->
本文提出一种结构化的双语论文写作工作流。
```

<details>
<summary><strong>如何将已有纯英文 LaTeX 论文一键改造为双语项目？（展开复制给 AI 的提示词）</strong></summary>

先在 PaperWriter 中「原地关联」你的论文目录，然后把以下提示词发给任意 AI 编程助手：

```text
请为论文目录 <你的论文绝对路径> 初始化 PaperWriter 的 1:1 @block 双语对照结构：
1. 保持 main.tex、公式、引用和所有 LaTeX 内容语义完全不变，仅在 sections/*.tex 的每个标题、自然段、图表前插入唯一注释 `% @block: <sec>-<id>`。
2. 在 zh/ 下生成同名 <section>.md，用一一对应的 `<!-- @block: <sec>-<id> -->` 准确翻译对应段落，确保两侧 ID 与顺序严格一致。
3. 运行 `latexmk -pdf -synctex=1 -interaction=nonstopmode -outdir=build main.tex && cp build/main.pdf main.pdf` 验证编译无误。
```

完成后切回 PaperWriter 窗口即可自动刷新。

</details>

### 3. 日常写作与 AI 协同闭环

1. **切换视图**：顶部一键切换 **`中文 + PDF`**、**`中文 + LaTeX`**、**`三栏同屏`**；每栏均可切换分段卡片 / 完整源码。
2. **改写与批注**：
   - 直接改中文并保存（`⌘S`）→ 段落自动标为 **`待同步 EN`**；
   - 鼠标划选原文片段点 **`+ 批注`** → 正文即时高亮，记录修改要求至 `studio/annotations.json`。
3. **一键交给 AI**：点击顶部 **`复制 AI 同步指令`**，直接粘贴给 Claude Code / Cursor / Codex / Antigravity 等助手，AI 会自动同步修改中英文、重新编译 PDF，并将批注标记为 `resolved` 且写明 `resolution_note`。
4. **切回自动刷新**：回到 PaperWriter 窗口即自动热重载最新正文、绿色 **`AI 修改说明`** 与最新 PDF。

### 4. 三向联动与文件树

- **三向同步跟随**：点击或滚动中文、LaTeX、PDF 任意一栏，其余面板自动平滑对齐（通过 PDF 工具栏 **`联动: 开/关`** 或 **设置** 随时开关；点击 **`编译 PDF`** 后会自动启用 SyncTeX 精确定位）。
- **文件树**：左侧切到 **文件树** 可新建配对双语章节、编辑 `main.tex`/`references.bib`/`.sty`、拖拽移动文件、弹窗高清预览 `figures/` 图表，或在 Finder / 资源管理器中定位。

---

## 快捷键

| 快捷键 | 功能 |
| --- | --- |
| `⌘S` / `Ctrl+S` | 保存当前所有未保存的编辑器 |
| `⌘Enter` / `Ctrl+Enter` | 本地 `latexmk` 编译 PDF |
| `⌘R` / `Ctrl+R` | 从磁盘强制刷新文件、批注与 PDF |
| `⌘O`（macOS 桌面版） | 呼出原生目录选择器快速关联论文 |
| `Esc` | 关闭当前弹窗 |

---

<details>
<summary><strong>高级配置、目录结构与常见问题 (FAQ)</strong></summary>

### 环境变量与配置文件

运行配置保存在 `config/settings.json`（已 gitignore，参考 [`config/settings.example.json`](config/settings.example.json)），支持环境变量覆盖：

| 变量 | 用途 |
| --- | --- |
| `PAPER_WRITER_LIBRARY_DIR` | 自定义 `library/` 路径（独立版 `.app` 默认 `~/Library/Application Support/PaperWriter/library`） |
| `PAPER_WRITER_CONFIG_DIR` | 自定义 `settings.json` 目录 |
| `PAPER_WRITER_ACL_DIR` | 库为空时首次自动关联的论文路径 |
| `PAPER_WRITER_TEXLIVE_BIN` | 手动指定含 `latexmk` 的目录 |

### 目录结构

```text
backend/paper_writer/   # 零依赖 Python 后端 (config / workspace / server)
frontend/               # 原生 ES Module 前端 + 离线 Mozilla PDF.js v4
desktop_shell/          # 原生 Swift macOS 桌面外壳与打包脚本
examples/acl-demo/      # 内置可编译 ACL 双语示例模板
tests/                  # 后端集成测试
run.sh                  # 统一启动脚本 (macOS App / Web)
```

### 常见问题

- **找不到 `latexmk`**：先确认终端 `which latexmk` 可用，再将其所在目录（如 `/Library/TeX/texbin`）填入右上角 **设置**。
- **网页版点「选择目录」无弹窗**：浏览器安全策略限制获取本地绝对路径，直接粘贴路径即可（macOS 访达右键按住 `Option` 拷贝路径；Windows `Ctrl+Shift+C`）。
- **移除「原地关联」项目会删原文件吗？** 不会，仅删除 `library/` 内的索引文件。
- **macOS 提示无法验证开发者**：本地编译可直接打开；如跨机拷贝触发拦截，执行 `xattr -dr com.apple.quarantine PaperWriter.app`。

</details>

---

## 开发测试与协议

```bash
uv sync && uv run pytest -v
```

基于 [MIT License](LICENSE) 开源；内置离线 PDF 引擎采用 [Mozilla PDF.js](https://github.com/mozilla/pdf.js)（Apache-2.0）。
