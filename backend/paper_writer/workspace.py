"""Multi-project library, nested filesystem categories, dynamic section discovery, and per-project file tree manager."""
from __future__ import annotations

import datetime
import json
import re
import shutil
import subprocess
import sys
import threading
import uuid
from pathlib import Path
from typing import Any

from .config import DEFAULT_DEMO_DIR, get_library_dir, load_settings

_STATE_LOCK = threading.RLock()

KNOWN_SECTION_META: dict[str, tuple[str, str]] = {
    "abstract": ("Abstract", "摘要 (Abstract)"),
    "introduction": ("Introduction", "引言 (Introduction)"),
    "background": ("Background", "背景 (Background)"),
    "preliminaries": ("Preliminaries", "预备知识 (Preliminaries)"),
    "data_construction": ("Data Construction", "数据构建 (Data Construction)"),
    "dataset": ("Dataset", "数据集 (Dataset)"),
    "method": ("Method", "方法 (Method)"),
    "methodology": ("Methodology", "方法 (Methodology)"),
    "approach": ("Approach", "方法 (Approach)"),
    "experiments": ("Experiments", "实验 (Experiments)"),
    "evaluation": ("Evaluation", "评测 (Evaluation)"),
    "results": ("Results", "实验结果 (Results)"),
    "analysis": ("Analysis", "分析 (Analysis)"),
    "discussion": ("Discussion", "讨论 (Discussion)"),
    "related_work": ("Related Work", "相关工作 (Related Work)"),
    "conclusion": ("Conclusion", "结论 (Conclusion)"),
    "limitations": ("Limitations", "局限性 (Limitations)"),
    "ethics": ("Ethical Considerations", "伦理声明 (Ethics)"),
    "appendix": ("Appendix", "附录 (Appendix)"),
}

TEXT_EXTENSIONS = {
    ".tex", ".md", ".bib", ".sty", ".cls", ".bst", ".json", ".txt",
    ".yaml", ".yml", ".toml", ".py", ".sh", ".csv", ".tsv", ".log",
    ".cfg", ".ini", ".gitignore", ".html", ".css", ".js", ".xml", ".svg",
}
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp"}
HIDDEN_TREE_DIRS = {".git", "__pycache__", ".pytest_cache", "node_modules", ".venv"}
DEFAULT_IGNORED_BUILD_DIRS = {"build", "_minted-main"}

TEX_INPUT_RE = re.compile(r"\\(?:input|include)\{([^}]+)\}")
TEX_TITLE_RE = re.compile(r"\\title\{([\s\S]*?)\}")
TEX_SECTION_RE = re.compile(r"\\section\*?\{([^}]+)\}")
ZH_HEADING_RE = re.compile(r"^\s*#{1,4}\s+(.+?)\s*$", re.MULTILINE)
TEX_BLOCK_MARKER_RE = re.compile(r"^\s*%\s*@block:\s*[A-Za-z0-9_.-]+\s*$", re.MULTILINE)


def now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).astimezone().isoformat(timespec="seconds")


def slugify(name: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9\u4e00-\u9fff]+", "-", name.strip().lower())
    s = re.sub(r"-{2,}", "-", s).strip("-")
    if not s:
        s = "paper"
    return s[:64].strip("-") or "paper"


