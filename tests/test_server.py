"""Isolated integration tests for PaperWriter Studio backend APIs, multi-project library, categories, and file tree."""
from __future__ import annotations

import json
import threading
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import pytest

from paper_writer.server import ProjectContext, build_initial_context, create_server


def _make_fake_acl_project(root: Path) -> Path:
    (root / "sections").mkdir(parents=True, exist_ok=True)
    (root / "zh").mkdir(parents=True, exist_ok=True)
    (root / "figures").mkdir(parents=True, exist_ok=True)
    (root / "studio").mkdir(parents=True, exist_ok=True)
    (root / "build").mkdir(parents=True, exist_ok=True)

    (root / "main.tex").write_text(
        "\\documentclass{article}\n"
        "\\title{Demo Paper Title}\n"
        "\\begin{document}\n"
        "\\input{sections/introduction}\n"
        "\\end{document}\n",
        encoding="utf-8",
    )
    (root / "references.bib").write_text("@article{demo2026, title={Demo}}\n", encoding="utf-8")

    (root / "zh" / "introduction.md").write_text(
        "<!-- @block: intro-title -->\n### 1 Introduction\n\n"
        "<!-- @block: intro-p1 -->\n这是第一段测试中文内容。\n",
        encoding="utf-8",
    )
    (root / "sections" / "introduction.tex").write_text(
        "% @block: intro-title\n\\section{Introduction}\n\n"
        "% @block: intro-p1\nThis is the first English paragraph.\n",
        encoding="utf-8",
    )

    # Tiny valid PNG in figures/
    (root / "figures" / "fig1.png").write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 32)

    # Minimal valid PDF bytes + build log with page count
    pdf_bytes = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n" + (b"0" * 200)
    (root / "main.pdf").write_bytes(pdf_bytes)
    (root / "build" / "main.log").write_text("Output written on build/main.pdf (9 pages, 12345 bytes).\n", encoding="utf-8")
    return root


