<p align="center">
  <img src="frontend/app_icon.png" width="96" height="96" alt="PaperWriter Studio Icon">
</p>

<h1 align="center">PaperWriter Studio</h1>

<p align="center">
  <strong>Local-First Bilingual Academic Paper Writing, Inline AI Annotation &amp; One-Click LaTeX Studio</strong><br>
  Open-sourced as both a <strong>Cross-Platform Web App</strong> and a <strong>Native macOS Desktop App (Swift + WKWebView)</strong>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <strong>English</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.9%2B_(Zero_Runtime_Deps)-3776AB?logo=python&logoColor=white" alt="Python 3.9+">
  <img src="https://img.shields.io/badge/Web-macOS_%7C_Linux_%7C_Windows-0F766E" alt="Cross-platform Web">
  <img src="https://img.shields.io/badge/macOS-Native_Swift_App_(13.0%2B)-000000?logo=apple&logoColor=white" alt="macOS Native App">
  <img src="https://img.shields.io/badge/PDF-Offline_PDF.js_%2B_SyncTeX-2563EB" alt="Offline PDF.js">
  <img src="https://img.shields.io/badge/License-MIT-green" alt="MIT License">
</p>

---

## Overview

**PaperWriter Studio** is a local, privacy-preserving academic writing workbench designed for researchers who draft ideas in Chinese (or native notes) while maintaining English LaTeX manuscripts for venues like ACL, EMNLP, NeurIPS, ICML, and CVPR.

It runs **100% locally with zero third-party Python runtime dependencies**, keeping unpublished papers strictly on your machine while bridging your manuscript with any AI coding assistant (Claude Code, Cursor, Codex, Antigravity, Gemini CLI, etc.).

<p align="center">
  <img src="examples/acl-demo/figures/workflow.png" width="88%" alt="PaperWriter Studio Workflow">
</p>

### Key Features

- **Multi-Project Library & Real Nested Folder Categories**: Organize papers under `library/` into nested categories (e.g., `ACL 2026/Agents`), drag-and-drop project cards to categorize, create new bilingual papers from scratch, or **link existing local LaTeX directories in-place** (unlinking never deletes your original files).
- **1:1 `@block` Bilingual Alignment**: Pair `zh/*.md` (`<!-- @block: id -->`) with `sections/*.tex` (`% @block: id`) paragraph-by-paragraph. Edits in Chinese are automatically diffed against a sync baseline and flagged as pending English sync.
- **Inline Highlight Annotations & One-Click AI Sync Prompt**: Highlight any phrase inside a paragraph to attach structured revision comments (`studio/annotations.json`). Click **Copy AI Sync Prompt** to package the project path, open annotations, and dirty blocks into a single instruction for your AI coding assistant. Returning focus to the window automatically reloads disk edits, AI `resolution_note` explanations, and the newly compiled PDF.
- **Offline PDF.js Rendering & 3-Way Synchronized Scrolling**: Bundled offline Mozilla PDF.js v4 with Retina HiDPI rendering, selectable text layer, and HTTP byte-range streaming. Combines `latexmk -synctex=1` anchors with browser-side text-geometry fallback for smooth **Chinese ↔ LaTeX ↔ PDF** sync.
- **Full In-Project File Tree Explorer**: Browse and edit `main.tex`, `references.bib`, `.sty`, `sections/`, `zh/`, and `figures/`, create paired bilingual sections with one click, preview figure images/PDFs in a high-res modal, drag-and-drop files, and reveal files in Finder / File Explorer.
- **Both Web & Native macOS App Included**: Runs in any modern browser on macOS/Linux/Windows, or as a native Swift + `WKWebView` macOS desktop app (`PaperWriter.app`).

---

## Quick Start

```bash
git clone https://github.com/chidaic/PaperWriter.git
cd PaperWriter
```

### Option 1: Cross-Platform Web Version (macOS / Linux / Windows)

**macOS / Linux:**
```bash
./run.sh --web 8788
# Open http://127.0.0.1:8788 in your browser
```

