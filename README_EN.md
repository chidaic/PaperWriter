<div align="center">

<img src="frontend/app_icon.png" width="76" height="76" alt="PaperWriter Studio">

# PaperWriter Studio

**Local-First Bilingual Academic Paper Writing, Inline AI Annotation & LaTeX Studio**  
Zero runtime dependencies · Open-sourced as both **Cross-Platform Web App** & **Native macOS App**

[简体中文](README.md) · **English**

[![Python](https://img.shields.io/badge/Python-3.9%2B_Stdlib-3776AB?style=flat-square&logo=python&logoColor=white)](#quick-start)
[![macOS](https://img.shields.io/badge/macOS-Native_Swift_App-111827?style=flat-square&logo=apple&logoColor=white)](#native-macos-app)
[![Web](https://img.shields.io/badge/Web-macOS_%7C_Linux_%7C_Windows-0F766E?style=flat-square)](#cross-platform-web-app)
[![License](https://img.shields.io/badge/License-MIT-2563EB?style=flat-square)](LICENSE)

<br>

<img src="examples/acl-demo/figures/workflow.png" width="90%" alt="PaperWriter Studio Workflow">

</div>

---

## Highlights

- **Multi-Project Library & Real Nested Categories**: Organize manuscripts under `library/`, drag-and-drop into nested folders, create new papers, or **link existing LaTeX directories in-place** (unlinking never deletes your files).
- **1:1 `@block` Bilingual Alignment**: Pair `zh/*.md` (`<!-- @block: id -->`) with `sections/*.tex` (`% @block: id`) using standard comments—100% compatible with Overleaf and LaTeX compilers, with automatic dirty-block tracking.
- **Inline Annotations & One-Click AI Sync**: Highlight phrases to attach revision notes (`studio/annotations.json`), copy a single structured prompt for Claude Code / Cursor / Codex / Antigravity, and auto-reload edits, AI `resolution_note`s, and compiled PDF on window focus.
- **Offline PDF.js + 3-Way Sync**: Bundled offline Mozilla PDF.js v4 with Retina rendering, `latexmk -synctex=1` anchors, and text-geometry fallback for smooth **Chinese ↔ LaTeX ↔ PDF** scrolling.
- **In-Paper File Tree**: Edit `main.tex`, `references.bib`, `.sty`, create paired bilingual sections, preview `figures/` images/PDFs, and reveal files in Finder / File Explorer.

---

## Quick Start

```bash
git clone https://github.com/chidaic/PaperWriter.git
cd PaperWriter
```

> Uses **Python 3.9+ standard library only** (no `pip install` or Node.js). First launch automatically copies [`examples/acl-demo`](examples/acl-demo) into `library/acl-demo`.

### Native macOS App

Requires macOS 13.0+ and Xcode Command Line Tools (`xcode-select --install`).

```bash
# Repo-linked build (auto-builds & launches PaperWriter.app)
./run.sh

# Standalone portable .app (bundle everything inside Resources; drag to /Applications)
bash desktop_shell/build_app.sh --standalone
```

### Cross-Platform Web App

```bash
# macOS / Linux (open http://127.0.0.1:8788)
./run.sh --web 8788

# Directly link a local LaTeX paper directory
./run.sh --web 8788 --project-dir /path/to/your-paper
```

```powershell
# Windows (PowerShell)
$env:PYTHONPATH = "backend"; python -m paper_writer.server --host 127.0.0.1 --port 8788
```

### LaTeX Toolchain (Optional, for One-Click Compile)

Install any TeX distribution with `latexmk` ([MacTeX](https://www.tug.org/mactex/), [TinyTeX](https://yihui.org/tinytex/), [TeX Live](https://www.tug.org/texlive/), or [MiKTeX](https://miktex.org/)). Common TeX paths are auto-detected or configurable in **Settings**.

---

## Workflow in 4 Steps

1. **Add a Paper**: Open **Projects → `+ 项目`** to link an existing local LaTeX folder in-place, copy it into `library/`, or scaffold a new bilingual paper.
2. **Align with `@block`**: Mark matching blocks via `% @block: <id>` in `sections/*.tex` and `<!-- @block: <id> -->` in `zh/*.md`.
3. **Annotate & Sync with AI**: Edit Chinese cards directly or highlight text to add annotations → click **Copy AI Sync Prompt** → paste into your AI coding assistant → switch back to auto-reload updated text, `resolution_note`s, and PDF.
4. **Preview & Navigate**: Switch among **Chinese + PDF**, **Chinese + LaTeX**, and **3-Pane** views; toggle 3-way sync anytime; browse and preview `figures/` via the **File Tree** tab.

---

## Shortcuts

| Shortcut | Action |
| --- | --- |
| `Cmd/Ctrl + S` | Save all unsaved editors |
| `Cmd/Ctrl + Enter` | Compile PDF via `latexmk -synctex=1` |
| `Cmd/Ctrl + R` | Force reload files, annotations, and PDF from disk |
| `Cmd + O` (macOS App) | Open native folder picker to link a paper |
| `Esc` | Close active modal |

---

## Development & License

```bash
uv sync && uv run pytest -v
```

Released under the [MIT License](LICENSE). Embedded offline viewer powered by [Mozilla PDF.js](https://github.com/mozilla/pdf.js) (Apache-2.0).