def _load_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def _save_json_atomic(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def normalize_category_path(category: str | None) -> str:
    """Normalize a relative category folder path under `library/` (supports nested paths like 'ACL 2026/Agents')."""
    if not category:
        return ""
    raw = str(category).replace("\\", "/").strip().strip("/")
    if not raw:
        return ""
    parts: list[str] = []
    for seg in raw.split("/"):
        s = seg.strip()
        if not s or s in (".", "..") or s.startswith("."):
            raise ValueError(f"非法的分类名称: {category}")
        if any(ch in s for ch in (":", "*", "?", '"', "<", ">", "|")):
            raise ValueError(f"分类名称包含不支持的字符: {s}")
        parts.append(s)
    return "/".join(parts)


def normalize_rel_path(rel_path: str | None, allow_empty: bool = False) -> str:
    """Normalize a relative path inside a paper project directory, blocking traversal."""
    if not rel_path:
        if allow_empty:
            return ""
        raise ValueError("路径不能为空")
    raw = str(rel_path).replace("\\", "/").strip().strip("/")
    if not raw:
        if allow_empty:
            return ""
        raise ValueError("路径不能为空")
    parts: list[str] = []
    for seg in raw.split("/"):
        s = seg.strip()
        if not s or s in (".", ".."):
            raise ValueError(f"非法路径片段: {rel_path}")
        if any(ch in s for ch in (":", "*", "?", '"', "<", ">", "|")):
            raise ValueError(f"文件名包含不支持的字符: {s}")
        parts.append(s)
    return "/".join(parts)


def _is_project_entry_dir(path: Path) -> bool:
    return path.is_dir() and (
        (path / "meta.json").exists()
        or (path / "main.tex").exists()
        or ((path / "sections").is_dir() and (path / "zh").is_dir())
    )


def _resolve_category_dir(lib: Path, category: str | None) -> Path:
    lib_res = lib.resolve()
    norm = normalize_category_path(category)
    if not norm:
        return lib_res
    target = (lib_res / norm).resolve()
    try:
        target.relative_to(lib_res)
    except ValueError as exc:
        raise ValueError(f"非法的分类路径: {category}") from exc
    return target


def _iter_project_entry_dirs(lib: Path) -> list[Path]:
    lib_res = lib.resolve()
    if not lib_res.exists():
        return []
    found: list[Path] = []

    def _walk(folder: Path) -> None:
        for entry in sorted(folder.iterdir(), key=lambda p: p.name.lower()):
            if not entry.is_dir() or entry.name.startswith("."):
                continue
            if _is_project_entry_dir(entry):
                found.append(entry)
            else:
                _walk(entry)

    _walk(lib_res)
    return found


def _entry_category(lib: Path, entry_dir: Path) -> str:
    lib_res = lib.resolve()
    parent = entry_dir.resolve().parent
    if parent == lib_res:
        return ""
    try:
        return parent.relative_to(lib_res).as_posix()
    except ValueError:
        return ""


def _unique_project_id(lib: Path, base_slug: str) -> str:
    existing = {p.name for p in _iter_project_entry_dirs(lib)}
    pid = base_slug
    counter = 2
    while pid in existing:
        pid = f"{base_slug}-{counter}"
        counter += 1
    return pid


def _extract_tex_title(paper_dir: Path, main_tex: str = "main.tex") -> str:
    main_path = paper_dir / main_tex
    if not main_path.exists():
        return ""
    try:
        raw = main_path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return ""
    m = TEX_TITLE_RE.search(raw)
    if not m:
        return ""
    title = m.group(1)
    title = re.sub(r"\\\\", " ", title)
    title = re.sub(r"\\[a-zA-Z]+\{([^}]*)\}", r"\1", title)
    title = re.sub(r"\s+", " ", title).strip()
    return title


def _detect_main_tex(paper_dir: Path, preferred: str = "main.tex") -> str:
    if preferred and (paper_dir / preferred).exists():
        return preferred
    if (paper_dir / "main.tex").exists():
        return "main.tex"
    if paper_dir.exists():
        for p in sorted(paper_dir.glob("*.tex")):
            try:
                txt = p.read_text(encoding="utf-8", errors="replace")[:2000]
                if "\\documentclass" in txt:
                    return p.name
            except Exception:
                continue
        tex_files = sorted(paper_dir.glob("*.tex"))
        if tex_files:
            return tex_files[0].name
    return "main.tex"


def resolve_project_entry_dir(project_id: str, library_dir: Path | None = None) -> Path:
    safe_id = Path(project_id).name
    if safe_id != project_id or not safe_id or safe_id in (".", ".."):
        raise ValueError(f"非法的项目 ID: {project_id}")
    lib = (library_dir or get_library_dir()).resolve()
    direct = lib / safe_id
    if _is_project_entry_dir(direct):
        return direct
    for p in _iter_project_entry_dirs(lib):
        if p.name == safe_id:
            return p
    raise FileNotFoundError(f"未找到项目: {project_id}")


def resolve_project_source_dir(entry_dir: Path) -> tuple[Path, dict[str, Any]]:
    meta = _load_json(entry_dir / "meta.json", {})
    mode = meta.get("mode") or ("linked" if meta.get("source_dir") else "managed")
    if mode == "linked" and meta.get("source_dir"):
        src = Path(str(meta["source_dir"])).expanduser().resolve()
    else:
        src = entry_dir.resolve()
        mode = "managed"
    meta["mode"] = mode
    return src, meta


def ensure_default_project(library_dir: Path | None = None, seed_acl_dir: Path | None = None) -> str | None:
    """On first run with an empty library, link a configured project dir or copy the bundled ACL demo template."""
    with _STATE_LOCK:
        lib = (library_dir or get_library_dir()).resolve()
        lib.mkdir(parents=True, exist_ok=True)
        existing = _iter_project_entry_dirs(lib)
        if existing:
            return existing[0].name

        settings = load_settings()
        raw_cfg_dir = str(settings.get("acl_dir") or "").strip()
        candidate = seed_acl_dir or (Path(raw_cfg_dir).expanduser() if raw_cfg_dir else None)
        if candidate and candidate.is_dir() and ((candidate / "main.tex").exists() or (candidate / "sections").is_dir()):
            resolved = candidate.resolve()
            title = _extract_tex_title(resolved) or resolved.name
            subtitle = "LaTeX 双语工作台"
            slug = slugify(resolved.name)
            entry_dir = lib / slug
            entry_dir.mkdir(parents=True, exist_ok=True)
            ts = now_iso()
            meta = {
                "id": slug,
                "title": title,
                "paper_title": title,
                "subtitle": subtitle,
                "mode": "linked",
                "source_dir": str(resolved),
                "main_tex": _detect_main_tex(resolved),
                "created_at": ts,
                "updated_at": ts,
            }
            _save_json_atomic(entry_dir / "meta.json", meta)
            return slug

        if DEFAULT_DEMO_DIR.is_dir() and (DEFAULT_DEMO_DIR / "main.tex").exists():
            slug = _unique_project_id(lib, "acl-demo")
            entry_dir = lib / slug
            shutil.copytree(DEFAULT_DEMO_DIR, entry_dir)
            main_tex = _detect_main_tex(entry_dir)
            paper_title = _extract_tex_title(entry_dir, main_tex) or "ACL Bilingual Demo"
            ts = now_iso()
            meta = {
                "id": slug,
                "title": "ACL 示例模板",
                "paper_title": paper_title,
                "subtitle": "ACL 双语示例工作台",
                "mode": "managed",
                "main_tex": main_tex,
                "created_at": ts,
                "updated_at": ts,
            }
            _save_json_atomic(entry_dir / "meta.json", meta)
            return slug

        return None


def _project_summary(lib: Path, entry_dir: Path) -> dict[str, Any]:
    source_dir, meta = resolve_project_source_dir(entry_dir)
    exists = source_dir.is_dir()
    main_tex = meta.get("main_tex") or (_detect_main_tex(source_dir) if exists else "main.tex")
    ann_path = source_dir / "studio" / "annotations.json"
    ann_state = _load_json(ann_path, {}) if exists else {}
    anns = ann_state.get("annotations", []) if isinstance(ann_state, dict) else []
    dirty = ann_state.get("dirty_blocks", {}) if isinstance(ann_state, dict) else {}
    open_anns = sum(1 for a in anns if a.get("status") != "resolved")

    pdf_name = Path(main_tex).with_suffix(".pdf").name
    pdf_path = source_dir / pdf_name
    if not pdf_path.exists():
        pdf_path = source_dir / "main.pdf"
    has_pdf = exists and pdf_path.exists()
    pages = None
    log_path = source_dir / "build" / Path(main_tex).with_suffix(".log").name
    if not log_path.exists():
        log_path = source_dir / "build" / "main.log"
    if exists and log_path.exists():
        try:
            m = re.search(r"Output written on .*?\((\d+)\s+page", log_path.read_text(encoding="utf-8", errors="replace"))
            if m:
                pages = int(m.group(1))
        except Exception:
            pass

    sections = discover_sections(source_dir, main_tex) if exists else []
    return {
        "id": entry_dir.name,
        "title": meta.get("title") or (_extract_tex_title(source_dir, main_tex) if exists else "") or entry_dir.name,
        "paper_title": meta.get("paper_title") or meta.get("title") or entry_dir.name,
        "subtitle": meta.get("subtitle") or "LaTeX 双语工作台",
        "category": _entry_category(lib, entry_dir),
        "mode": meta.get("mode", "managed"),
        "source_dir": str(source_dir),
        "entry_dir": str(entry_dir),
        "exists": exists,
        "main_tex": main_tex,
        "section_count": len(sections),
        "annotation_count": len(anns),
        "open_annotation_count": open_anns,
        "dirty_count": len(dirty) if isinstance(dirty, dict) else 0,
        "has_pdf": has_pdf,
        "pages": pages,
        "created_at": meta.get("created_at") or "",
        "updated_at": meta.get("updated_at") or "",
    }


# ---- Category Management (Real Nested Filesystem Folders under library/) ----

def list_categories(library_dir: Path | None = None) -> list[dict[str, Any]]:
    lib = (library_dir or get_library_dir()).resolve()
    if not lib.exists():
        return []
    cats: list[dict[str, Any]] = []

    def _walk(folder: Path) -> int:
        total_projects = 0
        for entry in sorted(folder.iterdir(), key=lambda p: p.name.lower()):
            if not entry.is_dir() or entry.name.startswith("."):
                continue
            if _is_project_entry_dir(entry):
                total_projects += 1
            else:
                rel = entry.relative_to(lib).as_posix()
                direct = sum(1 for c in entry.iterdir() if c.is_dir() and _is_project_entry_dir(c))
                idx = len(cats)
                cats.append({
                    "path": rel,
                    "name": entry.name,
                    "parent": entry.parent.relative_to(lib).as_posix() if entry.parent != lib else "",
                    "depth": rel.count("/"),
                    "direct_count": direct,
                    "total_count": 0,
                })
                sub_total = _walk(entry)
                cats[idx]["total_count"] = sub_total
                total_projects += sub_total
        return total_projects

    _walk(lib)
    return cats


def create_category(category: str, library_dir: Path | None = None) -> dict[str, Any]:
    with _STATE_LOCK:
        lib = (library_dir or get_library_dir()).resolve()
        norm = normalize_category_path(category)
        if not norm:
            raise ValueError("分类名称不能为空")
        target = _resolve_category_dir(lib, norm)
        if _is_project_entry_dir(target):
            raise ValueError("该路径已是一个论文项目目录，无法创建同名分类")
        target.mkdir(parents=True, exist_ok=True)
        return {"ok": True, "path": norm, "categories": list_categories(lib)}


def rename_category(old_path: str, new_path: str, library_dir: Path | None = None) -> dict[str, Any]:
    with _STATE_LOCK:
        lib = (library_dir or get_library_dir()).resolve()
        old_norm = normalize_category_path(old_path)
        new_norm = normalize_category_path(new_path)
        if not old_norm or not new_norm:
            raise ValueError("分类路径不能为空")
        src = _resolve_category_dir(lib, old_norm)
        dst = _resolve_category_dir(lib, new_norm)
        if not src.exists() or _is_project_entry_dir(src):
            raise FileNotFoundError(f"分类不存在: {old_norm}")
        if dst.exists():
            raise ValueError(f"目标分类已存在: {new_norm}")
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(src), str(dst))
        return {"ok": True, "path": new_norm, "categories": list_categories(lib)}


