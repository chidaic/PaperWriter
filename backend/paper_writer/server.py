"""PaperWriter Studio backend — Multi-project library, nested categories, file tree, and bilingual paper studio (Python 3 stdlib only)."""
from __future__ import annotations

import argparse
import datetime
import gzip
import json
import mimetypes
import os
import re
import shutil
import subprocess
import threading
import time
import uuid
from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

from .config import (
    FRONTEND_DIR,
    get_library_dir,
    load_settings,
    resolve_acl_dir,
    resolve_texlive_bin,
    save_settings,
)
from .workspace import (
    build_file_tree,
    create_category,
    create_new_project,
    delete_category,
    delete_project,
    discover_sections,
    ensure_default_project,
    fs_create_file,
    fs_delete,
    fs_mkdir,
    fs_move,
    fs_rename,
    link_or_import_project,
    list_categories,
    list_projects,
    move_project,
    read_project_file,
    rename_category,
    resolve_project_entry_dir,
    resolve_project_source_dir,
    reveal_in_finder,
    update_project_meta,
    write_project_file,
    _resolve_in_project,
)

DEFAULT_PAPER_TITLE = "Untitled Paper"

ZH_BLOCK_RE = re.compile(r"^\s*<!--\s*@block:\s*([A-Za-z0-9_.-]+)\s*-->\s*$")
TEX_BLOCK_RE = re.compile(r"^\s*%\s*@block:\s*([A-Za-z0-9_.-]+)\s*$")
RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")
SYNCTEX_INPUT_RE = re.compile(r"^Input:(\d+):(.+)$")
SYNCTEX_NODE_RE = re.compile(r"^[hvxkg\$](\d+),(\d+):(-?\d+),(-?\d+)")

STATE_LOCK = threading.RLock()
COMPILE_LOCK = threading.Lock()
CONTEXT_LOCK = threading.RLock()


@dataclass
class ProjectContext:
    acl_dir: Path
    texlive_bin: str
    frontend_dir: Path = FRONTEND_DIR
    library_dir: Path | None = None
    project_id: str | None = None
    title: str = ""
    paper_title: str = ""
    subtitle: str = "LaTeX 双语工作台"
    mode: str = "linked"
    category: str = ""
    main_tex: str = "main.tex"

    @property
    def zh_full_path(self) -> Path:
        return self.acl_dir / "zh_full.md"

    @property
    def annotations_path(self) -> Path:
        return self.acl_dir / "studio" / "annotations.json"

    @property
    def main_pdf_path(self) -> Path:
        cand = self.acl_dir / Path(self.main_tex).with_suffix(".pdf").name
        if cand.exists() or self.main_tex != "main.tex":
            return cand
        return self.acl_dir / "main.pdf"

    @property
    def build_pdf_path(self) -> Path:
        return self.acl_dir / "build" / Path(self.main_tex).with_suffix(".pdf").name

    @property
    def build_log_path(self) -> Path:
        return self.acl_dir / "build" / Path(self.main_tex).with_suffix(".log").name

    @property
    def extra_tex_files(self) -> dict[str, Path]:
        files: dict[str, Path] = {self.main_tex: self.acl_dir / self.main_tex}
        if (self.acl_dir / "references.bib").exists() or not list(self.acl_dir.glob("*.bib")):
            files["references.bib"] = self.acl_dir / "references.bib"
        else:
            for bib in sorted(self.acl_dir.glob("*.bib")):
                files[bib.name] = bib
        return files

    def sections(self) -> list[dict[str, str]]:
        return discover_sections(self.acl_dir, self.main_tex)


_ACTIVE_CONTEXT: ProjectContext | None = None


def _context_from_project_id(
    project_id: str,
    library_dir: Path,
    texlive_bin: str,
    frontend_dir: Path = FRONTEND_DIR,
) -> ProjectContext:
    entry_dir = resolve_project_entry_dir(project_id, library_dir)
    source_dir, meta = resolve_project_source_dir(entry_dir)
    lib_res = library_dir.resolve()
    parent = entry_dir.resolve().parent
    cat = "" if parent == lib_res else parent.relative_to(lib_res).as_posix()
    main_tex = str(meta.get("main_tex") or "main.tex")
    title = str(meta.get("title") or entry_dir.name)
    paper_title = str(meta.get("paper_title") or title)
    subtitle = str(meta.get("subtitle") or "LaTeX 双语工作台")
    return ProjectContext(
        acl_dir=source_dir,
        texlive_bin=texlive_bin,
        frontend_dir=frontend_dir,
        library_dir=lib_res,
        project_id=entry_dir.name,
        title=title,
        paper_title=paper_title,
        subtitle=subtitle,
        mode=str(meta.get("mode") or "managed"),
        category=cat,
        main_tex=main_tex,
    )


def build_initial_context(
    cli_project_dir: str | None = None,
    library_dir_override: Path | None = None,
    frontend_dir: Path = FRONTEND_DIR,
) -> ProjectContext:
    texlive_bin = resolve_texlive_bin()
    lib = get_library_dir(library_dir_override)

    # Seed default project if library is empty
    seed_dir = Path(cli_project_dir).expanduser() if cli_project_dir else None
    default_pid = ensure_default_project(lib, seed_acl_dir=seed_dir)

    # If explicit CLI --project-dir was passed and points somewhere else, link/select it
    if cli_project_dir:
        info = link_or_import_project(cli_project_dir, library_dir=lib)
        return _context_from_project_id(info["id"], lib, texlive_bin, frontend_dir)

    settings = load_settings()
    active_pid = str(settings.get("active_project_id") or "").strip()
    if active_pid:
        try:
            return _context_from_project_id(active_pid, lib, texlive_bin, frontend_dir)
        except Exception:
            pass

    projects = list_projects(lib)
    if projects:
        pid = default_pid if (default_pid and any(p["id"] == default_pid for p in projects)) else projects[0]["id"]
        return _context_from_project_id(pid, lib, texlive_bin, frontend_dir)

    # Empty library fallback
    fallback_dir = resolve_acl_dir() or (lib / "__empty__")
    return ProjectContext(
        acl_dir=fallback_dir,
        texlive_bin=texlive_bin,
        frontend_dir=frontend_dir,
        library_dir=lib,
        project_id=None,
        title="PaperWriter",
        paper_title="PaperWriter Studio",
        subtitle="双语论文工作台",
    )


def get_active_context() -> ProjectContext:
    global _ACTIVE_CONTEXT
    with CONTEXT_LOCK:
        if _ACTIVE_CONTEXT is None:
            _ACTIVE_CONTEXT = build_initial_context()
        return _ACTIVE_CONTEXT


def set_active_context(ctx: ProjectContext) -> None:
    global _ACTIVE_CONTEXT
    with CONTEXT_LOCK:
        _ACTIVE_CONTEXT = ctx