**Windows (PowerShell):**
```powershell
$env:PYTHONPATH = "backend"
python -m paper_writer.server --host 127.0.0.1 --port 8788
```

**Custom Options:**
```bash
PYTHONPATH=backend python3 -m paper_writer.server \
  --host 127.0.0.1 \
  --port 8788 \
  --project-dir /path/to/your-latex-paper \
  --library-dir /path/to/your-library
```

### Option 2: Native macOS Desktop App (`PaperWriter.app`)

Requires macOS 13.0+ and Xcode Command Line Tools (`xcode-select --install`).

**Repo-linked build (auto-builds & launches):**
```bash
./run.sh
```
Or build explicitly:
```bash
bash desktop_shell/build_app.sh
open PaperWriter.app
```

**Standalone portable `.app` (drag into `/Applications`):**
```bash
bash desktop_shell/build_app.sh --standalone
```
Standalone bundles embed `backend/`, `frontend/`, and `examples/` inside `Contents/Resources/` and store user data in `~/Library/Application Support/PaperWriter/` (logs in `~/Library/Logs/PaperWriter.log`).

### LaTeX Toolchain Setup (Optional, for One-Click PDF Compile)

Install any TeX distribution providing `latexmk` and `pdflatex` (e.g., [MacTeX](https://www.tug.org/mactex/), [TeX Live](https://www.tug.org/texlive/), [TinyTeX](https://yihui.org/tinytex/), or [MiKTeX](https://miktex.org/)). PaperWriter auto-detects common TeX paths (`/Library/TeX/texbin`, `~/texlive/*/bin/*`, `/usr/local/texlive/*/bin/*`, `PATH`), or you can set a custom directory in the top-right **Settings** modal.

---

## Usage Guide

1. **Built-in ACL Starter Demo**: On first launch with an empty `library/`, PaperWriter automatically copies [`examples/acl-demo/`](examples/acl-demo) into `library/acl-demo/` so you can immediately explore a two-column ACL-style paper with 7 aligned sections, example annotations, a workflow diagram, and a precompiled PDF without modifying git-tracked files.
2. **Add Your Own Paper**: Open the **Projects** tab in the left sidebar → click **`+ 项目`** → either link an existing local LaTeX directory in-place (safe: unlinking never touches your files), copy it into `library/`, or scaffold a brand-new bilingual paper.
3. **`@block` Alignment Convention**:
   - In `sections/<sec>.tex`, mark paragraphs with `% @block: <id>`.
   - In `zh/<sec>.md`, mark matching blocks with `<!-- @block: <id> -->`.
   - Standard LaTeX compilers ignore `%` comments and Markdown renderers ignore HTML comments, so your source remains 100% compatible with Overleaf and venue submission systems.
4. **Edit, Annotate & Sync with AI**:
   - Switch freely among **Chinese + PDF**, **Chinese + LaTeX**, and **3-Pane** layouts.
   - Edit Chinese blocks directly (flagged as dirty) or highlight phrases and click **`+ 批注`** to leave targeted revision notes.
   - Click **Copy AI Sync Prompt** in the top bar and paste into Claude Code / Cursor / Codex / Antigravity / Gemini CLI. Once the AI updates your files, compiles `main.pdf`, and writes `resolution_note` back to `studio/annotations.json`, switch back to PaperWriter to auto-reload everything from disk.
5. **Shortcuts**: `Cmd/Ctrl + S` (Save all), `Cmd/Ctrl + Enter` (Compile PDF), `Cmd/Ctrl + R` (Reload from disk), `Cmd + O` (macOS native folder picker), `Esc` (Close modal).

---

## Development & Testing

```bash
uv sync
uv run pytest -v
```

---

## License & Third-Party Notices

- Released under the [MIT License](LICENSE).
- Embedded offline PDF viewer uses [Mozilla PDF.js](https://github.com/mozilla/pdf.js) under the Apache License 2.0.