def delete_category(category: str, library_dir: Path | None = None) -> dict[str, Any]:
    """Delete a category folder, safely moving any project entries inside back to uncategorized root."""
    with _STATE_LOCK:
        lib = (library_dir or get_library_dir()).resolve()
        norm = normalize_category_path(category)
        if not norm:
            raise ValueError("不能删除根目录")
        target = _resolve_category_dir(lib, norm)
        if not target.exists() or _is_project_entry_dir(target):
            raise FileNotFoundError(f"分类不存在: {norm}")
        for pdir in _iter_project_entry_dirs(target):
            dest = lib / pdir.name
            if dest.exists():
                dest = lib / f"{pdir.name}-{uuid.uuid4().hex[:4]}"
            shutil.move(str(pdir), str(dest))
        shutil.rmtree(target)
        return {"ok": True, "categories": list_categories(lib)}


# ---- Project CRUD ----

def list_projects(library_dir: Path | None = None) -> list[dict[str, Any]]:
    lib = (library_dir or get_library_dir()).resolve()
    entries = sorted(_iter_project_entry_dirs(lib), key=lambda p: p.stat().st_mtime, reverse=True)
    return [_project_summary(lib, e) for e in entries]


def _scaffold_bilingual_paper(project_dir: Path, title: str, subtitle: str) -> None:
    (project_dir / "sections").mkdir(parents=True, exist_ok=True)
    (project_dir / "zh").mkdir(parents=True, exist_ok=True)
    (project_dir / "figures").mkdir(parents=True, exist_ok=True)
    (project_dir / "studio").mkdir(parents=True, exist_ok=True)

    safe_tex_title = title.replace("&", "\\&").replace("_", "\\_")
    (project_dir / "main.tex").write_text(
        f"""\\documentclass[11pt]{{article}}
\\usepackage[utf8]{{inputenc}}
\\usepackage[T1]{{fontenc}}
\\usepackage{{amsmath,amssymb,graphicx,booktabs}}
\\usepackage[margin=1in]{{geometry}}
\\graphicspath{{{{figures/}}}}

\\title{{{safe_tex_title}}}
\\author{{Anonymous Authors}}
\\date{{}}

\\begin{{document}}
\\maketitle

\\input{{sections/abstract}}
\\input{{sections/introduction}}
\\input{{sections/method}}
\\input{{sections/experiments}}
\\input{{sections/conclusion}}

\\bibliographystyle{{plain}}
\\bibliography{{references}}

\\end{{document}}
""",
        encoding="utf-8",
    )

    (project_dir / "references.bib").write_text(
        """@article{example2026,
  title={An Example Reference},
  author={Author, First and Author, Second},
  journal={arXiv preprint arXiv:2601.00001},
  year={2026}
}
""",
        encoding="utf-8",
    )

    starter_sections = [
        (
            "abstract",
            "% @block: abs-body\n\\begin{abstract}\nWrite your abstract here.\n\\end{abstract}\n",
            "<!-- @block: abs-body -->\n在这里撰写论文摘要。\n",
        ),
        (
            "introduction",
            "% @block: intro-title\n\\section{Introduction}\n\n% @block: intro-p1\nIntroduce the problem, motivation, and key contributions here.\n",
            "<!-- @block: intro-title -->\n### 1 Introduction\n\n<!-- @block: intro-p1 -->\n在这里撰写引言，说明研究背景、核心痛点与主要贡献。\n",
        ),
        (
            "method",
            "% @block: method-title\n\\section{Method}\n\n% @block: method-p1\nDescribe your proposed framework and formulation here.\n",
            "<!-- @block: method-title -->\n### 2 Method\n\n<!-- @block: method-p1 -->\n在这里撰写方法框架、形式化定义与核心算法设计。\n",
        ),
        (
            "experiments",
            "% @block: exp-title\n\\section{Experiments}\n\n% @block: exp-p1\nPresent experimental setup, baselines, and main findings here.\n",
            "<!-- @block: exp-title -->\n### 3 Experiments\n\n<!-- @block: exp-p1 -->\n在这里撰写实验设置、基线对比、消融实验与结果分析。\n",
        ),
        (
            "conclusion",
            "% @block: conc-title\n\\section{Conclusion}\n\n% @block: conc-p1\nSummarize the paper and outline future directions.\n",
            "<!-- @block: conc-title -->\n### 4 Conclusion\n\n<!-- @block: conc-p1 -->\n在这里总结全文工作与未来展望。\n",
        ),
    ]
    for sec_id, tex_txt, zh_txt in starter_sections:
        (project_dir / "sections" / f"{sec_id}.tex").write_text(tex_txt, encoding="utf-8")
        (project_dir / "zh" / f"{sec_id}.md").write_text(zh_txt, encoding="utf-8")