def now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).astimezone().isoformat(timespec="seconds")


def norm_text(s: str) -> str:
    return s.replace("\r\n", "\n").strip()


def parse_blocks(text: str, kind: str) -> tuple[str, list[dict[str, str]]]:
    pattern = ZH_BLOCK_RE if kind == "zh" else TEX_BLOCK_RE
    lines = text.replace("\r\n", "\n").splitlines()
    preamble_lines: list[str] = []
    blocks: list[dict[str, str]] = []
    cur_id: str | None = None
    cur_lines: list[str] = []

    for line in lines:
        m = pattern.match(line)
        if m:
            if cur_id is not None:
                blocks.append({"block_id": cur_id, "content": "\n".join(cur_lines).strip()})
            cur_id = m.group(1)
            cur_lines = []
        else:
            if cur_id is None:
                preamble_lines.append(line)
            else:
                cur_lines.append(line)

    if cur_id is not None:
        blocks.append({"block_id": cur_id, "content": "\n".join(cur_lines).strip()})

    return "\n".join(preamble_lines).strip(), blocks


def serialize_blocks(preamble: str, blocks: list[dict[str, str]], kind: str) -> str:
    parts: list[str] = []
    if preamble.strip():
        parts.append(preamble.strip())
    for b in blocks:
        bid = b["block_id"]
        content = norm_text(b["content"])
        marker = f"<!-- @block: {bid} -->" if kind == "zh" else f"% @block: {bid}"
        parts.append(f"{marker}\n{content}" if content else marker)
    return "\n\n".join(parts) + "\n"


def rebuild_zh_full(ctx: ProjectContext | None = None) -> None:
    c = ctx or get_active_context()
    if not c.acl_dir.is_dir():
        return
    heading = c.paper_title or c.title or DEFAULT_PAPER_TITLE
    chunks = [f"# {heading}"]
    found_any = False
    for sec in c.sections():
        zh_path = c.acl_dir / sec["zh"]
        if not zh_path.exists():
            continue
        found_any = True
        raw = zh_path.read_text(encoding="utf-8")
        cleaned = "\n".join(
            line for line in raw.replace("\r\n", "\n").splitlines() if not ZH_BLOCK_RE.match(line)
        ).strip()
        if cleaned:
            chunks.append(cleaned)
    if not found_any:
        return
    new_text = "\n\n".join(chunks) + "\n"
    if c.zh_full_path.exists():
        try:
            if c.zh_full_path.read_text(encoding="utf-8") == new_text:
                return
        except Exception:
            pass
    c.zh_full_path.write_text(new_text, encoding="utf-8")


def read_all_current_zh(ctx: ProjectContext | None = None) -> dict[str, str]:
    c = ctx or get_active_context()
    out: dict[str, str] = {}
    for sec in c.sections():
        zh_path = c.acl_dir / sec["zh"]
        if not zh_path.exists():
            continue
        _, zblocks = parse_blocks(zh_path.read_text(encoding="utf-8"), "zh")
        for b in zblocks:
            key = f"{sec['id']}:{b['block_id']}"
            out[key] = norm_text(b["content"])
    return out


