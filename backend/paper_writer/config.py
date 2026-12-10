"""Configuration and workspace path resolution for PaperWriter Studio."""
from __future__ import annotations

import glob
import json
import os
import shutil
import threading
from pathlib import Path
from typing import Any

APP_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIR = APP_ROOT / "frontend"
DEFAULT_DEMO_DIR = APP_ROOT / "examples" / "acl-demo"
CONFIG_DIR = Path(os.environ.get("PAPER_WRITER_CONFIG_DIR", "").strip() or (APP_ROOT / "config")).expanduser()
CONFIG_PATH = CONFIG_DIR / "settings.json"
DEFAULT_LIBRARY_DIR = APP_ROOT / "library"

DEFAULT_PREFERRED_PORT = 8788


def detect_default_texlive_bin() -> str:
    """Auto-detect an installed TeX Live / MacTeX / TinyTeX / MiKTeX bin directory if present."""
    found = shutil.which("latexmk")
    if found:
        return str(Path(found).resolve().parent)

    home = Path.home()
    candidates: list[Path] = [
        Path("/Library/TeX/texbin"),
        Path("/usr/texbin"),
        home / "Library" / "TinyTeX" / "bin" / "universal-darwin",
        home / ".TinyTeX" / "bin" / "x86_64-linux",
    ]

    for pattern in (
        str(home / "texlive" / "*" / "bin" / "*"),
        "/usr/local/texlive/*/bin/*",
        str(home / "Library" / "TinyTeX" / "bin" / "*"),
    ):
        matches = sorted(glob.glob(pattern), reverse=True)
        candidates.extend(Path(m) for m in matches)

    for cand in candidates:
        if cand.is_dir() and ((cand / "latexmk").exists() or (cand / "latexmk.exe").exists()):
            return str(cand)
    return ""


DEFAULT_SETTINGS: dict[str, Any] = {
    "library_dir": str(DEFAULT_LIBRARY_DIR),
    "active_project_id": "",
    "acl_dir": "",
    "texlive_bin": "",
    "preferred_port": DEFAULT_PREFERRED_PORT,
    "sync_scroll": True,
}

_CONFIG_LOCK = threading.RLock()


def load_settings() -> dict[str, Any]:
    with _CONFIG_LOCK:
        settings = dict(DEFAULT_SETTINGS)
        if CONFIG_PATH.exists():
            try:
                loaded = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    settings.update(loaded)
            except Exception:
                pass
        return settings


def save_settings(updates: dict[str, Any]) -> dict[str, Any]:
    with _CONFIG_LOCK:
        settings = dict(DEFAULT_SETTINGS)
        if CONFIG_PATH.exists():
            try:
                loaded = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    settings.update(loaded)
            except Exception:
                pass
        settings.update(updates)
        CONFIG_DIR.mkdir(parents=True, exist_ok=True)
        CONFIG_PATH.write_text(
            json.dumps(settings, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        return settings


def get_library_dir(override: str | Path | None = None) -> Path:
    if override:
        lib = Path(override).expanduser().resolve()
    else:
        env_dir = os.environ.get("PAPER_WRITER_LIBRARY_DIR", "").strip()
        if env_dir:
            lib = Path(env_dir).expanduser().resolve()
        else:
            settings = load_settings()
            raw = str(settings.get("library_dir") or DEFAULT_LIBRARY_DIR)
            lib = Path(raw).expanduser().resolve()
    lib.mkdir(parents=True, exist_ok=True)
    return lib


def resolve_acl_dir(cli_override: str | None = None) -> Path | None:
    if cli_override:
        return Path(cli_override).expanduser().resolve()
    env_dir = os.environ.get("PAPER_WRITER_ACL_DIR", "").strip()
    if env_dir:
        return Path(env_dir).expanduser().resolve()
    settings = load_settings()
    raw = str(settings.get("acl_dir") or "").strip()
    if raw:
        return Path(raw).expanduser().resolve()
    return None


def resolve_texlive_bin() -> str:
    env_bin = os.environ.get("PAPER_WRITER_TEXLIVE_BIN", "").strip()
    if env_bin:
        return env_bin
    settings = load_settings()
    configured = str(settings.get("texlive_bin") or "").strip()
    if configured:
        return configured
    return detect_default_texlive_bin()