def create_new_project(
    title: str,
    subtitle: str = "LaTeX 双语工作台",
    category: str = "",
    library_dir: Path | None = None,
) -> dict[str, Any]:
    with _STATE_LOCK:
        clean_title = title.strip()
        if not clean_title:
            raise ValueError("论文项目名称不能为空")
        lib = (library_dir or get_library_dir()).resolve()
        pid = _unique_project_id(lib, slugify(clean_title))
        dest_parent = _resolve_category_dir(lib, category)
        dest_parent.mkdir(parents=True, exist_ok=True)
        entry_dir = dest_parent / pid
        entry_dir.mkdir(parents=True, exist_ok=True)

        _scaffold_bilingual_paper(entry_dir, clean_title, subtitle.strip() or "LaTeX 双语工作台")
        ts = now_iso()
        meta = {
            "id": pid,
            "title": clean_title,
            "paper_title": clean_title,
            "subtitle": subtitle.strip() or "LaTeX 双语工作台",
            "mode": "managed",
            "main_tex": "main.tex",
            "created_at": ts,
            "updated_at": ts,
        }
        _save_json_atomic(entry_dir / "meta.json", meta)
        return _project_summary(lib, entry_dir)


def link_or_import_project(
    source_path: str,
    title: str = "",
    subtitle: str = "LaTeX 双语工作台",
    category: str = "",
    copy_files: bool = False,
    library_dir: Path | None = None,
) -> dict[str, Any]:
    with _STATE_LOCK:
        src = Path(source_path).expanduser().resolve()
        if not src.is_dir():
            raise FileNotFoundError(f"目录不存在: {src}")
        lib = (library_dir or get_library_dir()).resolve()

        # If linking and already linked to this exact source_dir, return existing project
        if not copy_files:
            for existing in _iter_project_entry_dirs(lib):
                esrc, _ = resolve_project_source_dir(existing)
                if esrc == src:
                    return _project_summary(lib, existing)

        main_tex = _detect_main_tex(src)
        detected_title = _extract_tex_title(src, main_tex)
        clean_title = title.strip() or detected_title or src.name
        pid = _unique_project_id(lib, slugify(title.strip() or src.name))
        dest_parent = _resolve_category_dir(lib, category)
        dest_parent.mkdir(parents=True, exist_ok=True)
        entry_dir = dest_parent / pid

        ts = now_iso()
        if copy_files:
            shutil.copytree(src, entry_dir)
            meta = {
                "id": pid,
                "title": clean_title,
                "paper_title": detected_title or clean_title,
                "subtitle": subtitle.strip() or "LaTeX 双语工作台",
                "mode": "managed",
                "main_tex": main_tex,
                "created_at": ts,
                "updated_at": ts,
            }
            _save_json_atomic(entry_dir / "meta.json", meta)
        else:
            entry_dir.mkdir(parents=True, exist_ok=True)
            meta = {
                "id": pid,
                "title": clean_title,
                "paper_title": detected_title or clean_title,
                "subtitle": subtitle.strip() or "LaTeX 双语工作台",
                "mode": "linked",
                "source_dir": str(src),
                "main_tex": main_tex,
                "created_at": ts,
                "updated_at": ts,
            }
            _save_json_atomic(entry_dir / "meta.json", meta)

        return _project_summary(lib, entry_dir)