def _request(base_url: str, method: str, path: str, body: dict | None = None, headers: dict[str, str] | None = None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req_headers = dict(headers or {})
    if data is not None:
        req_headers.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(base_url + path, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, dict(resp.headers), resp.read()
    except urllib.error.HTTPError as err:
        return err.code, dict(err.headers), err.read()


@pytest.fixture()
def studio_server(tmp_path: Path):
    acl_dir = _make_fake_acl_project(tmp_path / "acl")
    lib_dir = tmp_path / "library"
    frontend_dir = Path(__file__).resolve().parents[1] / "frontend"
    ctx = ProjectContext(acl_dir=acl_dir, texlive_bin="", frontend_dir=frontend_dir, library_dir=lib_dir)
    srv = create_server("127.0.0.1", 0, ctx)
    port = srv.server_address[1]
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{port}", acl_dir, lib_dir
    finally:
        srv.shutdown()
        srv.server_close()
        thread.join(timeout=2.0)


def test_health_index_static_and_project_payload(studio_server) -> None:
    base_url, acl_dir, _ = studio_server

    status, _, body = _request(base_url, "GET", "/api/health")
    assert status == 200
    health = json.loads(body)
    assert health["ok"] is True
    assert health["acl_dir"] == str(acl_dir)

    status, headers, html = _request(base_url, "GET", "/")
    assert status == 200
    assert "text/html" in headers.get("Content-Type", "")
    assert b"/app_icon.png" in html
    assert b"/styles.css" in html
    assert b"/app.js" in html

    status, headers, js = _request(base_url, "GET", "/app.js")
    assert status == 200
    assert "javascript" in headers.get("Content-Type", "")
    assert b"copyPromptBtn" in js

    status, headers, css = _request(base_url, "GET", "/styles.css")
    assert status == 200
    assert "text/css" in headers.get("Content-Type", "")

    status, _, proj_bytes = _request(base_url, "GET", "/api/project")
    assert status == 200
    proj = json.loads(proj_bytes)
    assert proj["acl_dir"] == str(acl_dir)
    assert proj["pdf_info"]["exists"] is True
    assert proj["pdf_info"]["pages"] == 9
    intro = next(s for s in proj["sections"] if s["id"] == "introduction")
    assert [b["block_id"] for b in intro["blocks"]] == ["intro-title", "intro-p1"]
    assert intro["blocks"][1]["dirty"] is False


def test_save_zh_dirty_tracking_and_mark_synced(studio_server) -> None:
    base_url, acl_dir, _ = studio_server

    status, _, body = _request(
        base_url,
        "POST",
        "/api/save_zh",
        {
            "section": "introduction",
            "blocks": [
                {"block_id": "intro-title", "zh": "### 1 Introduction"},
                {"block_id": "intro-p1", "zh": "这是修改后的第一段中文。"},
            ],
        },
    )
    assert status == 200
    res = json.loads(body)
    assert res["ok"] is True
    assert "introduction:intro-p1" in res["project"]["dirty_blocks"]
    assert "这是修改后的第一段中文。" in (acl_dir / "zh_full.md").read_text(encoding="utf-8")

    status, _, body = _request(
        base_url,
        "POST",
        "/api/mark_synced",
        {"keys": ["introduction:intro-p1"]},
    )
    assert status == 200
    res = json.loads(body)
    assert "introduction:intro-p1" not in res["project"]["dirty_blocks"]


def test_save_tex_section_and_extra_files(studio_server) -> None:
    base_url, acl_dir, _ = studio_server

    status, _, _ = _request(
        base_url,
        "POST",
        "/api/save_tex",
        {
            "target": "introduction",
            "blocks": [
                {"block_id": "intro-title", "tex": "\\section{Introduction}"},
                {"block_id": "intro-p1", "tex": "Updated English text."},
            ],
            "mark_synced": True,
        },
    )
    assert status == 200
    assert "Updated English text." in (acl_dir / "sections" / "introduction.tex").read_text(encoding="utf-8")

    status, _, _ = _request(
        base_url,
        "POST",
        "/api/save_tex",
        {"target": "references.bib", "raw_tex": "@article{updated2026, title={Updated}}\n"},
    )
    assert status == 200
    assert "updated2026" in (acl_dir / "references.bib").read_text(encoding="utf-8")


def test_annotations_crud(studio_server) -> None:
    base_url, _, _ = studio_server

    status, _, body = _request(
        base_url,
        "POST",
        "/api/annotations",
        {
            "action": "add",
            "section": "introduction",
            "block_id": "intro-p1",
            "selected_text": "第一段",
            "comment": "请更精炼一些",
        },
    )
    assert status == 200
    anns = json.loads(body)["annotations"]
    assert len(anns) == 1
    aid = anns[0]["id"]
    assert anns[0]["status"] == "open"

    status, _, body = _request(
        base_url,
        "POST",
        "/api/annotations",
        {
            "action": "update",
            "id": aid,
            "status": "resolved",
            "resolution_note": "已精简表述",
        },
    )
    assert status == 200
    anns = json.loads(body)["annotations"]
    assert anns[0]["status"] == "resolved"
    assert anns[0]["resolution_note"] == "已精简表述"

    status, _, body = _request(
        base_url,
        "POST",
        "/api/annotations",
        {"action": "delete", "id": aid},
    )
    assert status == 200
    assert json.loads(body)["annotations"] == []


def test_pdf_full_and_range_streaming(studio_server) -> None:
    base_url, acl_dir, _ = studio_server
    expected = (acl_dir / "main.pdf").read_bytes()

    status, headers, _ = _request(base_url, "HEAD", "/api/pdf")
    assert status == 200
    assert headers.get("Accept-Ranges") == "bytes"
    assert int(headers.get("Content-Length", "0")) == len(expected)

    status, headers, content = _request(base_url, "GET", "/api/pdf")
    assert status == 200
    assert content == expected
    assert headers.get("Accept-Ranges") == "bytes"

    status, headers, chunk = _request(base_url, "GET", "/api/pdf", headers={"Range": "bytes=0-31"})
    assert status == 206
    assert chunk == expected[:32]
    assert headers.get("Content-Range") == f"bytes 0-31/{len(expected)}"


def test_multi_project_library_and_nested_categories(tmp_path: Path) -> None:
    ext_acl = _make_fake_acl_project(tmp_path / "external_paper")
    lib_dir = tmp_path / "library"
    frontend_dir = Path(__file__).resolve().parents[1] / "frontend"

    ctx = build_initial_context(cli_project_dir=str(ext_acl), library_dir_override=lib_dir, frontend_dir=frontend_dir)
    srv = create_server("127.0.0.1", 0, ctx)
    port = srv.server_address[1]
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    base_url = f"http://127.0.0.1:{port}"
    try:
        # 1. Initial linked project auto-registered
        status, _, body = _request(base_url, "GET", "/api/projects")
        assert status == 200
        lib_data = json.loads(body)
        assert len(lib_data["projects"]) == 1
        linked_id = lib_data["projects"][0]["id"]
        assert lib_data["projects"][0]["mode"] == "linked"

        # 2. Create nested category folder on disk
        status, _, body = _request(base_url, "POST", "/api/categories", {"path": "ACL 2026/Agents"})
        assert status == 200
        assert (lib_dir / "ACL 2026" / "Agents").is_dir()

        # 3. Create a brand-new managed bilingual paper inside the nested category
        status, _, body = _request(
            base_url,
            "POST",
            "/api/projects/create",
            {"title": "NewAgentPaper", "subtitle": "ICML 2026", "category": "ACL 2026/Agents"},
        )
        assert status == 200
        created = json.loads(body)
        new_pid = created["project_summary"]["id"]
        assert created["project_summary"]["mode"] == "managed"
        assert created["project_summary"]["category"] == "ACL 2026/Agents"
        assert len(created["project"]["sections"]) == 5
        assert (lib_dir / "ACL 2026" / "Agents" / new_pid / "main.tex").is_file()

        # 4. Move linked project into category, rename its display title
        status, _, _ = _request(base_url, "POST", f"/api/projects/{linked_id}/move", {"category": "ACL 2026"})
        assert status == 200
        assert (lib_dir / "ACL 2026" / linked_id / "meta.json").is_file()

        status, _, body = _request(
            base_url,
            "PATCH",
            f"/api/projects/{linked_id}",
            {"title": "External Paper Renamed", "subtitle": "ACL Preprint"},
        )
        assert status == 200
        assert json.loads(body)["project_summary"]["title"] == "External Paper Renamed"

        # 5. Switch active project back to linked project
        status, _, body = _request(base_url, "POST", f"/api/projects/{linked_id}/select", {})
        assert status == 200
        assert json.loads(body)["project"]["acl_dir"] == str(ext_acl.resolve())

        # 6. Rename category folder
        status, _, body = _request(
            base_url,
            "PATCH",
            "/api/categories",
            {"old_path": "ACL 2026/Agents", "new_path": "ACL 2026/LLM-Agents"},
        )
        assert status == 200
        assert (lib_dir / "ACL 2026" / "LLM-Agents" / new_pid / "main.tex").is_file()

        # 7. Delete parent category -> projects safely move to uncategorized root (not deleted!)
        status, _, body = _request(base_url, "DELETE", "/api/categories", {"path": "ACL 2026"})
        assert status == 200
        after_del = json.loads(body)
        assert len(after_del["projects"]) == 2
        assert all(p["category"] == "" for p in after_del["projects"])

        # 8. Unlink external project -> original files on disk MUST stay intact!
        status, _, _ = _request(base_url, "DELETE", f"/api/projects/{linked_id}")
        assert status == 200
        assert (ext_acl / "main.tex").is_file()
        assert (ext_acl / "sections" / "introduction.tex").is_file()
    finally:
        srv.shutdown()
        srv.server_close()
        thread.join(timeout=2.0)


def test_file_tree_and_filesystem_operations(studio_server) -> None:
    base_url, acl_dir, _ = studio_server

    # 1. File tree hides build/ by default, shows it with show_build=1
    status, _, body = _request(base_url, "GET", "/api/projects/__active__/tree")
    assert status == 200
    tree_data = json.loads(body)
    top_names = [n["name"] for n in tree_data["tree"]]
    assert "sections" in top_names
    assert "zh" in top_names
    assert "figures" in top_names
    assert "build" not in top_names

    status, _, body = _request(base_url, "GET", "/api/projects/__active__/tree?show_build=1")
    assert status == 200
    assert "build" in [n["name"] for n in json.loads(body)["tree"]]

    # 2. mkdir inside project
    status, _, _ = _request(base_url, "POST", "/api/projects/__active__/fs/mkdir", {"path": "figures/ablation"})
    assert status == 200
    assert (acl_dir / "figures" / "ablation").is_dir()

    # 3. create-file with create_paired_zh=True
    status, _, body = _request(
        base_url,
        "POST",
        "/api/projects/__active__/fs/create-file",
        {"path": "sections/discussion.tex", "create_paired_zh": True},
    )
    assert status == 200
    created = json.loads(body)
    assert created["paired_path"] == "zh/discussion.md"
    assert (acl_dir / "sections" / "discussion.tex").is_file()
    assert (acl_dir / "zh" / "discussion.md").is_file()
    assert any(s["id"] == "discussion" for s in created["project"]["sections"])

    # 4. Read and write arbitrary text file
    q_path = urllib.parse.quote("sections/discussion.tex")
    status, _, body = _request(base_url, "GET", f"/api/projects/__active__/file?path={q_path}")
    assert status == 200
    assert "@block: discussion-title" in json.loads(body)["content"]

    status, _, _ = _request(
        base_url,
        "POST",
        "/api/projects/__active__/file",
        {"path": "notes.md", "content": "# Scratch Notes\nHello"},
    )
    assert status == 200
    assert (acl_dir / "notes.md").read_text(encoding="utf-8") == "# Scratch Notes\nHello\n"

    # 5. Raw binary preview for figure image
    q_img = urllib.parse.quote("figures/fig1.png")
    status, headers, raw = _request(base_url, "GET", f"/api/projects/__active__/file?path={q_img}&raw=1")
    assert status == 200
    assert headers.get("Content-Type") == "image/png"
    assert raw.startswith(b"\x89PNG")

    # 6. Move file into folder, rename it, then delete it
    status, _, body = _request(
        base_url,
        "POST",
        "/api/projects/__active__/fs/move",
        {"src_path": "notes.md", "dest_dir": "figures/ablation"},
    )
    assert status == 200
    assert (acl_dir / "figures" / "ablation" / "notes.md").is_file()

    status, _, _ = _request(
        base_url,
        "POST",
        "/api/projects/__active__/fs/rename",
        {"old_path": "figures/ablation/notes.md", "new_path": "figures/ablation/readme.md"},
    )
    assert status == 200
    assert (acl_dir / "figures" / "ablation" / "readme.md").is_file()

    status, _, _ = _request(
        base_url,
        "POST",
        "/api/projects/__active__/fs/delete",
        {"path": "figures/ablation"},
    )
    assert status == 200
    assert not (acl_dir / "figures" / "ablation").exists()

    # 7. Path traversal MUST be rejected
    status, _, _ = _request(base_url, "POST", "/api/projects/__active__/fs/mkdir", {"path": "../escaped"})
    assert status == 400
    status, _, _ = _request(base_url, "GET", "/api/projects/__active__/file?path=../../etc/passwd")
    assert status == 400


def test_settings_sync_scroll_pdfjs_mime_and_synctex_parser(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    import gzip
    from paper_writer import config as pw_config

    monkeypatch.setattr(pw_config, "CONFIG_DIR", tmp_path / "cfg")
    monkeypatch.setattr(pw_config, "CONFIG_PATH", tmp_path / "cfg" / "settings.json")

    acl_dir = _make_fake_acl_project(tmp_path / "acl_sync")
    tex_file = (acl_dir / "sections" / "introduction.tex").resolve()
    # Write a synthetic SyncTeX v1 file mapping line 2 (intro-title) -> Page 1 and line 5 (intro-p1) -> Page 2
    synctex_content = "\n".join([
        "SyncTeX Version:1",
        f"Input:1:{tex_file}",
        "Output:pdf",
        "Magnification:1000",
        "Unit:1",
        "X Offset:0",
        "Y Offset:0",
        "Content:",
        "{1",
        "h1,2:4718592,9830400:1000000,655360,0",
        "h1,2:4718592,45000000:1000000,655360,0",
        "}",
        "{2",
        "h1,5:4718592,26214400:1000000,655360,0",
        "h1,5:4718592,46000000:1000000,655360,0",
        "}",
        "Postamble:",
    ]) + "\n"
    with gzip.open(acl_dir / "build" / "main.synctex.gz", "wt", encoding="utf-8") as fh:
        fh.write(synctex_content)

    frontend_dir = Path(__file__).resolve().parents[1] / "frontend"
    ctx = ProjectContext(acl_dir=acl_dir, texlive_bin="", frontend_dir=frontend_dir, library_dir=tmp_path / "lib")
    srv = create_server("127.0.0.1", 0, ctx)
    port = srv.server_address[1]
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    base_url = f"http://127.0.0.1:{port}"
    try:
        # 1. Settings default sync_scroll=True and persist toggle via PUT /api/settings
        status, _, body = _request(base_url, "GET", "/api/settings")
        assert status == 200
        assert json.loads(body)["sync_scroll"] is True

        status, _, body = _request(base_url, "PUT", "/api/settings", {"sync_scroll": False})
        assert status == 200
        assert json.loads(body)["sync_scroll"] is False

        status, _, body = _request(base_url, "GET", "/api/settings")
        assert status == 200
        assert json.loads(body)["sync_scroll"] is False

        # 2. PDF.js ES module & viewer served with JavaScript MIME type
        status, headers, mjs = _request(base_url, "GET", "/static/vendor/pdfjs/pdf.min.mjs")
        assert status == 200
        assert "javascript" in headers.get("Content-Type", "")
        assert len(mjs) > 10000

        status, headers, viewer_js = _request(base_url, "GET", "/static/pdf_viewer.js")
        assert status == 200
        assert "javascript" in headers.get("Content-Type", "")
        assert b"extractPageTextIndex" in viewer_js

        # 3. SyncTeX anchors populated on project blocks
        status, _, body = _request(base_url, "GET", "/api/project")
        assert status == 200
        proj = json.loads(body)
        intro = next(s for s in proj["sections"] if s["id"] == "introduction")
        by_id = {b["block_id"]: b for b in intro["blocks"]}
        assert by_id["intro-title"]["pdf_anchor"]["page"] == 1
        assert by_id["intro-title"]["pdf_anchor"]["source"] == "synctex"
        assert by_id["intro-p1"]["pdf_anchor"]["page"] == 2
        assert 0.3 <= by_id["intro-p1"]["pdf_anchor"]["y_frac"] <= 0.7
    finally:
        srv.shutdown()
        srv.server_close()
        thread.join(timeout=2.0)


def test_acl_demo_auto_seeding_and_missing_latexmk_handling(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from paper_writer import config as pw_config
    from paper_writer.server import compile_latex

    monkeypatch.setattr(pw_config, "CONFIG_DIR", tmp_path / "cfg")
    monkeypatch.setattr(pw_config, "CONFIG_PATH", tmp_path / "cfg" / "settings.json")
    monkeypatch.delenv("PAPER_WRITER_ACL_DIR", raising=False)
    monkeypatch.delenv("PAPER_WRITER_LIBRARY_DIR", raising=False)

    lib_dir = tmp_path / "fresh_library"
    frontend_dir = Path(__file__).resolve().parents[1] / "frontend"
    ctx = build_initial_context(library_dir_override=lib_dir, frontend_dir=frontend_dir)

    assert ctx.project_id == "acl-demo"
    assert ctx.mode == "managed"
    assert ctx.acl_dir == (lib_dir / "acl-demo").resolve()
    assert (ctx.acl_dir / "main.tex").is_file()
    assert (ctx.acl_dir / "main.pdf").is_file()
    sec_ids = [s["id"] for s in ctx.sections()]
    assert {"abstract", "introduction", "method", "experiments", "related_work", "conclusion", "limitations"}.issubset(set(sec_ids))

    # Missing latexmk should return a structured error instead of raising FileNotFoundError
    monkeypatch.setenv("PATH", "")
    ctx.texlive_bin = ""
    res = compile_latex(ctx)
    assert res["ok"] is False
    assert res["returncode"] == 127
    assert any("latexmk" in e for e in res["errors"])