def _save_state_unlocked(ctx: ProjectContext, state: dict[str, Any]) -> None:
    ctx.annotations_path.parent.mkdir(parents=True, exist_ok=True)
    ctx.annotations_path.write_text(
        json.dumps(state, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def load_or_init_state(ctx: ProjectContext | None = None) -> dict[str, Any]:
    c = ctx or get_active_context()
    with STATE_LOCK:
        if c.annotations_path.exists():
            state = json.loads(c.annotations_path.read_text(encoding="utf-8"))
        else:
            state = {
                "baselines": read_all_current_zh(c),
                "dirty_blocks": {},
                "annotations": [],
            }
            if c.acl_dir.is_dir():
                _save_state_unlocked(c, state)
        state.setdefault("baselines", {})
        state.setdefault("dirty_blocks", {})
        state.setdefault("annotations", [])
        return state


def recompute_dirty_for_section(state: dict[str, Any], sec_id: str, blocks: list[dict[str, str]]) -> None:
    ts = now_iso()
    for b in blocks:
        key = f"{sec_id}:{b['block_id']}"
        cur = norm_text(b["content"])
        if key not in state["baselines"]:
            state["baselines"][key] = cur
        base = state["baselines"][key]
        if cur != base:
            state["dirty_blocks"][key] = {
                "section": sec_id,
                "block_id": b["block_id"],
                "baseline_zh": base,
                "current_zh": cur,
                "updated_at": ts,
            }
        else:
            state["dirty_blocks"].pop(key, None)


def _find_tex_block_lines(tex_path: Path) -> list[tuple[str, int, int]]:
    """Return list of (block_id, start_line, end_line) (1-based) for `% @block:` markers."""
    if not tex_path.is_file():
        return []
    lines = tex_path.read_text(encoding="utf-8", errors="replace").replace("\r\n", "\n").splitlines()
    raw_markers: list[tuple[str, int]] = []
    for idx, line in enumerate(lines, start=1):
        m = TEX_BLOCK_RE.match(line)
        if m:
            raw_markers.append((m.group(1), idx))
    out: list[tuple[str, int, int]] = []
    for i, (bid, start_ln) in enumerate(raw_markers):
        end_ln = (raw_markers[i + 1][1] - 1) if (i + 1 < len(raw_markers)) else len(lines)
        # Advance start_ln to first non-empty non-comment content line inside this block
        content_ln = start_ln
        for ln_no in range(start_ln + 1, end_ln + 1):
            stripped = lines[ln_no - 1].strip()
            if stripped and not stripped.startswith("%"):
                content_ln = ln_no
                break
        out.append((bid, content_ln, max(content_ln, end_ln)))
    return out


def parse_synctex_anchors(ctx: ProjectContext, sections_list: list[dict[str, str]]) -> dict[str, dict[str, Any]]:
    """Parse build/<stem>.synctex.gz (if present & fresh) to map `sec:block_id` -> {page, y_frac, source}."""
    stem = Path(ctx.main_tex).stem
    candidates = [
        ctx.acl_dir / "build" / f"{stem}.synctex.gz",
        ctx.acl_dir / f"{stem}.synctex.gz",
        ctx.acl_dir / "build" / "main.synctex.gz",
        ctx.acl_dir / "main.synctex.gz",
    ]
    synctex_path = next((p for p in candidates if p.is_file()), None)
    if synctex_path is None:
        return {}
    # Skip stale synctex if PDF is significantly newer (> 30s)
    if ctx.main_pdf_path.is_file():
        try:
            if ctx.main_pdf_path.stat().st_mtime - synctex_path.stat().st_mtime > 30:
                return {}
        except OSError:
            pass

    acl_root = ctx.acl_dir.resolve()
    sec_by_path: dict[Path, tuple[str, list[tuple[str, int, int]]]] = {}
    for sec in sections_list:
        tp = (acl_root / sec["tex"]).resolve()
        ranges = _find_tex_block_lines(tp)
        if ranges:
            sec_by_path[tp] = (sec["id"], ranges)
    if not sec_by_path:
        return {}

    tag_to_sec: dict[int, tuple[str, list[tuple[str, int, int]]]] = {}
    # Track earliest (page, v_raw) hit per (sec_id, block_id) and max v_raw per page
    block_hits: dict[str, tuple[int, float]] = {}
    page_max_v: dict[int, float] = {}
    cur_page = 0

    try:
        with gzip.open(synctex_path, "rt", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                if not line:
                    continue
                ch = line[0]
                if ch == "I" and line.startswith("Input:"):
                    m = SYNCTEX_INPUT_RE.match(line.strip())
                    if m:
                        tag = int(m.group(1))
                        raw_p = m.group(2).strip()
                        p_obj = Path(raw_p)
                        resolved = p_obj.resolve() if p_obj.is_absolute() else (acl_root / p_obj).resolve()
                        if resolved in sec_by_path:
                            tag_to_sec[tag] = sec_by_path[resolved]
                elif ch == "{":
                    rest = line[1:].strip()
                    if rest.isdigit():
                        cur_page = int(rest)
                elif ch == "}":
                    cur_page = 0
                elif cur_page > 0 and ch in "hvxkg$":
                    m = SYNCTEX_NODE_RE.match(line)
                    if not m:
                        continue
                    v_raw = float(m.group(4))
                    if v_raw > 0:
                        if v_raw > page_max_v.get(cur_page, 0.0):
                            page_max_v[cur_page] = v_raw
                    tag = int(m.group(1))
                    if tag not in tag_to_sec:
                        continue
                    ln_no = int(m.group(2))
                    sec_id, ranges = tag_to_sec[tag]
                    for bid, s_ln, e_ln in ranges:
                        if s_ln <= ln_no <= e_ln:
                            key = f"{sec_id}:{bid}"
                            prev = block_hits.get(key)
                            cand = (cur_page, max(0.0, v_raw))
                            if prev is None or cand < prev:
                                block_hits[key] = cand
                            break
    except Exception:
        return {}

    if not block_hits:
        return {}

    # Detect scaled-point vs point scale from max v across pages
    global_max_v = max(page_max_v.values(), default=0.0)
    scale_div = 65536.0 if global_max_v > 100000.0 else 1.0
    anchors: dict[str, dict[str, Any]] = {}
    for key, (page, v_raw) in block_hits.items():
        v_pt = v_raw / scale_div
        max_pt = page_max_v.get(page, global_max_v) / scale_div
        page_h_pt = max(792.0, max_pt + 54.0)
        y_frac = max(0.0, min(0.95, round(v_pt / page_h_pt, 4)))
        anchors[key] = {"page": page, "y_frac": y_frac, "source": "synctex"}
    return anchors


def get_pdf_info(ctx: ProjectContext | None = None) -> dict[str, Any]:
    c = ctx or get_active_context()
    if not c.main_pdf_path.exists():
        return {"exists": False, "mtime": 0, "size": 0, "pages": None}
    st = c.main_pdf_path.stat()
    pages = None
    if c.build_log_path.exists():
        log_text = c.build_log_path.read_text(encoding="utf-8", errors="replace")
        m = re.search(r"Output written on .*?\((\d+)\s+page", log_text)
        if m:
            pages = int(m.group(1))
    return {
        "exists": True,
        "mtime": int(st.st_mtime * 1000),
        "size": st.st_size,
        "pages": pages,
    }


def build_project_payload(ctx: ProjectContext | None = None) -> dict[str, Any]:
    c = ctx or get_active_context()
    if not c.acl_dir.is_dir():
        return {
            "project_id": c.project_id,
            "title": c.title or "未选择项目",
            "paper_title": c.paper_title or c.title or "未选择项目",
            "subtitle": c.subtitle,
            "mode": c.mode,
            "category": c.category,
            "acl_dir": str(c.acl_dir),
            "main_tex": c.main_tex,
            "exists": False,
            "sections": [],
            "extra_files": {},
            "annotations": [],
            "dirty_blocks": {},
            "pdf_info": {"exists": False, "mtime": 0, "size": 0, "pages": None},
        }

    state = load_or_init_state(c)
    sections_list = c.sections()
    synctex_anchors = parse_synctex_anchors(c, sections_list)
    sections_payload = []
    for sec in sections_list:
        zh_path = c.acl_dir / sec["zh"]
        tex_path = c.acl_dir / sec["tex"]
        raw_zh = zh_path.read_text(encoding="utf-8") if zh_path.exists() else ""
        raw_tex = tex_path.read_text(encoding="utf-8") if tex_path.exists() else ""
        _, zblocks = parse_blocks(raw_zh, "zh")
        _, tblocks = parse_blocks(raw_tex, "tex")

        # Fallback: if file exists without @block markers, expose it as a single editable block
        if not zblocks and raw_zh.strip():
            zblocks = [{"block_id": f"{sec['id']}-body", "content": raw_zh.strip()}]
        if not tblocks and raw_tex.strip():
            tblocks = [{"block_id": f"{sec['id']}-body", "content": raw_tex.strip()}]

        tex_by_id = {b["block_id"]: b["content"] for b in tblocks}
        zh_by_id = {b["block_id"]: b["content"] for b in zblocks}
        ordered_ids = [b["block_id"] for b in zblocks]
        for b in tblocks:
            if b["block_id"] not in zh_by_id:
                ordered_ids.append(b["block_id"])

        paired = []
        for bid in ordered_ids:
            key = f"{sec['id']}:{bid}"
            ztxt = zh_by_id.get(bid, "")
            ttxt = tex_by_id.get(bid, "")
            is_dirty = key in state["dirty_blocks"]
            paired.append({
                "block_id": bid,
                "zh": ztxt,
                "tex": ttxt,
                "dirty": is_dirty,
                "baseline_zh": state["baselines"].get(key, norm_text(ztxt)),
                "pdf_anchor": synctex_anchors.get(key),
            })

        sections_payload.append({
            "id": sec["id"],
            "label": sec["label"],
            "zh_label": sec["zh_label"],
            "zh_path": sec["zh"],
            "tex_path": sec["tex"],
            "raw_zh": raw_zh,
            "raw_tex": raw_tex,
            "blocks": paired,
        })

    extra_files = {
        name: path.read_text(encoding="utf-8") if path.exists() else ""
        for name, path in c.extra_tex_files.items()
    }
    return {
        "project_id": c.project_id,
        "title": c.title or c.acl_dir.name,
        "paper_title": c.paper_title or c.title or DEFAULT_PAPER_TITLE,
        "subtitle": c.subtitle,
        "mode": c.mode,
        "category": c.category,
        "acl_dir": str(c.acl_dir),
        "main_tex": c.main_tex,
        "exists": True,
        "sections": sections_payload,
        "extra_files": extra_files,
        "annotations": state["annotations"],
        "dirty_blocks": state["dirty_blocks"],
        "pdf_info": get_pdf_info(c),
        "texlive_bin": c.texlive_bin,
    }


def compile_latex(ctx: ProjectContext | None = None) -> dict[str, Any]:
    c = ctx or get_active_context()
    with COMPILE_LOCK:
        t0 = time.monotonic()
        env = os.environ.copy()
        path_val = env.get("PATH", "")
        if c.texlive_bin and c.texlive_bin not in path_val.split(os.pathsep):
            env["PATH"] = c.texlive_bin + os.pathsep + path_val if path_val else c.texlive_bin
        cmd = [
            "latexmk",
            "-pdf",
            "-synctex=1",
            "-interaction=nonstopmode",
            "-outdir=build",
            c.main_tex,
        ]
        try:
            proc = subprocess.run(cmd, cwd=str(c.acl_dir), env=env, capture_output=True, text=True)
        except FileNotFoundError:
            duration_ms = int((time.monotonic() - t0) * 1000)
            err_msg = (
                "未找到 latexmk 命令。请先安装 TeX Live / MacTeX / TinyTeX / MiKTeX，"
                "或在右上角「设置」中填写 TeX 可执行文件目录（如 /Library/TeX/texbin）。"
            )
            return {
                "ok": False,
                "returncode": 127,
                "duration_ms": duration_ms,
                "pages": None,
                "errors": [err_msg],
                "warnings": [],
                "log_tail": err_msg,
                "pdf_info": get_pdf_info(c),
                "pdf_anchors": {},
            }
        duration_ms = int((time.monotonic() - t0) * 1000)

        pdf_copied = False
        if c.build_pdf_path.exists():
            shutil.copy2(c.build_pdf_path, c.main_pdf_path)
            pdf_copied = True

        if c.build_log_path.exists():
            log_text = c.build_log_path.read_text(encoding="utf-8", errors="replace")
        else:
            log_text = (proc.stdout or "") + "\n" + (proc.stderr or "")

        errors = [
            ln for ln in log_text.splitlines()
            if ln.startswith("!") or "LaTeX Error:" in ln or "Emergency stop" in ln
        ]
        warnings = [
            ln for ln in log_text.splitlines()
            if ("Undefined" in ln or "Overfull" in ln or "Reference `" in ln or "Citation `" in ln)
        ]
        pages = None
        m = re.search(r"Output written on .*?\((\d+)\s+page", log_text)
        if m:
            pages = int(m.group(1))

        ok = (proc.returncode == 0) and pdf_copied and not errors
        tail_lines = log_text.splitlines()[-120:]
        return {
            "ok": ok,
            "returncode": proc.returncode,
            "duration_ms": duration_ms,
            "pages": pages,
            "errors": errors,
            "warnings": warnings[:40],
            "log_tail": "\n".join(tail_lines),
            "pdf_info": get_pdf_info(c),
            "pdf_anchors": parse_synctex_anchors(c, c.sections()),
        }


def parse_byte_range(range_header: str, total_size: int) -> tuple[int, int] | None:
    if total_size <= 0:
        return None
    m = RANGE_RE.match(range_header.strip())
    if not m:
        return None
    start_s, end_s = m.group(1), m.group(2)
    if not start_s and not end_s:
        return None
    if not start_s:
        suffix = int(end_s)
        if suffix <= 0:
            return None
        start = max(0, total_size - suffix)
        end = total_size - 1
    else:
        start = int(start_s)
        end = int(end_s) if end_s else total_size - 1
    if start < 0 or start >= total_size or end < start:
        return None
    end = min(end, total_size - 1)
    return start, end


def _collect_dir_paths(tree: list[dict[str, Any]]) -> list[str]:
    dirs: list[str] = []

    def _walk(nodes: list[dict[str, Any]]) -> None:
        for n in nodes:
            if n.get("kind") == "dir":
                dirs.append(n["path"])
                _walk(n.get("children") or [])

    _walk(tree)
    return dirs


class StudioHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        return

    def _ctx(self) -> ProjectContext:
        ctx = getattr(self.server, "project_context", None)
        return ctx if isinstance(ctx, ProjectContext) else get_active_context()

    def _lib_dir(self) -> Path:
        ctx = self._ctx()
        return ctx.library_dir if ctx.library_dir is not None else get_library_dir()

    def _set_server_ctx(self, new_ctx: ProjectContext) -> None:
        set_active_context(new_ctx)
        setattr(self.server, "project_context", new_ctx)

    def _resolve_target_ctx(self, project_id: str | None = None) -> ProjectContext:
        cur = self._ctx()
        if not project_id or project_id == cur.project_id:
            # Refresh metadata if managed/linked project exists
            if cur.project_id and cur.library_dir is not None:
                try:
                    refreshed = _context_from_project_id(cur.project_id, cur.library_dir, cur.texlive_bin, cur.frontend_dir)
                    self._set_server_ctx(refreshed)
                    return refreshed
                except Exception:
                    return cur
            return cur
        return _context_from_project_id(project_id, self._lib_dir(), cur.texlive_bin, cur.frontend_dir)

    def _send_bytes(
        self,
        status: int,
        content_type: str,
        data: bytes,
        extra_headers: dict[str, str] | None = None,
        head_only: bool = False,
    ) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers()
        if not head_only and data:
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def _send_json(self, status: int, obj: dict[str, Any], head_only: bool = False) -> None:
        payload = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self._send_bytes(status, "application/json; charset=utf-8", payload, head_only=head_only)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(body.decode("utf-8"))

    def _serve_file_with_range(self, file_path: Path, content_type: str, inline_name: str | None = None, head_only: bool = False) -> None:
        if not file_path.is_file():
            self._send_json(404, {"error": f"File not found: {file_path.name}"}, head_only=head_only)
            return
        raw_bytes = file_path.read_bytes()
        total = len(raw_bytes)
        base_headers: dict[str, str] = {"Accept-Ranges": "bytes"}
        if inline_name:
            base_headers["Content-Disposition"] = f'inline; filename="{inline_name}"'
        range_hdr = self.headers.get("Range")
        if range_hdr:
            parsed_range = parse_byte_range(range_hdr, total)
            if parsed_range is None:
                self._send_bytes(
                    416,
                    "text/plain; charset=utf-8",
                    b"Requested Range Not Satisfiable",
                    {"Content-Range": f"bytes */{total}", "Accept-Ranges": "bytes"},
                    head_only=head_only,
                )
                return
            start, end = parsed_range
            chunk = raw_bytes[start : end + 1]
            headers = dict(base_headers)
            headers["Content-Range"] = f"bytes {start}-{end}/{total}"
            self._send_bytes(206, content_type, chunk, headers, head_only=head_only)
            return
        self._send_bytes(200, content_type, raw_bytes, base_headers, head_only=head_only)

    def _serve_pdf(self, project_id: str | None = None, head_only: bool = False) -> None:
        try:
            ctx = self._resolve_target_ctx(project_id)
        except Exception as exc:
            self._send_json(404, {"error": str(exc)}, head_only=head_only)
            return
        if not ctx.main_pdf_path.exists():
            self._send_json(404, {"error": "main.pdf not found; please compile first"}, head_only=head_only)
            return
        self._serve_file_with_range(ctx.main_pdf_path, "application/pdf", inline_name=ctx.main_pdf_path.name, head_only=head_only)

    def _library_payload(self) -> dict[str, Any]:
        lib = self._lib_dir()
        cur = self._ctx()
        return {
            "library_dir": str(lib),
            "active_project_id": cur.project_id,
            "categories": list_categories(lib),
            "projects": list_projects(lib),
        }

    def do_HEAD(self) -> None:
        parsed = urlparse(self.path)
        qs = parse_qs(parsed.query)
        if parsed.path == "/api/health":
            ctx = self._ctx()
            self._send_json(200, {"ok": True, "acl_dir": str(ctx.acl_dir)}, head_only=True)
            return
        if parsed.path == "/api/pdf":
            pid = (qs.get("project_id") or [None])[0]
            self._serve_pdf(project_id=pid, head_only=True)
            return
        self._send_json(404, {"error": "Not found"}, head_only=True)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        qs = parse_qs(parsed.query)
        ctx = self._ctx()

        if parsed.path == "/api/health":
            self._send_json(
                200,
                {
                    "ok": True,
                    "acl_dir": str(ctx.acl_dir),
                    "library_dir": str(self._lib_dir()),
                    "active_project_id": ctx.project_id,
                },
            )
            return

        if parsed.path == "/":
            html_path = ctx.frontend_dir / "index.html"
            if not html_path.exists():
                self._send_json(404, {"error": "index.html missing"})
                return
            self._send_bytes(200, "text/html; charset=utf-8", html_path.read_bytes())
            return

        if parsed.path in ("/app_icon.png", "/favicon.ico"):
            icon_path = ctx.frontend_dir / "app_icon.png"
            if not icon_path.exists():
                self._send_json(404, {"error": "app_icon.png missing"})
                return
            self._send_bytes(200, "image/png", icon_path.read_bytes())
            return

        if parsed.path in ("/styles.css", "/app.js") or parsed.path.startswith("/static/"):
            rel = parsed.path[len("/static/"):] if parsed.path.startswith("/static/") else parsed.path.lstrip("/")
            try:
                static_path = _resolve_in_project(ctx.frontend_dir, rel, allow_root=False)
            except ValueError:
                self._send_json(400, {"error": "Invalid static path"})
                return
            if not static_path.is_file():
                self._send_json(404, {"error": "Static asset not found"})
                return
            ctype, _ = mimetypes.guess_type(str(static_path))
            suf = static_path.suffix.lower()
            if suf in (".js", ".mjs"):
                ctype = "application/javascript; charset=utf-8"
            elif suf == ".css":
                ctype = "text/css; charset=utf-8"
            elif suf == ".wasm":
                ctype = "application/wasm"
            self._send_bytes(200, ctype or "application/octet-stream", static_path.read_bytes())
            return

        if parsed.path == "/api/settings":
            self._send_json(200, load_settings())
            return

        if parsed.path == "/api/projects":
            self._send_json(200, self._library_payload())
            return

        if parsed.path == "/api/project":
            pid = (qs.get("project_id") or [None])[0]
            try:
                target_ctx = self._resolve_target_ctx(pid)
            except Exception as exc:
                self._send_json(404, {"error": str(exc)})
                return
            self._send_json(200, build_project_payload(target_ctx))
            return

        if parsed.path == "/api/pdf":
            pid = (qs.get("project_id") or [None])[0]
            self._serve_pdf(project_id=pid, head_only=False)
            return

        # Per-project file tree & file read
        m_tree = re.match(r"^/api/projects/([^/]+)/tree$", parsed.path)
        if m_tree:
            pid = unquote(m_tree.group(1))
            show_build = (qs.get("show_build") or ["0"])[0] in ("1", "true", "yes")
            try:
                target_ctx = self._resolve_target_ctx(None if pid == "__active__" else pid)
                tree = build_file_tree(target_ctx.acl_dir, target_ctx.main_tex, show_build=show_build)
                self._send_json(
                    200,
                    {
                        "project_id": target_ctx.project_id,
                        "source_dir": str(target_ctx.acl_dir),
                        "tree": tree,
                        "dirs": _collect_dir_paths(tree),
                    },
                )
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        m_file = re.match(r"^/api/projects/([^/]+)/file$", parsed.path)
        if m_file:
            pid = unquote(m_file.group(1))
            rel = (qs.get("path") or [""])[0]
            raw_flag = (qs.get("raw") or ["0"])[0] in ("1", "true", "yes")
            try:
                target_ctx = self._resolve_target_ctx(None if pid == "__active__" else pid)
                if raw_flag:
                    target_path = _resolve_in_project(target_ctx.acl_dir, rel, allow_root=False)
                    ctype, _ = mimetypes.guess_type(str(target_path))
                    self._serve_file_with_range(target_path, ctype or "application/octet-stream", inline_name=target_path.name)
                else:
                    self._send_json(200, read_project_file(target_ctx.acl_dir, rel))
            except FileNotFoundError as exc:
                self._send_json(404, {"error": str(exc)})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        self._send_json(404, {"error": "Not found"})

    def do_PUT(self) -> None:
        parsed = urlparse(self.path)
        try:
            data = self._read_json()
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON: {exc}"})
            return

        if parsed.path == "/api/settings":
            updated = save_settings(data)
            cur = self._ctx()
            if "texlive_bin" in data and isinstance(data["texlive_bin"], str):
                cur.texlive_bin = data["texlive_bin"].strip() or resolve_texlive_bin()
            self._send_json(200, updated)
            return

        self._send_json(404, {"error": "Not found"})

    def do_PATCH(self) -> None:
        parsed = urlparse(self.path)
        try:
            data = self._read_json()
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON: {exc}"})
            return

        if parsed.path == "/api/categories":
            try:
                res = rename_category(
                    str(data.get("old_path") or ""),
                    str(data.get("new_path") or ""),
                    library_dir=self._lib_dir(),
                )
                self._send_json(200, {**res, **self._library_payload()})
            except FileNotFoundError as exc:
                self._send_json(404, {"error": str(exc)})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        m_proj = re.match(r"^/api/projects/([^/]+)$", parsed.path)
        if m_proj:
            pid = unquote(m_proj.group(1))
            try:
                info = update_project_meta(
                    pid,
                    title=data.get("title"),
                    subtitle=data.get("subtitle"),
                    main_tex=data.get("main_tex"),
                    library_dir=self._lib_dir(),
                )
                cur = self._ctx()
                if cur.project_id == pid:
                    self._set_server_ctx(_context_from_project_id(pid, self._lib_dir(), cur.texlive_bin, cur.frontend_dir))
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "project_summary": info,
                        "project": build_project_payload(self._ctx()),
                        **self._library_payload(),
                    },
                )
            except FileNotFoundError as exc:
                self._send_json(404, {"error": str(exc)})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        self._send_json(404, {"error": "Not found"})

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        try:
            data = self._read_json()
        except Exception:
            data = {}

        if parsed.path == "/api/categories":
            try:
                res = delete_category(str(data.get("path") or ""), library_dir=self._lib_dir())
                self._send_json(200, {**res, **self._library_payload()})
            except FileNotFoundError as exc:
                self._send_json(404, {"error": str(exc)})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        m_proj = re.match(r"^/api/projects/([^/]+)$", parsed.path)
        if m_proj:
            pid = unquote(m_proj.group(1))
            try:
                lib = self._lib_dir()
                cur = self._ctx()
                res = delete_project(pid, library_dir=lib)
                if cur.project_id == pid:
                    remaining = list_projects(lib)
                    if remaining:
                        new_ctx = _context_from_project_id(remaining[0]["id"], lib, cur.texlive_bin, cur.frontend_dir)
                        if cur.library_dir is None or cur.library_dir == get_library_dir():
                            save_settings({"active_project_id": remaining[0]["id"], "acl_dir": str(new_ctx.acl_dir)})
                        self._set_server_ctx(new_ctx)
                    else:
                        empty_ctx = ProjectContext(
                            acl_dir=lib / "__empty__",
                            texlive_bin=cur.texlive_bin,
                            frontend_dir=cur.frontend_dir,
                            library_dir=lib,
                            project_id=None,
                            title="未选择项目",
                            subtitle="请新建或关联论文项目",
                        )
                        self._set_server_ctx(empty_ctx)
                self._send_json(200, {**res, **self._library_payload(), "project": build_project_payload(self._ctx())})
            except FileNotFoundError as exc:
                self._send_json(404, {"error": str(exc)})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        ctx = self._ctx()
        try:
            data = self._read_json()
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON: {exc}"})
            return

        # ---- Category & Multi-Project Endpoints ----
        if parsed.path == "/api/categories":
            try:
                res = create_category(str(data.get("path") or ""), library_dir=self._lib_dir())
                self._send_json(200, {**res, **self._library_payload()})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        if parsed.path == "/api/projects/create":
            try:
                lib = self._lib_dir()
                info = create_new_project(
                    title=str(data.get("title") or ""),
                    subtitle=str(data.get("subtitle") or "LaTeX 双语工作台"),
                    category=str(data.get("category") or ""),
                    library_dir=lib,
                )
                new_ctx = _context_from_project_id(info["id"], lib, ctx.texlive_bin, ctx.frontend_dir)
                self._set_server_ctx(new_ctx)
                init_workspace(new_ctx)
                if ctx.library_dir is None or ctx.library_dir == get_library_dir():
                    save_settings({"active_project_id": info["id"], "acl_dir": str(new_ctx.acl_dir)})
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "project_summary": info,
                        "project": build_project_payload(new_ctx),
                        **self._library_payload(),
                    },
                )
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        if parsed.path == "/api/projects/link":
            try:
                lib = self._lib_dir()
                info = link_or_import_project(
                    source_path=str(data.get("source_path") or ""),
                    title=str(data.get("title") or ""),
                    subtitle=str(data.get("subtitle") or "LaTeX 双语工作台"),
                    category=str(data.get("category") or ""),
                    copy_files=bool(data.get("copy_files", False)),
                    library_dir=lib,
                )
                new_ctx = _context_from_project_id(info["id"], lib, ctx.texlive_bin, ctx.frontend_dir)
                self._set_server_ctx(new_ctx)
                init_workspace(new_ctx)
                if ctx.library_dir is None or ctx.library_dir == get_library_dir():
                    save_settings({"active_project_id": info["id"], "acl_dir": str(new_ctx.acl_dir)})
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "project_summary": info,
                        "project": build_project_payload(new_ctx),
                        **self._library_payload(),
                    },
                )
            except FileNotFoundError as exc:
                self._send_json(404, {"error": str(exc)})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        m_select = re.match(r"^/api/projects/([^/]+)/select$", parsed.path)
        if m_select:
            pid = unquote(m_select.group(1))
            try:
                lib = self._lib_dir()
                new_ctx = _context_from_project_id(pid, lib, ctx.texlive_bin, ctx.frontend_dir)
                self._set_server_ctx(new_ctx)
                init_workspace(new_ctx)
                if ctx.library_dir is None or ctx.library_dir == get_library_dir():
                    save_settings({"active_project_id": pid, "acl_dir": str(new_ctx.acl_dir)})
                self._send_json(
                    200,
                    {"ok": True, "project": build_project_payload(new_ctx), **self._library_payload()},
                )
            except FileNotFoundError as exc:
                self._send_json(404, {"error": str(exc)})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        m_move = re.match(r"^/api/projects/([^/]+)/move$", parsed.path)
        if m_move:
            pid = unquote(m_move.group(1))
            try:
                lib = self._lib_dir()
                info = move_project(pid, str(data.get("category") or ""), library_dir=lib)
                if ctx.project_id == pid:
                    self._set_server_ctx(_context_from_project_id(pid, lib, ctx.texlive_bin, ctx.frontend_dir))
                self._send_json(200, {"ok": True, "project_summary": info, **self._library_payload()})
            except FileNotFoundError as exc:
                self._send_json(404, {"error": str(exc)})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        m_reveal = re.match(r"^/api/projects/([^/]+)/reveal$", parsed.path)
        if m_reveal:
            pid = unquote(m_reveal.group(1))
            try:
                target_ctx = self._resolve_target_ctx(None if pid == "__active__" else pid)
                rel = str(data.get("path") or "").strip()
                if rel:
                    t = _resolve_in_project(target_ctx.acl_dir, rel, allow_root=False)
                    res = reveal_in_finder(t, select_file=True)
                else:
                    res = reveal_in_finder(target_ctx.acl_dir, select_file=False)
                self._send_json(200, res)
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        # ---- Per-Project File Tree Write / FS Operations ----
        m_file = re.match(r"^/api/projects/([^/]+)/file$", parsed.path)
        if m_file:
            pid = unquote(m_file.group(1))
            try:
                target_ctx = self._resolve_target_ctx(None if pid == "__active__" else pid)
                rel = str(data.get("path") or "")
                content = str(data.get("content") if data.get("content") is not None else "")
                saved = write_project_file(target_ctx.acl_dir, rel, content)
                # If this file belongs to a mapped zh section, sync zh_full & dirty_blocks
                for sec in target_ctx.sections():
                    if sec["zh"] == saved["path"]:
                        rebuild_zh_full(target_ctx)
                        _, new_blocks = parse_blocks(content, "zh")
                        with STATE_LOCK:
                            state = load_or_init_state(target_ctx)
                            recompute_dirty_for_section(state, sec["id"], new_blocks)
                            _save_state_unlocked(target_ctx, state)
                        break
                self._send_json(
                    200,
                    {"ok": True, "file": saved, "project": build_project_payload(target_ctx)},
                )
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        m_fs = re.match(r"^/api/projects/([^/]+)/fs/(mkdir|create-file|rename|move|delete)$", parsed.path)
        if m_fs:
            pid = unquote(m_fs.group(1))
            op = m_fs.group(2)
            try:
                target_ctx = self._resolve_target_ctx(None if pid == "__active__" else pid)
                if op == "mkdir":
                    res = fs_mkdir(target_ctx.acl_dir, str(data.get("path") or ""))
                elif op == "create-file":
                    res = fs_create_file(
                        target_ctx.acl_dir,
                        str(data.get("path") or ""),
                        content=str(data.get("content") or ""),
                        create_paired_zh=bool(data.get("create_paired_zh", False)),
                    )
                elif op == "rename":
                    res = fs_rename(
                        target_ctx.acl_dir,
                        str(data.get("old_path") or ""),
                        str(data.get("new_path") or ""),
                    )
                elif op == "move":
                    res = fs_move(
                        target_ctx.acl_dir,
                        str(data.get("src_path") or ""),
                        str(data.get("dest_dir") or ""),
                    )
                elif op == "delete":
                    res = fs_delete(target_ctx.acl_dir, str(data.get("path") or ""))
                else:
                    raise ValueError(f"Unsupported op: {op}")

                tree = build_file_tree(target_ctx.acl_dir, target_ctx.main_tex, show_build=bool(data.get("show_build", False)))
                self._send_json(
                    200,
                    {
                        **res,
                        "tree": tree,
                        "dirs": _collect_dir_paths(tree),
                        "project": build_project_payload(target_ctx),
                    },
                )
            except FileNotFoundError as exc:
                self._send_json(404, {"error": str(exc)})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        # ---- Backwards-Compatible Single-Directory Switcher ----
        if parsed.path == "/api/project_dir":
            raw_dir = str(data.get("acl_dir") or "").strip()
            if not raw_dir:
                self._send_json(400, {"error": "acl_dir is required"})
                return
            target_dir = Path(raw_dir).expanduser().resolve()
            if not target_dir.is_dir():
                self._send_json(400, {"error": f"目录不存在：{target_dir}"})
                return
            if ctx.library_dir is not None:
                info = link_or_import_project(str(target_dir), library_dir=ctx.library_dir)
                new_ctx = _context_from_project_id(info["id"], ctx.library_dir, ctx.texlive_bin, ctx.frontend_dir)
                save_settings({"active_project_id": info["id"], "acl_dir": str(target_dir)})
            else:
                new_ctx = ProjectContext(
                    acl_dir=target_dir,
                    texlive_bin=ctx.texlive_bin,
                    frontend_dir=ctx.frontend_dir,
                )
                save_settings({"acl_dir": str(target_dir)})
            self._set_server_ctx(new_ctx)
            init_workspace(new_ctx)
            self._send_json(200, {"ok": True, "acl_dir": str(target_dir), "project": build_project_payload(new_ctx)})
            return

        # ---- Existing Bilingual Studio Editing / Annotation / Compile Endpoints ----
        try:
            target_ctx = self._resolve_target_ctx(data.get("project_id"))
        except Exception as exc:
            self._send_json(404, {"error": str(exc)})
            return

        sec_map = {s["id"]: s for s in target_ctx.sections()}

        if parsed.path == "/api/save_zh":
            sec_id = data.get("section", "")
            if sec_id not in sec_map:
                self._send_json(400, {"error": f"Unknown section: {sec_id}"})
                return
            zh_path = target_ctx.acl_dir / sec_map[sec_id]["zh"]
            zh_path.parent.mkdir(parents=True, exist_ok=True)
            existing_raw = zh_path.read_text(encoding="utf-8") if zh_path.exists() else ""
            preamble, _ = parse_blocks(existing_raw, "zh")

            if "raw_md" in data and data["raw_md"] is not None:
                raw_md = data["raw_md"].replace("\r\n", "\n")
                if not raw_md.endswith("\n"):
                    raw_md += "\n"
                zh_path.write_text(raw_md, encoding="utf-8")
                _, new_blocks = parse_blocks(raw_md, "zh")
            else:
                incoming = data.get("blocks")
                if not isinstance(incoming, list):
                    self._send_json(400, {"error": "Expected 'blocks' list or 'raw_md'"})
                    return
                new_blocks = [
                    {"block_id": b["block_id"], "content": norm_text(b.get("zh", b.get("content", "")))}
                    for b in incoming
                ]
                zh_path.write_text(serialize_blocks(preamble, new_blocks, "zh"), encoding="utf-8")

            rebuild_zh_full(target_ctx)
            with STATE_LOCK:
                state = (
                    json.loads(target_ctx.annotations_path.read_text(encoding="utf-8"))
                    if target_ctx.annotations_path.exists()
                    else {"baselines": {}, "dirty_blocks": {}, "annotations": []}
                )
                state.setdefault("baselines", {})
                state.setdefault("dirty_blocks", {})
                state.setdefault("annotations", [])
                recompute_dirty_for_section(state, sec_id, new_blocks)
                _save_state_unlocked(target_ctx, state)

            self._send_json(200, {"ok": True, "project": build_project_payload(target_ctx)})
            return

        if parsed.path == "/api/save_tex":
            target = data.get("target", "")
            extra_files = target_ctx.extra_tex_files
            if target in extra_files:
                raw_tex = data.get("raw_tex")
                if raw_tex is None:
                    self._send_json(400, {"error": "Expected 'raw_tex'"})
                    return
                txt = raw_tex.replace("\r\n", "\n")
                if not txt.endswith("\n"):
                    txt += "\n"
                extra_files[target].write_text(txt, encoding="utf-8")
            elif target in sec_map:
                tex_path = target_ctx.acl_dir / sec_map[target]["tex"]
                tex_path.parent.mkdir(parents=True, exist_ok=True)
                existing_raw = tex_path.read_text(encoding="utf-8") if tex_path.exists() else ""
                preamble, _ = parse_blocks(existing_raw, "tex")
                if "raw_tex" in data and data["raw_tex"] is not None:
                    txt = data["raw_tex"].replace("\r\n", "\n")
                    if not txt.endswith("\n"):
                        txt += "\n"
                    tex_path.write_text(txt, encoding="utf-8")
                else:
                    incoming = data.get("blocks")
                    if not isinstance(incoming, list):
                        self._send_json(400, {"error": "Expected 'blocks' list or 'raw_tex'"})
                        return
                    new_blocks = [
                        {"block_id": b["block_id"], "content": norm_text(b.get("tex", b.get("content", "")))}
                        for b in incoming
                    ]
                    tex_path.write_text(serialize_blocks(preamble, new_blocks, "tex"), encoding="utf-8")

                if data.get("mark_synced") and target in sec_map:
                    zh_path = target_ctx.acl_dir / sec_map[target]["zh"]
                    zraw = zh_path.read_text(encoding="utf-8") if zh_path.exists() else ""
                    _, zblocks = parse_blocks(zraw, "zh")
                    with STATE_LOCK:
                        state = (
                            json.loads(target_ctx.annotations_path.read_text(encoding="utf-8"))
                            if target_ctx.annotations_path.exists()
                            else {"baselines": {}, "dirty_blocks": {}, "annotations": []}
                        )
                        state.setdefault("baselines", {})
                        state.setdefault("dirty_blocks", {})
                        for zb in zblocks:
                            key = f"{target}:{zb['block_id']}"
                            state["baselines"][key] = norm_text(zb["content"])
                            state["dirty_blocks"].pop(key, None)
                        _save_state_unlocked(target_ctx, state)
            else:
                self._send_json(400, {"error": f"Unknown target: {target}"})
                return

            self._send_json(200, {"ok": True, "project": build_project_payload(target_ctx)})
            return

        if parsed.path == "/api/annotations":
            action = data.get("action", "")
            with STATE_LOCK:
                if not target_ctx.annotations_path.exists():
                    state = {"baselines": read_all_current_zh(target_ctx), "dirty_blocks": {}, "annotations": []}
                else:
                    state = json.loads(target_ctx.annotations_path.read_text(encoding="utf-8"))
                anns = state.setdefault("annotations", [])

                if action == "add":
                    comment = (data.get("comment") or "").strip()
                    if not comment:
                        self._send_json(400, {"error": "Annotation comment cannot be empty"})
                        return
                    item = {
                        "id": "ann_" + uuid.uuid4().hex[:10],
                        "section": data.get("section", ""),
                        "block_id": data.get("block_id", ""),
                        "selected_text": (data.get("selected_text") or "").strip(),
                        "comment": comment,
                        "resolution_note": (data.get("resolution_note") or "").strip(),
                        "status": "open",
                        "created_at": now_iso(),
                    }
                    anns.append(item)
                elif action == "update":
                    aid = data.get("id", "")
                    found = next((a for a in anns if a["id"] == aid), None)
                    if not found:
                        self._send_json(404, {"error": f"Annotation {aid} not found"})
                        return
                    if "comment" in data and data["comment"] is not None:
                        new_comment = str(data["comment"]).strip()
                        if not new_comment:
                            self._send_json(400, {"error": "Annotation comment cannot be empty"})
                            return
                        found["comment"] = new_comment
                    if "selected_text" in data and data["selected_text"] is not None:
                        found["selected_text"] = str(data["selected_text"]).strip()
                    if "resolution_note" in data and data["resolution_note"] is not None:
                        found["resolution_note"] = str(data["resolution_note"]).strip()
                    if "status" in data and data["status"] in ("open", "resolved"):
                        found["status"] = data["status"]
                        if data["status"] == "resolved":
                            found["resolved_at"] = now_iso()
                    found["updated_at"] = now_iso()
                elif action == "delete":
                    aid = data.get("id", "")
                    state["annotations"] = [a for a in anns if a["id"] != aid]
                else:
                    self._send_json(400, {"error": f"Unsupported action: {action}"})
                    return

                _save_state_unlocked(target_ctx, state)
                result_anns = state["annotations"]

            self._send_json(200, {"ok": True, "annotations": result_anns, "project": build_project_payload(target_ctx)})
            return

        if parsed.path == "/api/mark_synced":
            current_zh = read_all_current_zh(target_ctx)
            with STATE_LOCK:
                state = (
                    json.loads(target_ctx.annotations_path.read_text(encoding="utf-8"))
                    if target_ctx.annotations_path.exists()
                    else {"baselines": {}, "dirty_blocks": {}, "annotations": []}
                )
                state.setdefault("baselines", {})
                state.setdefault("dirty_blocks", {})
                if data.get("all"):
                    keys = list(state.get("dirty_blocks", {}).keys())
                else:
                    keys = data.get("keys") or []
                for k in keys:
                    if k in current_zh:
                        state["baselines"][k] = current_zh[k]
                    state.get("dirty_blocks", {}).pop(k, None)
                _save_state_unlocked(target_ctx, state)
            self._send_json(200, {"ok": True, "project": build_project_payload(target_ctx)})
            return

        if parsed.path == "/api/compile":
            res = compile_latex(target_ctx)
            self._send_json(200, res)
            return

        self._send_json(404, {"error": "Not found"})


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True

    def __init__(
        self,
        server_address: tuple[str, int],
        handler_cls: type[BaseHTTPRequestHandler],
        project_context: ProjectContext,
    ):
        self.project_context = project_context
        super().__init__(server_address, handler_cls)


def init_workspace(ctx: ProjectContext | None = None) -> None:
    c = ctx or get_active_context()
    if c.acl_dir.is_dir():
        rebuild_zh_full(c)
        load_or_init_state(c)


def create_server(host: str = "127.0.0.1", port: int = 8788, ctx: ProjectContext | None = None) -> ReusableThreadingHTTPServer:
    c = ctx or build_initial_context()
    set_active_context(c)
    init_workspace(c)
    return ReusableThreadingHTTPServer((host, port), StudioHandler, c)


def main() -> None:
    parser = argparse.ArgumentParser(description="PaperWriter Studio server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8788)
    parser.add_argument("--project-dir", default=None, help="Link/open a specific paper project directory")
    parser.add_argument("--library-dir", default=None, help="Override managed project library root directory")
    args = parser.parse_args()

    lib_override = Path(args.library_dir).expanduser() if args.library_dir else None
    ctx = build_initial_context(cli_project_dir=args.project_dir, library_dir_override=lib_override)
    server = create_server(args.host, args.port, ctx)
    print(
        f"PaperWriter Studio serving at http://{args.host}:{args.port} "
        f"(library: {ctx.library_dir}, active: {ctx.project_id} -> {ctx.acl_dir})",
        flush=True,
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