def update_project_meta(
    project_id: str,
    title: str | None = None,
    subtitle: str | None = None,
    main_tex: str | None = None,
    library_dir: Path | None = None,
) -> dict[str, Any]:
    with _STATE_LOCK:
        lib = (library_dir or get_library_dir()).resolve()
        entry_dir = resolve_project_entry_dir(project_id, lib)
        _, meta = resolve_project_source_dir(entry_dir)
        if title is not None and title.strip():
            meta["title"] = title.strip()
        if subtitle is not None:
            meta["subtitle"] = subtitle.strip() or "LaTeX 双语工作台"
        if main_tex is not None and main_tex.strip():
            meta["main_tex"] = main_tex.strip()
        meta["updated_at"] = now_iso()
        _save_json_atomic(entry_dir / "meta.json", meta)
        return _project_summary(lib, entry_dir)


def move_project(project_id: str, target_category: str = "", library_dir: Path | None = None) -> dict[str, Any]:
    with _STATE_LOCK:
        lib = (library_dir or get_library_dir()).resolve()
        src = resolve_project_entry_dir(project_id, lib).resolve()
        dest_parent = _resolve_category_dir(lib, target_category)
        dest_parent.mkdir(parents=True, exist_ok=True)
        dest = (dest_parent / src.name).resolve()
        if src != dest:
            if dest.exists():
                raise ValueError(f"目标分类中已存在同名项目目录: {src.name}")
            shutil.move(str(src), str(dest))
        return _project_summary(lib, dest)


def delete_project(project_id: str, library_dir: Path | None = None) -> dict[str, Any]:
    """Delete a managed project directory, or safely unlink a linked project without deleting its source_dir."""
    with _STATE_LOCK:
        lib = (library_dir or get_library_dir()).resolve()
        entry_dir = resolve_project_entry_dir(project_id, lib)
        _, meta = resolve_project_source_dir(entry_dir)
        mode = meta.get("mode", "managed")
        shutil.rmtree(entry_dir)
        return {"ok": True, "id": project_id, "mode": mode}


# ---- Dynamic Section Discovery (1:1 Bilingual Sections) ----

def _friendly_section_labels(sec_id: str, tex_path: Path, zh_path: Path) -> tuple[str, str]:
    zh_heading = ""
    if zh_path.exists():
        try:
            m = ZH_HEADING_RE.search(zh_path.read_text(encoding="utf-8", errors="replace"))
            if m:
                zh_heading = m.group(1).strip()
        except Exception:
            pass

    tex_heading = ""
    if tex_path.exists():
        try:
            m = TEX_SECTION_RE.search(tex_path.read_text(encoding="utf-8", errors="replace"))
            if m:
                tex_heading = re.sub(r"\\[a-zA-Z]+\{([^}]*)\}", r"\1", m.group(1)).strip()
        except Exception:
            pass

    if sec_id in KNOWN_SECTION_META:
        en_def, zh_def = KNOWN_SECTION_META[sec_id]
        en_label = tex_heading or en_def
        zh_label = zh_heading or zh_def
        return en_label, zh_label

    fallback = sec_id.replace("_", " ").replace("-", " ").title()
    en_label = tex_heading or fallback
    zh_label = zh_heading or en_label
    return en_label, zh_label


def _is_section_tex(tex_path: Path, zh_path: Path) -> bool:
    if zh_path.exists():
        return True
    if not tex_path.exists():
        return False
    try:
        txt = tex_path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return False
    return bool(
        TEX_BLOCK_MARKER_RE.search(txt)
        or "\\section" in txt
        or "\\begin{abstract}" in txt
        or "\\chapter" in txt
    )


def discover_sections(paper_dir: Path, main_tex: str = "main.tex") -> list[dict[str, str]]:
    """Dynamically discover 1:1 bilingual sections from main.tex + sections/*.tex + zh/*.md."""
    if not paper_dir.is_dir():
        return []

    ordered_entries: list[tuple[str, str, str]] = []  # (sec_id, tex_rel, zh_rel)
    seen_ids: set[str] = set()

    main_path = paper_dir / main_tex
    if main_path.exists():
        try:
            raw_main = main_path.read_text(encoding="utf-8", errors="replace")
            # Strip % comments line by line
            uncommented = "\n".join(re.sub(r"(?<!\\)%.*$", "", ln) for ln in raw_main.splitlines())
            for match in TEX_INPUT_RE.finditer(uncommented):
                inc = match.group(1).strip()
                if not inc:
                    continue
                tex_rel = inc if inc.endswith(".tex") else f"{inc}.tex"
                tex_path = paper_dir / tex_rel
                stem = Path(tex_rel).stem
                zh_rel = f"zh/{stem}.md"
                zh_path = paper_dir / zh_rel
                if not _is_section_tex(tex_path, zh_path):
                    continue
                if stem not in seen_ids:
                    seen_ids.add(stem)
                    ordered_entries.append((stem, tex_rel, zh_rel))
        except Exception:
            pass

    # Also include any additional sections/*.tex or zh/*.md not listed in main.tex
    sec_dir = paper_dir / "sections"
    zh_dir = paper_dir / "zh"
    if sec_dir.is_dir():
        for p in sorted(sec_dir.glob("*.tex"), key=lambda x: x.name.lower()):
            stem = p.stem
            if stem in seen_ids:
                continue
            zh_rel = f"zh/{stem}.md"
            if _is_section_tex(p, paper_dir / zh_rel):
                seen_ids.add(stem)
                ordered_entries.append((stem, f"sections/{p.name}", zh_rel))
    if zh_dir.is_dir():
        for p in sorted(zh_dir.glob("*.md"), key=lambda x: x.name.lower()):
            stem = p.stem
            if stem in seen_ids:
                continue
            seen_ids.add(stem)
            ordered_entries.append((stem, f"sections/{stem}.tex", f"zh/{p.name}"))

    result: list[dict[str, str]] = []
    for sec_id, tex_rel, zh_rel in ordered_entries:
        en_lbl, zh_lbl = _friendly_section_labels(sec_id, paper_dir / tex_rel, paper_dir / zh_rel)
        result.append({
            "id": sec_id,
            "label": en_lbl,
            "zh_label": zh_lbl,
            "tex": tex_rel,
            "zh": zh_rel,
        })
    return result


# ---- Per-Project Real Filesystem Tree & File Operations ----

def _resolve_in_project(paper_dir: Path, rel_path: str, allow_root: bool = False) -> Path:
    root = paper_dir.resolve()
    norm = normalize_rel_path(rel_path, allow_empty=allow_root)
    target = (root / norm).resolve() if norm else root
    try:
        target.relative_to(root)
    except ValueError as exc:
        raise ValueError(f"路径越界: {rel_path}") from exc
    return target


def _is_text_file(path: Path) -> bool:
    ext = path.suffix.lower()
    if ext in TEXT_EXTENSIONS:
        return True
    if ext in IMAGE_EXTENSIONS or ext in {".pdf", ".zip", ".gz", ".png", ".jpg", ".icns", ".pyc", ".aux", ".synctex"}:
        return False
    try:
        sample = path.read_bytes()[:2048]
        return b"\x00" not in sample
    except Exception:
        return False


def build_file_tree(
    paper_dir: Path,
    main_tex: str = "main.tex",
    show_build: bool = False,
) -> list[dict[str, Any]]:
    """Build a recursive directory tree of the active paper project."""
    root = paper_dir.resolve()
    if not root.is_dir():
        return []

    sections = discover_sections(root, main_tex)
    sec_by_rel: dict[str, tuple[str, str]] = {}
    for s in sections:
        sec_by_rel[s["zh"]] = (s["id"], "zh")
        sec_by_rel[s["tex"]] = (s["id"], "tex")

    def _walk(folder: Path, depth: int) -> list[dict[str, Any]]:
        if depth > 8:
            return []
        entries = sorted(
            folder.iterdir(),
            key=lambda p: (0 if p.is_dir() else 1, p.name.lower()),
        )
        nodes: list[dict[str, Any]] = []
        for entry in entries:
            name = entry.name
            if name == ".DS_Store" or name in HIDDEN_TREE_DIRS:
                continue
            if name.startswith(".") and name not in (".gitignore", ".latexmkrc"):
                continue
            if not show_build and entry.is_dir() and name in DEFAULT_IGNORED_BUILD_DIRS:
                continue
            rel = entry.relative_to(root).as_posix()
            if entry.is_dir():
                children = _walk(entry, depth + 1)
                nodes.append({
                    "name": name,
                    "path": rel,
                    "kind": "dir",
                    "children": children,
                    "child_count": len(children),
                })
            else:
                ext = entry.suffix.lower()
                try:
                    st = entry.stat()
                    size = st.st_size
                    mtime = int(st.st_mtime * 1000)
                except OSError:
                    size = 0
                    mtime = 0
                sec_info = sec_by_rel.get(rel)
                nodes.append({
                    "name": name,
                    "path": rel,
                    "kind": "file",
                    "ext": ext,
                    "size": size,
                    "mtime": mtime,
                    "is_text": _is_text_file(entry),
                    "is_image": ext in IMAGE_EXTENSIONS,
                    "is_pdf": ext == ".pdf",
                    "section_id": sec_info[0] if sec_info else None,
                    "section_side": sec_info[1] if sec_info else None,
                })
        return nodes

    return _walk(root, 0)


def read_project_file(paper_dir: Path, rel_path: str) -> dict[str, Any]:
    target = _resolve_in_project(paper_dir, rel_path, allow_root=False)
    if not target.is_file():
        raise FileNotFoundError(f"文件不存在: {rel_path}")
    ext = target.suffix.lower()
    st = target.stat()
    if not _is_text_file(target):
        return {
            "path": target.relative_to(paper_dir.resolve()).as_posix(),
            "name": target.name,
            "kind": "image" if ext in IMAGE_EXTENSIONS else ("pdf" if ext == ".pdf" else "binary"),
            "ext": ext,
            "size": st.st_size,
            "mtime": int(st.st_mtime * 1000),
            "content": None,
        }
    return {
        "path": target.relative_to(paper_dir.resolve()).as_posix(),
        "name": target.name,
        "kind": "text",
        "ext": ext,
        "size": st.st_size,
        "mtime": int(st.st_mtime * 1000),
        "content": target.read_text(encoding="utf-8", errors="replace"),
    }


def write_project_file(paper_dir: Path, rel_path: str, content: str) -> dict[str, Any]:
    with _STATE_LOCK:
        target = _resolve_in_project(paper_dir, rel_path, allow_root=False)
        target.parent.mkdir(parents=True, exist_ok=True)
        txt = content.replace("\r\n", "\n")
        if txt and not txt.endswith("\n"):
            txt += "\n"
        target.write_text(txt, encoding="utf-8")
        return read_project_file(paper_dir, rel_path)


def fs_mkdir(paper_dir: Path, rel_path: str) -> dict[str, Any]:
    with _STATE_LOCK:
        target = _resolve_in_project(paper_dir, rel_path, allow_root=False)
        if target.exists() and target.is_file():
            raise ValueError(f"已存在同名文件: {rel_path}")
        target.mkdir(parents=True, exist_ok=True)
        return {"ok": True, "path": target.relative_to(paper_dir.resolve()).as_posix()}


def fs_create_file(
    paper_dir: Path,
    rel_path: str,
    content: str = "",
    create_paired_zh: bool = False,
) -> dict[str, Any]:
    with _STATE_LOCK:
        target = _resolve_in_project(paper_dir, rel_path, allow_root=False)
        if target.exists():
            raise ValueError(f"目标已存在: {rel_path}")
        target.parent.mkdir(parents=True, exist_ok=True)

        norm_rel = target.relative_to(paper_dir.resolve()).as_posix()
        initial = content
        if not initial and norm_rel.startswith("sections/") and target.suffix.lower() == ".tex":
            stem = target.stem
            title = stem.replace("_", " ").replace("-", " ").title()
            initial = f"% @block: {stem}-title\n\\section{{{title}}}\n\n% @block: {stem}-p1\nWrite content here.\n"
        elif not initial and norm_rel.startswith("zh/") and target.suffix.lower() == ".md":
            stem = target.stem
            title = stem.replace("_", " ").replace("-", " ").title()
            initial = f"<!-- @block: {stem}-title -->\n### {title}\n\n<!-- @block: {stem}-p1 -->\n在这里撰写本节中文内容。\n"

        target.write_text(initial, encoding="utf-8")

        paired_path = None
        if create_paired_zh and norm_rel.startswith("sections/") and target.suffix.lower() == ".tex":
            stem = target.stem
            zh_target = paper_dir.resolve() / "zh" / f"{stem}.md"
            if not zh_target.exists():
                zh_target.parent.mkdir(parents=True, exist_ok=True)
                title = stem.replace("_", " ").replace("-", " ").title()
                zh_target.write_text(
                    f"<!-- @block: {stem}-title -->\n### {title}\n\n<!-- @block: {stem}-p1 -->\n在这里撰写本节中文内容。\n",
                    encoding="utf-8",
                )
                paired_path = f"zh/{stem}.md"

        return {"ok": True, "path": norm_rel, "paired_path": paired_path}


def fs_rename(paper_dir: Path, old_path: str, new_path: str) -> dict[str, Any]:
    with _STATE_LOCK:
        src = _resolve_in_project(paper_dir, old_path, allow_root=False)
        dst = _resolve_in_project(paper_dir, new_path, allow_root=False)
        if not src.exists():
            raise FileNotFoundError(f"原路径不存在: {old_path}")
        if src == dst:
            return {"ok": True, "path": dst.relative_to(paper_dir.resolve()).as_posix()}
        if dst.exists():
            raise ValueError(f"目标路径已存在: {new_path}")
        if src.is_dir():
            try:
                dst.relative_to(src)
                raise ValueError("不能将文件夹移动到自身内部")
            except ValueError as exc:
                if "不能将文件夹" in str(exc):
                    raise
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(src), str(dst))
        return {"ok": True, "path": dst.relative_to(paper_dir.resolve()).as_posix()}


def fs_move(paper_dir: Path, src_path: str, dest_dir: str = "") -> dict[str, Any]:
    with _STATE_LOCK:
        src = _resolve_in_project(paper_dir, src_path, allow_root=False)
        dst_folder = _resolve_in_project(paper_dir, dest_dir, allow_root=True)
        if not src.exists():
            raise FileNotFoundError(f"原路径不存在: {src_path}")
        if not dst_folder.is_dir():
            raise ValueError(f"目标目录不存在: {dest_dir or '/'}")
        dst = (dst_folder / src.name).resolve()
        if src == dst:
            return {"ok": True, "path": dst.relative_to(paper_dir.resolve()).as_posix()}
        if dst.exists():
            raise ValueError(f"目标目录中已存在同名项: {src.name}")
        if src.is_dir():
            try:
                dst.relative_to(src)
                raise ValueError("不能将文件夹移动到自身内部")
            except ValueError as exc:
                if "不能将文件夹" in str(exc):
                    raise
        shutil.move(str(src), str(dst))
        return {"ok": True, "path": dst.relative_to(paper_dir.resolve()).as_posix()}


def fs_delete(paper_dir: Path, rel_path: str) -> dict[str, Any]:
    with _STATE_LOCK:
        root = paper_dir.resolve()
        target = _resolve_in_project(root, rel_path, allow_root=False)
        if target == root:
            raise ValueError("不能删除论文项目根目录")
        if not target.exists():
            raise FileNotFoundError(f"路径不存在: {rel_path}")
        if target.is_dir():
            shutil.rmtree(target)
        else:
            target.unlink()
        return {"ok": True, "path": rel_path}


def reveal_in_finder(target: Path, select_file: bool = False) -> dict[str, Any]:
    if not target.exists():
        raise FileNotFoundError(f"路径不存在: {target}")
    if sys.platform == "darwin":
        cmd = ["open", "-R", str(target)] if select_file else ["open", str(target)]
    elif sys.platform == "win32":
        cmd = ["explorer", f"/select,{target}"] if select_file else ["explorer", str(target)]
    else:
        open_target = target.parent if select_file and target.is_file() else target
        cmd = ["xdg-open", str(open_target)]
    subprocess.Popen(cmd)
    return {"ok": True, "path": str(target)}
