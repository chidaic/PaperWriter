/* PaperWriter Studio Frontend — Multi-Project Library, File Tree, Bilingual Studio, and 3-Way PDF Sync */
import { PdfViewer } from "/static/pdf_viewer.js";

const SVG = {
  folder: `<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
  folderPlus: `<svg class="icon icon-xs" viewBox="0 0 24 24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>`,
  filePlus: `<svg class="icon icon-xs" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg>`,
  file: `<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
  image: `<svg class="icon icon-sm" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
  layers: `<svg class="icon icon-sm" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
  inbox: `<svg class="icon icon-sm" viewBox="0 0 24 24"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>`,
  edit: `<svg class="icon icon-xs" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
  trash: `<svg class="icon icon-xs" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`,
  move: `<svg class="icon icon-xs" viewBox="0 0 24 24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><polyline points="12 11 15 14 12 17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>`,
  chevDown: `<svg class="icon icon-xs" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>`,
  chevRight: `<svg class="icon icon-xs" viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg>`,
};

const state = {
  // Multi-project library state
  libraryDir: "",
  projects: [],
  categories: [],
  activeCategory: "__all__", // "__all__" | "__uncategorized__" | "<category-path>"
  activeProjectId: null,
  sideTab: "sections", // "projects" | "sections" | "files"
  draggedProjectId: null,

  // Active project workspace state
  project: null,
  activeSection: null,
  activeExtraFile: null, // null | "main.tex" | "references.bib"
  activeTreeFile: null,  // null | { path, name, content } for arbitrary text file from file tree
  activeBlockId: null,
  layoutMode: "zh-pdf",  // "zh-pdf" | "zh-tex" | "three"
  zhView: "cards",       // "cards" | "raw"
  texView: "cards",      // "cards" | "raw"
  unsavedZh: false,
  unsavedTex: false,
  unsavedTreeFile: false,
  openAnnFormBlock: null,
  annDraftQuote: "",
  editingAnnId: null,
  editDraftQuote: "",
  focusedAnnId: null,
  lastSelectionByBlock: {},
  compiling: false,
  refreshing: false,
  lastAutoSyncCheckAt: 0,

  // Settings & 3-way sync state (default ON)
  settings: null,
  syncScroll: true,
  pdfPageIndex: [],
  blockAnchors: new Map(),   // "secId:blockId" -> { secId, blockId, page, yFrac, xFrac, pagePos, source }
  pageBlocksMap: new Map(),  // pageNum -> Array<{ secId, blockId, yFrac, xFrac }>
  loadedPdfSig: "",          // "<projectId>:<mtime>"

  // File tree state
  fileTree: [],
  fileTreeDirs: [],
  showBuildDir: false,
  collapsedTreeDirs: new Set(["studio", "build"]),
  draggedTreePath: null,
  previewRelPath: null,

  // Modal state
  categoryModalMode: "create",
  categoryRenameOldPath: "",
  movingProjectId: null,
  renamingProjectId: null,
  addProjectTab: "link", // "link" | "create"
  fsModalMode: "create-file", // "create-file" | "mkdir" | "rename" | "move"
  fsModalTargetPath: "",
};

// ===== Utilities =====
function escHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(msg, ms = 2600) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove("show"), ms);
}

async function apiJson(url, opts = {}) {
  const res = await fetch(url, {
    cache: "no-store",
    ...opts,
    headers: {
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    throw new Error(data.error || data.detail || `HTTP ${res.status}`);
  }
  return data;
}

const apiGet = (url) => apiJson(url);
const apiPost = (url, body) => apiJson(url, { method: "POST", body: JSON.stringify(body ?? {}) });

function hasNativeBridge() {
  return Boolean(window.webkit?.messageHandlers?.nativeBridge);
}

function postNative(action, payload = {}) {
  if (hasNativeBridge()) {
    window.webkit.messageHandlers.nativeBridge.postMessage({ action, ...payload });
    return true;
  }
  return false;
}

function activeProjectKey() {
  return state.activeProjectId || "__active__";
}

function getCurrentCategoryForCreate() {
  if (state.activeCategory === "__all__" || state.activeCategory === "__uncategorized__") return "";
  return state.activeCategory;
}

function openModal(id) {
  document.getElementById(id)?.classList.remove("hidden");
}
function closeModal(id) {
  document.getElementById(id)?.classList.add("hidden");
}

// Native macOS folder picker callbacks
window.__paperWriterDirPicked = function (dirPath, target) {
  if (!dirPath) return;
  if (target === "linkProject") {
    const inp = document.getElementById("linkProjectPathInput");
    if (inp) inp.value = dirPath;
  }
};

window.__paperWriterQuickLinkDir = function (dirPath) {
  if (!dirPath) return false;
  openAddProjectModal("link", dirPath);
  return true;
};

// ===== Sidebar Tab Switching =====
function setSideTab(tab) {
  state.sideTab = tab;
  document.getElementById("tabProjectsBtn").classList.toggle("active", tab === "projects");
  document.getElementById("tabSectionsBtn").classList.toggle("active", tab === "sections");
  document.getElementById("tabFilesBtn").classList.toggle("active", tab === "files");

  document.getElementById("projectsPanel").classList.toggle("hidden", tab !== "projects");
  document.getElementById("sectionsPanel").classList.toggle("hidden", tab !== "sections");
  document.getElementById("filesPanel").classList.toggle("hidden", tab !== "files");

  if (tab === "files" && state.project?.exists) {
    refreshFileTree();
  }
}

// ===== Multi-Project Library & Category Tree =====
async function refreshLibrary() {
  const data = await apiGet("/api/projects");
  state.libraryDir = data.library_dir || "";
  state.projects = data.projects || [];
  state.categories = data.categories || [];
  if (data.active_project_id) state.activeProjectId = data.active_project_id;

  if (
    state.activeCategory !== "__all__" &&
    state.activeCategory !== "__uncategorized__" &&
    !state.categories.some((c) => c.path === state.activeCategory)
  ) {
    state.activeCategory = "__all__";
  }
  renderCategoryTree();
  renderProjectList();
}

function renderCategoryTree() {
  const tree = document.getElementById("categoryTree");
  const totalCount = state.projects.length;
  const uncatCount = state.projects.filter((p) => !p.category).length;
  const isCustomActive =
    state.activeCategory !== "__all__" && state.activeCategory !== "__uncategorized__";

  let html = `
    <div class="cat-header-row">
      <span>分类目录</span>
      <span class="cat-head-actions">
        <button type="button" class="cat-head-btn" id="inlineNewCatBtn">+ 新建</button>
        ${
          isCustomActive
            ? `<button type="button" class="cat-head-btn" id="inlineRenameCatBtn">重命名</button>
               <button type="button" class="cat-head-btn danger" id="inlineDelCatBtn">删除</button>`
            : ""
        }
      </span>
    </div>
    <div class="cat-row ${state.activeCategory === "__all__" ? "active" : ""}" data-cat="__all__">
      <div class="cat-row-left">${SVG.layers}<span class="cat-name">全部项目</span></div>
      <span class="cat-count">${totalCount}</span>
    </div>
    <div class="cat-row ${state.activeCategory === "__uncategorized__" ? "active" : ""}" data-cat="__uncategorized__" data-drop-cat="">
      <div class="cat-row-left">${SVG.inbox}<span class="cat-name">未分类</span></div>
      <span class="cat-count">${uncatCount}</span>
    </div>
  `;

  for (const c of state.categories) {
    const active = state.activeCategory === c.path;
    const padLeft = 8 + (c.depth || 0) * 14;
    html += `
      <div class="cat-row ${active ? "active" : ""}" style="padding-left:${padLeft}px;" data-cat="${escHtml(c.path)}" data-drop-cat="${escHtml(c.path)}">
        <div class="cat-row-left">${SVG.folder}<span class="cat-name" title="${escHtml(c.path)}">${escHtml(c.name)}</span></div>
        <span class="cat-count">${c.total_count}</span>
        <span class="cat-actions">
          <button type="button" class="btn btn-ghost btn-icon-sm" data-rename-cat="${escHtml(c.path)}" title="重命名分类">${SVG.edit}</button>
          <button type="button" class="btn btn-ghost btn-icon-sm" data-del-cat="${escHtml(c.path)}" title="删除分类（论文会安全移回未分类）" style="color:var(--red);">${SVG.trash}</button>
        </span>
      </div>`;
  }
  tree.innerHTML = html;

  document.getElementById("inlineNewCatBtn")?.addEventListener("click", () => {
    const prefix = getCurrentCategoryForCreate();
    openCategoryModal("create", prefix ? `${prefix}/` : "");
  });
  document.getElementById("inlineRenameCatBtn")?.addEventListener("click", () => {
    if (isCustomActive) openCategoryModal("rename", state.activeCategory);
  });
  document.getElementById("inlineDelCatBtn")?.addEventListener("click", () => {
    if (isCustomActive) confirmDeleteCategory(state.activeCategory);
  });

  tree.querySelectorAll(".cat-row").forEach((row) => {
    row.addEventListener("click", () => {
      state.activeCategory = row.dataset.cat;
      renderCategoryTree();
      renderProjectList();
    });

    if ("dropCat" in row.dataset) {
      row.addEventListener("dragover", (e) => {
        if (!state.draggedProjectId) return;
        e.preventDefault();
        row.classList.add("drag-over");
      });
      row.addEventListener("dragleave", () => row.classList.remove("drag-over"));
      row.addEventListener("drop", async (e) => {
        e.preventDefault();
        row.classList.remove("drag-over");
        const pid = state.draggedProjectId || e.dataTransfer?.getData("text/project-id");
        state.draggedProjectId = null;
        if (!pid) return;
        const targetCat = row.dataset.dropCat || "";
        try {
          await apiPost(`/api/projects/${encodeURIComponent(pid)}/move`, { category: targetCat });
          await refreshLibrary();
          showToast(targetCat ? `已移动到「${targetCat}」` : "已移至「未分类」");
        } catch (err) {
          showToast(`移动失败: ${err.message}`, 3600);
        }
      });
    }
  });

  tree.querySelectorAll("[data-rename-cat]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openCategoryModal("rename", btn.dataset.renameCat);
    });
  });
  tree.querySelectorAll("[data-del-cat]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      confirmDeleteCategory(btn.dataset.delCat);
    });
  });
}

function renderProjectList() {
  const container = document.getElementById("projectList");
  const query = (document.getElementById("projectSearchInput")?.value || "").trim().toLowerCase();

  let list = state.projects;
  if (state.activeCategory === "__uncategorized__") {
    list = list.filter((p) => !p.category);
    document.getElementById("projectListHeading").textContent = "项目列表 · 未分类";
  } else if (state.activeCategory !== "__all__") {
    list = list.filter(
      (p) => p.category === state.activeCategory || p.category.startsWith(`${state.activeCategory}/`)
    );
    document.getElementById("projectListHeading").textContent = `项目列表 · ${state.activeCategory.split("/").pop()}`;
  } else {
    document.getElementById("projectListHeading").textContent = "全部项目";
  }

  const filtered = list.filter(
    (p) =>
      !query ||
      (p.title || "").toLowerCase().includes(query) ||
      (p.subtitle || "").toLowerCase().includes(query) ||
      (p.id || "").toLowerCase().includes(query)
  );
  document.getElementById("projectListCount").textContent = String(filtered.length);

  if (!filtered.length) {
    container.innerHTML = `<div style="padding:18px 8px;text-align:center;color:var(--subtle);font-size:12px;line-height:1.5;">
      ${state.projects.length ? "当前分类下暂无项目，可拖动项目卡片归类或点击「+ 项目」" : "项目库为空，点击右上角「+ 项目」新建或关联论文目录"}
    </div>`;
    return;
  }

  container.innerHTML = filtered
    .map((p) => {
      const active = p.id === state.activeProjectId;
      const modeBadge =
        p.mode === "linked"
          ? `<span class="badge badge-linked" title="原地关联：${escHtml(p.source_dir)}">关联</span>`
          : `<span class="badge badge-managed" title="托管库项目">托管</span>`;
      const catBadge =
        state.activeCategory === "__all__" && p.category
          ? `<span class="badge badge-cat" title="${escHtml(p.category)}">${escHtml(p.category.split("/").pop())}</span>`
          : "";
      return `
        <div class="proj-item ${active ? "active" : ""}" draggable="true" data-proj-id="${escHtml(p.id)}" title="${escHtml(p.source_dir)}">
          <div class="proj-top-row">
            <span class="proj-title">${escHtml(p.title)}</span>
          </div>
          <div class="proj-sub">${escHtml(p.subtitle || p.source_dir)}</div>
          <div class="proj-badges">
            ${modeBadge}
            ${catBadge}
            ${!p.exists ? `<span class="badge badge-warn">目录缺失</span>` : ""}
            <span class="badge">${p.section_count || 0}节</span>
            ${p.pages ? `<span class="badge">${p.pages}P</span>` : ""}
            ${p.dirty_count ? `<span class="mini-badge mb-dirty">${p.dirty_count}改</span>` : ""}
            ${p.open_annotation_count ? `<span class="mini-badge mb-ann">${p.open_annotation_count}注</span>` : ""}
          </div>
          <div class="proj-item-actions">
            <button type="button" class="btn btn-ghost btn-icon-sm" data-move-proj="${escHtml(p.id)}" title="移动到分类文件夹">${SVG.move}</button>
            <button type="button" class="btn btn-ghost btn-icon-sm" data-rename-proj="${escHtml(p.id)}" title="重命名项目">${SVG.edit}</button>
            <button type="button" class="btn btn-ghost btn-icon-sm" data-reveal-proj="${escHtml(p.id)}" title="在 Finder 中打开">${SVG.folder}</button>
            <button type="button" class="btn btn-ghost btn-icon-sm" data-del-proj="${escHtml(p.id)}" style="color:var(--red);" title="${p.mode === "linked" ? "取消关联（不删除原文件）" : "删除托管项目"}">${SVG.trash}</button>
          </div>
        </div>`;
    })
    .join("");

  container.querySelectorAll(".proj-item").forEach((el) => {
    el.addEventListener("click", () => switchActiveProject(el.dataset.projId));
    el.addEventListener("dragstart", (e) => {
      state.draggedProjectId = el.dataset.projId;
      el.classList.add("dragging");
      e.dataTransfer.setData("text/project-id", el.dataset.projId);
      e.dataTransfer.effectAllowed = "move";
    });
    el.addEventListener("dragend", () => {
      el.classList.remove("dragging");
      state.draggedProjectId = null;
    });
  });

  container.querySelectorAll("[data-move-proj]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openMoveProjectModal(btn.dataset.moveProj);
    });
  });
  container.querySelectorAll("[data-rename-proj]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openRenameProjectModal(btn.dataset.renameProj);
    });
  });
  container.querySelectorAll("[data-reveal-proj]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      try {
        await apiPost(`/api/projects/${encodeURIComponent(btn.dataset.revealProj)}/reveal`, {});
      } catch (err) {
        showToast(err.message, 3200);
      }
    });
  });
  container.querySelectorAll("[data-del-proj]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const pid = btn.dataset.delProj;
      const p = state.projects.find((x) => x.id === pid);
      if (!p) return;
      const msg =
        p.mode === "linked"
          ? `确定将关联项目「${p.title}」从项目库移除吗？\n\n原目录 (${p.source_dir}) 中的任何论文文件都不会被删除。`
          : `确定删除托管项目「${p.title}」吗？\n\n这会删除 library/ 下的该项目文件夹及其内容，操作不可撤销。`;
      if (!confirm(msg)) return;
      try {
        const res = await apiJson(`/api/projects/${encodeURIComponent(pid)}`, { method: "DELETE" });
        state.projects = res.projects || [];
        state.categories = res.categories || [];
        state.activeProjectId = res.active_project_id || null;
        applyLoadedProject(res.project, true);
        renderCategoryTree();
        renderProjectList();
        showToast(p.mode === "linked" ? "已取消项目关联" : "已删除项目");
      } catch (err) {
        showToast(err.message, 3600);
      }
    });
  });
}

async function switchActiveProject(projectId) {
  if (!projectId) return;
  if (projectId === state.activeProjectId && state.project) {
    setSideTab("sections");
    return;
  }
  await saveAllDirtyEditors();
  try {
    const res = await apiPost(`/api/projects/${encodeURIComponent(projectId)}/select`, {});
    state.activeProjectId = res.active_project_id || projectId;
    state.projects = res.projects || state.projects;
    state.categories = res.categories || state.categories;
    applyLoadedProject(res.project, true);
    renderCategoryTree();
    renderProjectList();
    refreshFileTree();
    showToast(`已切换到「${res.project.title}」`);
  } catch (err) {
    showToast(`切换项目失败: ${err.message}`, 3600);
  }
}

function applyLoadedProject(proj, forceReloadPdf = false) {
  state.project = proj;
  if (proj?.project_id) state.activeProjectId = proj.project_id;
  state.activeExtraFile = null;
  state.activeTreeFile = null;
  state.activeBlockId = null;
  state.openAnnFormBlock = null;
  state.editingAnnId = null;
  state.editDraftQuote = "";
  state.focusedAnnId = null;
  state.unsavedZh = false;
  state.unsavedTex = false;
  state.unsavedTreeFile = false;

  const secs = proj?.sections || [];
  if (secs.length) {
    const keep = secs.find((s) => s.id === state.activeSection);
    const intro = secs.find((s) => s.id === "introduction");
    state.activeSection = keep ? keep.id : (intro ? intro.id : secs[0].id);
  } else {
    state.activeSection = null;
  }

  refreshAll();
  refreshPdf(forceReloadPdf);
}

// ===== Category & Project Modals =====
function populateCategorySelect(selectEl, selectedValue = "") {
  selectEl.innerHTML =
    `<option value="">未分类（项目库根目录）</option>` +
    state.categories
      .map(
        (c) =>
          `<option value="${escHtml(c.path)}" ${c.path === selectedValue ? "selected" : ""}>${"&nbsp;&nbsp;".repeat(c.depth || 0)}${escHtml(c.path)}</option>`
      )
      .join("");
}

function openCategoryModal(mode, initialValue = "") {
  state.categoryModalMode = mode;
  state.categoryRenameOldPath = mode === "rename" ? initialValue : "";
  document.getElementById("categoryModalTitle").textContent =
    mode === "rename" ? `重命名分类「${initialValue}」` : "新建分类文件夹";
  const inp = document.getElementById("categoryNameInput");
  inp.value = initialValue;
  openModal("categoryModal");
  setTimeout(() => {
    inp.focus();
    inp.setSelectionRange(inp.value.length, inp.value.length);
  }, 30);
}

async function submitCategoryModal() {
  const val = document.getElementById("categoryNameInput").value.trim();
  if (!val) return showToast("请输入分类名称");
  try {
    if (state.categoryModalMode === "rename") {
      const oldPath = state.categoryRenameOldPath;
      if (val === oldPath) {
        closeModal("categoryModal");
        return;
      }
      const res = await apiJson("/api/categories", {
        method: "PATCH",
        body: JSON.stringify({ old_path: oldPath, new_path: val }),
      });
      if (state.activeCategory === oldPath) state.activeCategory = res.path;
      showToast(`分类已重命名为「${res.path}」`);
    } else {
      const res = await apiPost("/api/categories", { path: val });
      state.activeCategory = res.path;
      showToast(`已创建分类文件夹「${res.path}」`);
    }
    closeModal("categoryModal");
    await refreshLibrary();
  } catch (err) {
    showToast(err.message, 3600);
  }
}

async function confirmDeleteCategory(path) {
  if (!confirm(`确定删除分类文件夹「${path}」吗？其中的论文项目不会被删除，将自动移回“未分类”。`)) return;
  try {
    await apiJson("/api/categories", { method: "DELETE", body: JSON.stringify({ path }) });
    if (state.activeCategory === path) state.activeCategory = "__all__";
    await refreshLibrary();
    showToast(`已删除分类「${path}」`);
  } catch (err) {
    showToast(err.message, 3600);
  }
}

function openMoveProjectModal(projectId) {
  const p = state.projects.find((x) => x.id === projectId);
  if (!p) return;
  state.movingProjectId = projectId;
  document.getElementById("moveProjectTitleHint").textContent = `论文项目：《${p.title}》`;
  populateCategorySelect(document.getElementById("moveProjectCategorySelect"), p.category || "");
  document.getElementById("moveProjectNewCatInput").value = "";
  openModal("moveProjectModal");
}

async function submitMoveProjectModal() {
  if (!state.movingProjectId) return;
  const custom = document.getElementById("moveProjectNewCatInput").value.trim();
  const selected = document.getElementById("moveProjectCategorySelect").value;
  const targetCat = custom || selected;
  try {
    await apiPost(`/api/projects/${encodeURIComponent(state.movingProjectId)}/move`, { category: targetCat });
    closeModal("moveProjectModal");
    await refreshLibrary();
    showToast(targetCat ? `已移动到「${targetCat}」` : "已移至「未分类」");
  } catch (err) {
    showToast(err.message, 3600);
  }
}

function setAddProjectTab(tab) {
  state.addProjectTab = tab;
  document.querySelectorAll("#addProjectTabs button").forEach((b) => {
    b.classList.toggle("active", b.dataset.aptab === tab);
  });
  document.getElementById("ap-tab-link").style.display = tab === "link" ? "block" : "none";
  document.getElementById("ap-tab-create").style.display = tab === "create" ? "block" : "none";
  document.getElementById("confirmAddProjectBtn").textContent = tab === "link" ? "接入项目" : "创建论文项目";
}

function openAddProjectModal(tab = "link", presetPath = "") {
  const curCat = getCurrentCategoryForCreate();
  populateCategorySelect(document.getElementById("linkProjectCatSelect"), curCat);
  populateCategorySelect(document.getElementById("newProjectCatSelect"), curCat);
  document.getElementById("linkProjectPathInput").value = presetPath || "";
  document.getElementById("linkProjectTitleInput").value = "";
  document.getElementById("newProjectTitleInput").value = "";
  setAddProjectTab(tab);
  openModal("addProjectModal");
}

async function submitAddProjectModal() {
  await saveAllDirtyEditors();
  try {
    if (state.addProjectTab === "link") {
      const sourcePath = document.getElementById("linkProjectPathInput").value.trim();
      if (!sourcePath) return showToast("请输入或选择本地论文目录路径");
      const title = document.getElementById("linkProjectTitleInput").value.trim();
      const subtitle = document.getElementById("linkProjectSubInput").value.trim();
      const category = document.getElementById("linkProjectCatSelect").value;
      const copyFiles = document.querySelector('input[name="linkMode"]:checked')?.value === "copy";
      const res = await apiPost("/api/projects/link", {
        source_path: sourcePath,
        title,
        subtitle,
        category,
        copy_files: copyFiles,
      });
      closeModal("addProjectModal");
      state.projects = res.projects || [];
      state.categories = res.categories || [];
      applyLoadedProject(res.project, true);
      renderCategoryTree();
      renderProjectList();
      refreshFileTree();
      setSideTab("sections");
      showToast(`已接入论文项目「${res.project.title}」`);
    } else {
      const title = document.getElementById("newProjectTitleInput").value.trim();
      if (!title) return showToast("请输入论文项目名称");
      const subtitle = document.getElementById("newProjectSubInput").value.trim();
      const category = document.getElementById("newProjectCatSelect").value;
      const res = await apiPost("/api/projects/create", { title, subtitle, category });
      closeModal("addProjectModal");
      state.projects = res.projects || [];
      state.categories = res.categories || [];
      applyLoadedProject(res.project, true);
      renderCategoryTree();
      renderProjectList();
      refreshFileTree();
      setSideTab("sections");
      showToast(`已新建双语论文项目「${res.project.title}」`);
    }
  } catch (err) {
    showToast(err.message, 3800);
  }
}

function openRenameProjectModal(projectId) {
  const p = state.projects.find((x) => x.id === projectId);
  if (!p) return;
  state.renamingProjectId = projectId;
  document.getElementById("renameProjectTitleInput").value = p.title || "";
  document.getElementById("renameProjectSubInput").value = p.subtitle || "";
  openModal("renameProjectModal");
}

async function submitRenameProjectModal() {
  if (!state.renamingProjectId) return;
  const title = document.getElementById("renameProjectTitleInput").value.trim();
  const subtitle = document.getElementById("renameProjectSubInput").value.trim();
  if (!title) return showToast("项目名称不能为空");
  try {
    const res = await apiJson(`/api/projects/${encodeURIComponent(state.renamingProjectId)}`, {
      method: "PATCH",
      body: JSON.stringify({ title, subtitle }),
    });
    closeModal("renameProjectModal");
    state.projects = res.projects || [];
    state.categories = res.categories || [];
    if (res.project && state.activeProjectId === state.renamingProjectId) {
      state.project = res.project;
      renderBrandHeader();
    }
    renderCategoryTree();
    renderProjectList();
    showToast("项目信息已更新");
  } catch (err) {
    showToast(err.message, 3600);
  }
}

// ===== Per-Project Real File Tree Explorer =====
async function refreshFileTree() {
  if (!state.project?.exists) {
    state.fileTree = [];
    state.fileTreeDirs = [];
    renderFileTree();
    return;
  }
  try {
    const q = state.showBuildDir ? "?show_build=1" : "";
    const res = await apiGet(`/api/projects/${encodeURIComponent(activeProjectKey())}/tree${q}`);
    state.fileTree = res.tree || [];
    state.fileTreeDirs = res.dirs || [];
    document.getElementById("treeRootLabel").textContent = (res.source_dir || "").split("/").pop() || "/";
    document.getElementById("treeRootDrop").title = `项目根目录：${res.source_dir}\n拖入文件或文件夹可移回根目录`;
    renderFileTree();
  } catch (err) {
    showToast(`加载文件树失败: ${err.message}`, 3200);
  }
}

function fileIconHtml(node) {
  if (node.kind === "dir") return `<span class="ft-icon-dir">${SVG.folder}</span>`;
  const ext = (node.ext || "").toLowerCase();
  if (ext === ".tex" || ext === ".sty" || ext === ".cls") return `<span class="ft-icon-tex">${SVG.file}</span>`;
  if (ext === ".md") return `<span class="ft-icon-md">${SVG.file}</span>`;
  if (ext === ".bib" || ext === ".bst") return `<span class="ft-icon-bib">${SVG.file}</span>`;
  if (node.is_image) return `<span class="ft-icon-img">${SVG.image}</span>`;
  if (node.is_pdf) return `<span class="ft-icon-pdf">${SVG.file}</span>`;
  return `<span class="ft-icon-file">${SVG.file}</span>`;
}

function renderTreeNodesHtml(nodes, depth = 0) {
  let html = "";
  for (const n of nodes) {
    const pad = 6 + depth * 14;
    if (n.kind === "dir") {
      const collapsed = state.collapsedTreeDirs.has(n.path);
      html += `
        <div class="tree-row is-dir" style="padding-left:${pad}px;" draggable="true"
             data-tree-path="${escHtml(n.path)}" data-tree-kind="dir" data-drop-dir="${escHtml(n.path)}">
          <div class="tree-left">
            <span class="tree-chev">${collapsed ? SVG.chevRight : SVG.chevDown}</span>
            ${fileIconHtml(n)}
            <span class="tree-name" title="${escHtml(n.path)}">${escHtml(n.name)}</span>
          </div>
          <span class="cat-count">${n.child_count}</span>
          <span class="tree-actions">
            <button type="button" class="btn btn-ghost btn-icon-sm" data-fs-newfile="${escHtml(n.path)}" title="在此新建文件">${SVG.filePlus}</button>
            <button type="button" class="btn btn-ghost btn-icon-sm" data-fs-mkdir="${escHtml(n.path)}" title="在此新建子目录">${SVG.folderPlus}</button>
            <button type="button" class="btn btn-ghost btn-icon-sm" data-fs-rename="${escHtml(n.path)}" title="重命名">${SVG.edit}</button>
            <button type="button" class="btn btn-ghost btn-icon-sm" data-fs-move="${escHtml(n.path)}" title="移动目录">${SVG.move}</button>
            <button type="button" class="btn btn-ghost btn-icon-sm" data-fs-del="${escHtml(n.path)}" style="color:var(--red);" title="删除文件夹">${SVG.trash}</button>
          </span>
        </div>`;
      if (!collapsed && n.children && n.children.length) {
        html += renderTreeNodesHtml(n.children, depth + 1);
      }
    } else {
      const isSelected =
        (state.activeTreeFile && state.activeTreeFile.path === n.path) ||
        (state.activeExtraFile && state.activeExtraFile === n.path);
      html += `
        <div class="tree-row ${isSelected ? "active" : ""}" style="padding-left:${pad + 14}px;" draggable="true"
             data-tree-path="${escHtml(n.path)}" data-tree-kind="file"
             data-sec-id="${escHtml(n.section_id || "")}" data-sec-side="${escHtml(n.section_side || "")}"
             data-is-img="${n.is_image ? "1" : "0"}" data-is-pdf="${n.is_pdf ? "1" : "0"}" data-is-text="${n.is_text ? "1" : "0"}">
          <div class="tree-left">
            ${fileIconHtml(n)}
            <span class="tree-name" title="${escHtml(n.path)}">${escHtml(n.name)}</span>
            ${n.section_id ? `<span class="tree-tag">1:1</span>` : ""}
          </div>
          <span class="tree-actions">
            <button type="button" class="btn btn-ghost btn-icon-sm" data-fs-rename="${escHtml(n.path)}" title="重命名">${SVG.edit}</button>
            <button type="button" class="btn btn-ghost btn-icon-sm" data-fs-move="${escHtml(n.path)}" title="移动到目录">${SVG.move}</button>
            <button type="button" class="btn btn-ghost btn-icon-sm" data-fs-reveal="${escHtml(n.path)}" title="在 Finder 中定位">${SVG.folder}</button>
            <button type="button" class="btn btn-ghost btn-icon-sm" data-fs-del="${escHtml(n.path)}" style="color:var(--red);" title="删除文件">${SVG.trash}</button>
          </span>
        </div>`;
    }
  }
  return html;
}

function renderFileTree() {
  const rootEl = document.getElementById("fileTreeRoot");
  const buildBtn = document.getElementById("fsToggleBuildBtn");
  buildBtn.style.background = state.showBuildDir ? "var(--green-soft)" : "";
  buildBtn.style.color = state.showBuildDir ? "var(--green)" : "";

  if (!state.fileTree.length) {
    rootEl.innerHTML = `<div style="padding:18px 8px;text-align:center;color:var(--subtle);font-size:12px;">目录为空</div>`;
    return;
  }
  rootEl.innerHTML = renderTreeNodesHtml(state.fileTree, 0);

  rootEl.querySelectorAll(".tree-row").forEach((row) => {
    const relPath = row.dataset.treePath;
    const kind = row.dataset.treeKind;

    row.addEventListener("click", () => {
      if (kind === "dir") {
        if (state.collapsedTreeDirs.has(relPath)) state.collapsedTreeDirs.delete(relPath);
        else state.collapsedTreeDirs.add(relPath);
        renderFileTree();
      } else {
        openTreeFileItem({
          path: relPath,
          section_id: row.dataset.secId || null,
          section_side: row.dataset.secSide || null,
          is_image: row.dataset.isImg === "1",
          is_pdf: row.dataset.isPdf === "1",
          is_text: row.dataset.isText === "1",
        });
      }
    });

    // Drag start for moving files or folders
    row.addEventListener("dragstart", (e) => {
      state.draggedTreePath = relPath;
      row.classList.add("dragging");
      e.dataTransfer.setData("text/tree-path", relPath);
      e.dataTransfer.effectAllowed = "move";
    });
    row.addEventListener("dragend", () => {
      row.classList.remove("dragging");
      state.draggedTreePath = null;
    });

    // Folders accept dropped files/folders
    if (kind === "dir") {
      row.addEventListener("dragover", (e) => {
        if (!state.draggedTreePath || state.draggedTreePath === relPath) return;
        if (relPath.startsWith(`${state.draggedTreePath}/`)) return;
        e.preventDefault();
        row.classList.add("drag-over");
      });
      row.addEventListener("dragleave", () => row.classList.remove("drag-over"));
      row.addEventListener("drop", async (e) => {
        e.preventDefault();
        row.classList.remove("drag-over");
        const src = state.draggedTreePath || e.dataTransfer?.getData("text/tree-path");
        state.draggedTreePath = null;
        if (!src || src === relPath) return;
        await performFsMove(src, relPath);
      });
    }
  });

  rootEl.querySelectorAll("[data-fs-newfile]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openFsModal("create-file", `${btn.dataset.fsNewfile}/`);
    });
  });
  rootEl.querySelectorAll("[data-fs-mkdir]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openFsModal("mkdir", `${btn.dataset.fsMkdir}/`);
    });
  });
  rootEl.querySelectorAll("[data-fs-rename]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openFsModal("rename", btn.dataset.fsRename);
    });
  });
  rootEl.querySelectorAll("[data-fs-move]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openFsModal("move", btn.dataset.fsMove);
    });
  });
  rootEl.querySelectorAll("[data-fs-reveal]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      try {
        await apiPost(`/api/projects/${encodeURIComponent(activeProjectKey())}/reveal`, { path: btn.dataset.fsReveal });
      } catch (err) {
        showToast(err.message, 3200);
      }
    });
  });
  rootEl.querySelectorAll("[data-fs-del]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const target = btn.dataset.fsDel;
      if (!confirm(`确定删除「${target}」吗？此操作将直接修改磁盘文件，无法撤销。`)) return;
      try {
        const res = await apiPost(`/api/projects/${encodeURIComponent(activeProjectKey())}/fs/delete`, {
          path: target,
          show_build: state.showBuildDir,
        });
        if (state.activeTreeFile?.path === target) {
          state.activeTreeFile = null;
          state.unsavedTreeFile = false;
        }
        state.fileTree = res.tree || [];
        state.fileTreeDirs = res.dirs || [];
        if (res.project) state.project = res.project;
        refreshAll();
        renderFileTree();
        showToast(`已删除「${target}」`);
      } catch (err) {
        showToast(err.message, 3600);
      }
    });
  });
}

async function openTreeFileItem(item) {
  await saveAllDirtyEditors();
  const relPath = item.path;

  // 1. Mapped bilingual section file -> jump straight to that section
  if (item.section_id) {
    state.activeTreeFile = null;
    state.activeExtraFile = null;
    await selectSection(item.section_id);
    if (item.section_side === "tex" && state.layoutMode === "zh-pdf") {
      applyLayoutMode("zh-tex");
    }
    renderFileTree();
    return;
  }

  // 2. Main compiled PDF -> focus PDF pane
  const mainPdfName = (state.project?.main_tex || "main.tex").replace(/\.tex$/i, ".pdf");
  if (relPath === mainPdfName || relPath === "main.pdf") {
    if (state.layoutMode === "zh-tex") applyLayoutMode("zh-pdf");
    refreshPdf(true);
    return;
  }

  // 3. Image or figure PDF -> Lightbox preview modal
  if (item.is_image || item.is_pdf) {
    state.previewRelPath = relPath;
    const rawUrl = `/api/projects/${encodeURIComponent(activeProjectKey())}/file?path=${encodeURIComponent(relPath)}&raw=1&t=${Date.now()}`;
    document.getElementById("previewModalTitle").textContent = relPath;
    const body = document.getElementById("previewModalBody");
    if (item.is_image) {
      body.innerHTML = `<div class="preview-img-wrap"><img src="${rawUrl}" alt="${escHtml(relPath)}"></div>`;
    } else {
      body.innerHTML = `<iframe src="${rawUrl}#navpanes=0&view=FitH" style="width:100%;flex:1;min-height:540px;border:none;border-radius:6px;background:#525659;"></iframe>`;
    }
    openModal("previewModal");
    return;
  }

  // 4. Arbitrary text file -> open in middle editor pane
  if (!item.is_text) {
    showToast("该文件为二进制文件，请点击文件夹图标在 Finder 中查看");
    return;
  }
  try {
    const fileData = await apiGet(
      `/api/projects/${encodeURIComponent(activeProjectKey())}/file?path=${encodeURIComponent(relPath)}`
    );
    state.activeExtraFile = null;
    state.activeTreeFile = { path: fileData.path, name: fileData.name, content: fileData.content || "" };
    state.unsavedTreeFile = false;
    if (state.layoutMode === "zh-pdf") applyLayoutMode("three");
    renderSidebar();
    renderTexPane();
    renderFileTree();
  } catch (err) {
    showToast(`打开文件失败: ${err.message}`, 3600);
  }
}

function openFsModal(mode, initialPath = "") {
  state.fsModalMode = mode;
  state.fsModalTargetPath = initialPath;

  const titleEl = document.getElementById("fsModalTitle");
  const pathGroup = document.getElementById("fsPathGroup");
  const pathLabel = document.getElementById("fsPathLabel");
  const pathHint = document.getElementById("fsPathHint");
  const pathInp = document.getElementById("fsPathInput");
  const pairedRow = document.getElementById("fsPairedRow");
  const moveGroup = document.getElementById("fsMoveGroup");

  pathGroup.style.display = mode === "move" ? "none" : "block";
  pairedRow.style.display = mode === "create-file" ? "block" : "none";
  moveGroup.style.display = mode === "move" ? "block" : "none";

  if (mode === "create-file") {
    titleEl.textContent = "新建论文文件";
    pathLabel.textContent = "文件相对路径";
    pathInp.placeholder = "例如：sections/discussion.tex 或 notes.md";
    pathInp.value = initialPath;
    pathHint.textContent = "在 sections/*.tex 下新建文件会自动填入 @block 初始模板。";
  } else if (mode === "mkdir") {
    titleEl.textContent = "新建文件夹";
    pathLabel.textContent = "文件夹相对路径（支持 / 建嵌套目录）";
    pathInp.placeholder = "例如：figures/ablation 或 drafts";
    pathInp.value = initialPath;
    pathHint.textContent = "直接在当前论文项目目录下创建真实文件夹。";
  } else if (mode === "rename") {
    titleEl.textContent = `重命名「${initialPath}」`;
    pathLabel.textContent = "新路径 / 新名称";
    pathInp.placeholder = initialPath;
    pathInp.value = initialPath;
    pathHint.textContent = "可同时修改名称或所在子目录路径。";
  } else if (mode === "move") {
    titleEl.textContent = "移动文件 / 文件夹";
    document.getElementById("fsMoveHint").textContent = `正在移动：${initialPath}`;
    const sel = document.getElementById("fsMoveDestSelect");
    const curParent = initialPath.includes("/") ? initialPath.slice(0, initialPath.lastIndexOf("/")) : "";
    const validDirs = state.fileTreeDirs.filter((d) => d !== initialPath && !d.startsWith(`${initialPath}/`));
    sel.innerHTML =
      `<option value="">/ （项目根目录）</option>` +
      validDirs.map((d) => `<option value="${escHtml(d)}" ${d === curParent ? "selected" : ""}>${escHtml(d)}/</option>`).join("");
    document.getElementById("fsMoveDestCustomInput").value = "";
  }

  openModal("fsModal");
  if (mode !== "move") {
    setTimeout(() => {
      pathInp.focus();
      pathInp.setSelectionRange(pathInp.value.length, pathInp.value.length);
    }, 30);
  }
}

async function performFsMove(srcPath, destDir) {
  try {
    const res = await apiPost(`/api/projects/${encodeURIComponent(activeProjectKey())}/fs/move`, {
      src_path: srcPath,
      dest_dir: destDir,
      show_build: state.showBuildDir,
    });
    if (state.activeTreeFile?.path === srcPath) {
      state.activeTreeFile.path = res.path;
    }
    state.fileTree = res.tree || [];
    state.fileTreeDirs = res.dirs || [];
    if (res.project) state.project = res.project;
    refreshAll();
    renderFileTree();
    showToast(`已移动到「${res.path}」`);
  } catch (err) {
    showToast(`移动失败: ${err.message}`, 3600);
  }
}

async function submitFsModal() {
  const mode = state.fsModalMode;
  const pid = encodeURIComponent(activeProjectKey());
  try {
    if (mode === "move") {
      const custom = document.getElementById("fsMoveDestCustomInput").value.trim().replace(/^\/+|\/+$/g, "");
      const dest = custom || document.getElementById("fsMoveDestSelect").value;
      closeModal("fsModal");
      await performFsMove(state.fsModalTargetPath, dest);
      return;
    }
    const val = document.getElementById("fsPathInput").value.trim().replace(/^\/+/, "");
    if (!val) return showToast("请输入路径");

    if (mode === "create-file") {
      const createPaired = document.getElementById("fsCreatePairedZh").checked;
      const res = await apiPost(`/api/projects/${pid}/fs/create-file`, {
        path: val,
        create_paired_zh: createPaired,
        show_build: state.showBuildDir,
      });
      closeModal("fsModal");
      state.fileTree = res.tree || [];
      state.fileTreeDirs = res.dirs || [];
      if (res.project) state.project = res.project;
      refreshAll();
      renderFileTree();
      showToast(res.paired_path ? `已新建 ${res.path} 及配对 ${res.paired_path}` : `已新建文件 ${res.path}`);
    } else if (mode === "mkdir") {
      const res = await apiPost(`/api/projects/${pid}/fs/mkdir`, {
        path: val,
        show_build: state.showBuildDir,
      });
      closeModal("fsModal");
      state.fileTree = res.tree || [];
      state.fileTreeDirs = res.dirs || [];
      state.collapsedTreeDirs.delete(res.path);
      renderFileTree();
      showToast(`已新建文件夹 ${res.path}`);
    } else if (mode === "rename") {
      if (val === state.fsModalTargetPath) {
        closeModal("fsModal");
        return;
      }
      const res = await apiPost(`/api/projects/${pid}/fs/rename`, {
        old_path: state.fsModalTargetPath,
        new_path: val,
        show_build: state.showBuildDir,
      });
      closeModal("fsModal");
      if (state.activeTreeFile?.path === state.fsModalTargetPath) {
        state.activeTreeFile.path = res.path;
        state.activeTreeFile.name = res.path.split("/").pop();
      }
      state.fileTree = res.tree || [];
      state.fileTreeDirs = res.dirs || [];
      if (res.project) state.project = res.project;
      refreshAll();
      renderFileTree();
      showToast(`已重命名为 ${res.path}`);
    }
  } catch (err) {
    showToast(err.message, 3800);
  }
}

// ===== Existing Bilingual Workspace Core (100% Preserved) =====
function getSectionObj(secId = state.activeSection) {
  if (!state.project?.sections?.length) return null;
  return state.project.sections.find((s) => s.id === secId) || state.project.sections[0] || null;
}

function autoResizeTA(ta) {
  ta.style.height = "auto";
  ta.style.height = Math.max(54, ta.scrollHeight + 2) + "px";
}

function updateSaveIndicator() {
  const pill = document.getElementById("saveStatePill");
  if (state.unsavedZh || state.unsavedTex || state.unsavedTreeFile) {
    pill.textContent = "有未保存编辑 (Cmd+S)";
    pill.className = "pill pill-unsaved";
  } else {
    pill.textContent = "已保存";
    pill.className = "pill pill-ok";
  }
}

function resizeAllBlockTextareas() {
  document.querySelectorAll("textarea.block-editor").forEach((ta) => autoResizeTA(ta));
}

function applyLayoutMode(mode) {
  state.layoutMode = mode;
  document.querySelectorAll("#layoutModeGroup button").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === mode);
  });
  const zhPane = document.getElementById("zhPane");
  const texPane = document.getElementById("texPane");
  const pdfPane = document.getElementById("pdfPane");
  if (mode === "zh-pdf") {
    zhPane.classList.remove("hidden");
    texPane.classList.add("hidden");
    pdfPane.classList.remove("hidden");
  } else if (mode === "zh-tex") {
    zhPane.classList.remove("hidden");
    texPane.classList.remove("hidden");
    pdfPane.classList.add("hidden");
  } else {
    zhPane.classList.remove("hidden");
    texPane.classList.remove("hidden");
    pdfPane.classList.remove("hidden");
  }
  requestAnimationFrame(() => {
    resizeAllBlockTextareas();
    if (mode !== "zh-tex" && pdfViewer?.pdfDoc && pdfViewer.fitMode === "width") {
      pdfViewer.fitWidth();
    }
  });
}

function renderBrandHeader() {
  const title = state.project?.title || "PaperWriter";
  const sub = state.project?.subtitle || "双语工作台";
  document.getElementById("brandTitle").textContent = title;
  document.getElementById("brandSub").textContent = sub;
  document.getElementById("secActiveProjectName").textContent = title;
  document.title = `${title} · PaperWriter Studio`;
}

function renderSidebar() {
  renderBrandHeader();
  const nav = document.getElementById("sectionNav");
  const extra = document.getElementById("extraNav");
  if (!state.project?.sections) {
    nav.innerHTML = "";
    extra.innerHTML = "";
    return;
  }

  const anns = state.project.annotations || [];
  const dirty = state.project.dirty_blocks || {};

  if (!state.project.sections.length) {
    nav.innerHTML = `<div style="padding:12px 6px;color:var(--subtle);font-size:12px;">暂未发现配对章节，可在「文件树」或点击上方「+ 章节」新建。</div>`;
  } else {
    nav.innerHTML = state.project.sections
      .map((sec) => {
        const isActive = !state.activeExtraFile && !state.activeTreeFile && state.activeSection === sec.id;
        const dCount = Object.values(dirty).filter((d) => d.section === sec.id).length;
        const aCount = anns.filter((a) => a.section === sec.id && a.status === "open").length;
        return `
          <div class="nav-item ${isActive ? "active" : ""}" data-sec="${escHtml(sec.id)}">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(sec.zh_label)}</span>
            <span class="nav-badges">
              ${dCount ? `<span class="mini-badge mb-dirty" title="待同步英文改动">${dCount}改</span>` : ""}
              ${aCount ? `<span class="mini-badge mb-ann" title="未处理批注">${aCount}注</span>` : ""}
            </span>
          </div>`;
      })
      .join("");

    nav.querySelectorAll(".nav-item").forEach((el) => {
      el.addEventListener("click", () => selectSection(el.dataset.sec));
    });
  }

  extra.innerHTML = Object.keys(state.project.extra_files || {})
    .map((fn) => {
      const isActive = !state.activeTreeFile && state.activeExtraFile === fn;
      return `<div class="nav-item ${isActive ? "active" : ""}" data-extra="${escHtml(fn)}">
        <span style="font-family:var(--font-mono);font-size:12px;">${escHtml(fn)}</span>
      </div>`;
    })
    .join("");

  extra.querySelectorAll(".nav-item").forEach((el) => {
    el.addEventListener("click", () => selectExtraFile(el.dataset.extra));
  });
}

function renderHeaderCounters() {
  const dirtyCount = Object.keys(state.project?.dirty_blocks || {}).length;
  const openAnnCount = (state.project?.annotations || []).filter((a) => a.status === "open").length;
  document.getElementById("dirtyCountPill").textContent = `待同步改动: ${dirtyCount}`;
  document.getElementById("annCountPill").textContent = `未处理批注: ${openAnnCount}`;
}

function buildHighlightedBackdropHtml(text, secId, blockId) {
  const src = String(text || "");
  const allAnns = state.project ? state.project.annotations || [] : [];
  const blockAnns = allAnns.filter((a) => a.section === secId && a.block_id === blockId);

  const rawTargets = [];
  if (state.focusedAnnId) {
    const fa = blockAnns.find((a) => a.id === state.focusedAnnId);
    if (fa && fa.selected_text) rawTargets.push({ q: fa.selected_text, cls: "hl-focus", rank: 3 });
  }
  if (state.openAnnFormBlock === blockId && state.annDraftQuote) {
    rawTargets.push({ q: state.annDraftQuote, cls: "hl-draft", rank: 2 });
  }
  if (state.editingAnnId) {
    const ea = blockAnns.find((a) => a.id === state.editingAnnId);
    if (ea && state.editDraftQuote) rawTargets.push({ q: state.editDraftQuote, cls: "hl-draft", rank: 2 });
  }
  for (const a of blockAnns) {
    if (a.status === "open" && a.selected_text) {
      rawTargets.push({ q: a.selected_text, cls: "hl-open", rank: 1 });
    }
  }

  const candidates = [];
  for (const t of rawTargets) {
    if (!t.q) continue;
    let idx = 0;
    while (idx < src.length) {
      const pos = src.indexOf(t.q, idx);
      if (pos === -1) break;
      candidates.push({ start: pos, end: pos + t.q.length, cls: t.cls, rank: t.rank });
      idx = pos + t.q.length;
    }
  }

  candidates.sort((a, b) => b.rank - a.rank || a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const accepted = [];
  for (const c of candidates) {
    if (!accepted.some((x) => c.start < x.end && c.end > x.start)) accepted.push(c);
  }
  accepted.sort((a, b) => a.start - b.start);

  let html = "";
  let cur = 0;
  for (const m of accepted) {
    if (m.start > cur) html += escHtml(src.slice(cur, m.start));
    html += `<mark class="${m.cls}">${escHtml(src.slice(m.start, m.end))}</mark>`;
    cur = m.end;
  }
  if (cur < src.length) html += escHtml(src.slice(cur));
  if (src.endsWith("\n")) html += " ";
  return html;
}

function updateBlockBackdrop(secId, blockId) {
  const sec = getSectionObj(secId);
  if (!sec) return;
  const blk = sec.blocks.find((x) => x.block_id === blockId);
  const el = document.querySelector(`#zhPaneBody [data-backdrop-block="${CSS.escape(blockId)}"]`);
  if (blk && el) el.innerHTML = buildHighlightedBackdropHtml(blk.zh, secId, blockId);
}

function renderAnnItemHtml(a, secId, blockText, showJumpBtn = false) {
  const isEditing = state.editingAnnId === a.id;
  const isOpen = a.status !== "resolved";
  const hasMatch = Boolean(a.selected_text && blockText && blockText.includes(a.selected_text));
  const statusPill = isOpen
    ? `<span class="ann-status-pill open">待处理</span>`
    : `<span class="ann-status-pill resolved">已处理</span>`;
  const locMeta = showJumpBtn ? `<b>${escHtml(a.section)}</b> · @${escHtml(a.block_id)} · ` : "";
  const ts = escHtml((a.created_at || "").slice(0, 16).replace("T", " "));

  if (isEditing) {
    const canPickSel = Boolean(state.lastSelectionByBlock[a.block_id]);
    return `
      <div class="ann-item ${isOpen ? "" : "resolved"}" data-ann-id="${escHtml(a.id)}">
        <div class="ann-meta"><span>${locMeta}${statusPill}编辑批注 · ${ts}</span></div>
        <div class="ann-form" style="margin-top:4px;border-color:#60a5fa;">
          <div class="ann-form-row">
            <input type="text" data-edit-quote="${escHtml(a.id)}" placeholder="可选：引用的原文片段（高亮显示在正文内）" value="${escHtml(state.editDraftQuote)}">
            ${canPickSel ? `<button type="button" class="btn btn-xs" data-use-sel="${escHtml(a.block_id)}" data-for-ann="${escHtml(a.id)}">用当前划选</button>` : ""}
          </div>
          <textarea data-edit-comment="${escHtml(a.id)}" placeholder="修改批注要求...">${escHtml(a.comment)}</textarea>
          <input type="text" data-edit-res="${escHtml(a.id)}" placeholder="可选：AI 修改说明（通常由 AI 完成修改后填写）" value="${escHtml(a.resolution_note || "")}">
          <div style="display:flex;gap:6px;justify-content:flex-end;">
            <button type="button" class="btn btn-xs" data-cancel-edit="${escHtml(a.id)}">取消</button>
            <button type="button" class="btn btn-xs btn-primary" data-save-edit="${escHtml(a.id)}">保存修改</button>
          </div>
        </div>
      </div>`;
  }

  return `
    <div class="ann-item ${isOpen ? "" : "resolved"}" data-ann-id="${escHtml(a.id)}">
      <div class="ann-meta">
        <span>${locMeta}${statusPill}${ts}</span>
        <span style="display:inline-flex;gap:4px;flex-wrap:wrap;">
          ${showJumpBtn ? `<button type="button" class="btn btn-xs" data-jump-sec="${escHtml(a.section)}" data-jump-blk="${escHtml(a.block_id)}" data-jump-ann="${escHtml(a.id)}">定位</button>` : ""}
          <button type="button" class="btn btn-xs" data-edit-ann="${escHtml(a.id)}">编辑</button>
          <button type="button" class="btn btn-xs" data-toggle-ann="${escHtml(a.id)}">${isOpen ? "标为完成" : "重新打开"}</button>
          <button type="button" class="btn btn-xs" data-del-ann="${escHtml(a.id)}" style="color:var(--red);">删除</button>
        </span>
      </div>
      ${
        a.selected_text
          ? `<div class="ann-quote ${hasMatch && !showJumpBtn ? "clickable" : ""}" ${hasMatch && !showJumpBtn ? `data-locate-ann="${escHtml(a.id)}" title="点击定位并高亮原文片段"` : ""}>“${escHtml(a.selected_text)}”${isOpen && blockText && !hasMatch ? `<span class="ann-quote-missing">(原文已改动)</span>` : ""}</div>`
          : ""
      }
      <div class="ann-comment">${escHtml(a.comment)}</div>
      ${
        a.resolution_note
          ? `<div class="ann-resolution"><span class="ann-res-tag">AI 修改说明</span><span>${escHtml(a.resolution_note)}</span></div>`
          : ""
      }
    </div>`;
}

function locateAnnInEditor(annId) {
  const ann = (state.project.annotations || []).find((a) => a.id === annId);
  if (!ann) return;
  state.focusedAnnId = annId;
  const sec = getSectionObj(ann.section);
  const blk = sec ? sec.blocks.find((b) => b.block_id === ann.block_id) : null;
  highlightBlock(ann.block_id, true);
  if (blk && ann.selected_text) {
    updateBlockBackdrop(ann.section, ann.block_id);
    const ta = document.querySelector(`#zhPaneBody textarea[data-zh-block="${CSS.escape(ann.block_id)}"]`);
    const pos = (blk.zh || "").indexOf(ann.selected_text);
    if (ta && pos !== -1) {
      ta.focus();
      ta.setSelectionRange(pos, pos + ann.selected_text.length);
    }
  }
  clearTimeout(locateAnnInEditor._t);
  locateAnnInEditor._t = setTimeout(() => {
    if (state.focusedAnnId === annId) {
      state.focusedAnnId = null;
      updateBlockBackdrop(ann.section, ann.block_id);
    }
  }, 1800);
}

function bindAnnActionButtons(container, getBlockTextByAnn, isModal = false) {
  container.querySelectorAll("[data-locate-ann]").forEach((el) => {
    el.addEventListener("click", () => locateAnnInEditor(el.dataset.locateAnn));
  });
  container.querySelectorAll("[data-edit-ann]").forEach((el) => {
    el.addEventListener("click", () => {
      const aid = el.dataset.editAnn;
      const ann = (state.project.annotations || []).find((a) => a.id === aid);
      if (!ann) return;
      state.editingAnnId = aid;
      state.editDraftQuote = ann.selected_text || "";
      if (isModal) openAnnModal();
      else {
        renderZhPane();
        const ta = container.querySelector(`textarea[data-edit-comment="${CSS.escape(aid)}"]`);
        if (ta) ta.focus();
      }
    });
  });
  container.querySelectorAll("[data-cancel-edit]").forEach((el) => {
    el.addEventListener("click", () => {
      state.editingAnnId = null;
      state.editDraftQuote = "";
      if (isModal) openAnnModal();
      else renderZhPane();
    });
  });
  container.querySelectorAll("[data-edit-quote]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const aid = inp.dataset.editQuote;
      const ann = (state.project.annotations || []).find((a) => a.id === aid);
      state.editDraftQuote = inp.value;
      if (ann && !isModal) updateBlockBackdrop(ann.section, ann.block_id);
    });
  });
  container.querySelectorAll("[data-use-sel]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const bid = btn.dataset.useSel;
      const aid = btn.dataset.forAnn;
      const sel = state.lastSelectionByBlock[bid] || "";
      const inp = container.querySelector(`input[data-edit-quote="${CSS.escape(aid)}"]`);
      if (inp && sel) {
        inp.value = sel;
        state.editDraftQuote = sel;
        updateBlockBackdrop(state.activeSection, bid);
      }
    });
  });
  container.querySelectorAll("[data-save-edit]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const aid = btn.dataset.saveEdit;
      const quoteInp = container.querySelector(`input[data-edit-quote="${CSS.escape(aid)}"]`);
      const commentTa = container.querySelector(`textarea[data-edit-comment="${CSS.escape(aid)}"]`);
      const resInp = container.querySelector(`input[data-edit-res="${CSS.escape(aid)}"]`);
      const comment = commentTa ? commentTa.value.trim() : "";
      if (!comment) return showToast("批注内容不能为空");
      const res = await apiPost("/api/annotations", {
        action: "update",
        id: aid,
        selected_text: quoteInp ? quoteInp.value.trim() : "",
        comment,
        resolution_note: resInp ? resInp.value.trim() : "",
      });
      state.project = res.project;
      state.editingAnnId = null;
      state.editDraftQuote = "";
      refreshAll();
      refreshLibrary();
      if (isModal) openAnnModal();
      showToast("批注已更新");
    });
  });
  container.querySelectorAll("[data-toggle-ann]").forEach((el) => {
    el.addEventListener("click", async () => {
      const ann = (state.project.annotations || []).find((a) => a.id === el.dataset.toggleAnn);
      if (!ann) return;
      const next = ann.status === "resolved" ? "open" : "resolved";
      const res = await apiPost("/api/annotations", { action: "update", id: ann.id, status: next });
      state.project = res.project;
      refreshAll();
      refreshLibrary();
      if (isModal) openAnnModal();
    });
  });
  container.querySelectorAll("[data-del-ann]").forEach((el) => {
    el.addEventListener("click", async () => {
      const res = await apiPost("/api/annotations", { action: "delete", id: el.dataset.delAnn });
      state.project = res.project;
      if (state.editingAnnId === el.dataset.delAnn) state.editingAnnId = null;
      refreshAll();
      refreshLibrary();
      if (isModal) openAnnModal();
      showToast("批注已删除");
    });
  });
}

function renderZhPane() {
  const body = document.getElementById("zhPaneBody");
  const sec = getSectionObj();

  if (!state.project?.exists) {
    document.getElementById("zhPaneTitle").textContent = "中文对照稿";
    document.getElementById("zhFileChip").textContent = "未打开项目";
    document.getElementById("markSectionSyncedBtn").style.display = "none";
    body.innerHTML = `<div class="empty-pane-card">
      <h3>欢迎使用 PaperWriter Studio</h3>
      <p>在左侧「项目库」中新建双语论文项目，或原地关联你本地已有的 LaTeX 论文目录，即可开启双语对照写作、划线批注与一键编译。</p>
      <button type="button" class="btn btn-primary" id="emptyAddProjBtn">+ 添加或关联论文项目</button>
    </div>`;
    document.getElementById("emptyAddProjBtn")?.addEventListener("click", () => openAddProjectModal("link"));
    return;
  }

  if (!sec) {
    document.getElementById("zhPaneTitle").textContent = "中文对照稿";
    document.getElementById("zhFileChip").textContent = "暂无章节";
    document.getElementById("markSectionSyncedBtn").style.display = "none";
    body.innerHTML = `<div class="empty-pane-card">
      <h3>当前项目暂未检测到配对章节</h3>
      <p>可以在左侧「文件树」中直接编辑 <code>${escHtml(state.project.main_tex)}</code>，或点击下方按钮新建第一个双语对照章节。</p>
      <button type="button" class="btn btn-primary" id="emptyNewSecBtn">+ 新建双语章节</button>
    </div>`;
    document.getElementById("emptyNewSecBtn")?.addEventListener("click", () => openFsModal("create-file", "sections/introduction.tex"));
    return;
  }

  document.getElementById("zhPaneTitle").textContent = sec.zh_label;
  document.getElementById("zhFileChip").textContent = sec.zh_path;
  document.getElementById("zhViewCardsBtn").classList.toggle("active", state.zhView === "cards");
  document.getElementById("zhViewRawBtn").classList.toggle("active", state.zhView === "raw");

  const hasSectionDirty = sec.blocks.some((b) => b.dirty);
  document.getElementById("markSectionSyncedBtn").style.display = hasSectionDirty ? "inline-flex" : "none";

  if (state.zhView === "raw") {
    body.innerHTML = `<textarea id="zhRawEditor" class="raw-editor">${escHtml(sec.raw_zh)}</textarea>`;
    const ta = document.getElementById("zhRawEditor");
    ta.addEventListener("input", () => {
      sec.raw_zh = ta.value;
      state.unsavedZh = true;
      updateSaveIndicator();
    });
    return;
  }

  const anns = state.project.annotations || [];
  body.innerHTML = sec.blocks
    .map((b) => {
      const blockAnns = anns.filter((a) => a.section === sec.id && a.block_id === b.block_id);
      const openCount = blockAnns.filter((a) => a.status === "open").length;
      const isActive = state.activeBlockId === b.block_id;
      const showForm = state.openAnnFormBlock === b.block_id;
      const defaultQuote = showForm ? state.annDraftQuote || "" : "";
      const backdropHtml = buildHighlightedBackdropHtml(b.zh, sec.id, b.block_id);

      return `
        <div class="block-card ${openCount ? "has-open-ann" : ""} ${b.dirty ? "is-dirty" : ""} ${isActive ? "active" : ""}" data-block="${escHtml(b.block_id)}">
          <div class="block-head">
            <div class="block-id-wrap">
              <span class="block-id" data-focus-block="${escHtml(b.block_id)}" title="点击高亮对应的 LaTeX 块">@${escHtml(b.block_id)}</span>
              ${b.dirty ? `<span class="tag-dirty">待同步 EN</span>` : ""}
              ${openCount ? `<span class="tag-ann">${openCount} 条批注</span>` : ""}
            </div>
            <div class="block-actions">
              ${b.dirty ? `<button type="button" class="btn btn-xs" data-sync-block="${escHtml(b.block_id)}">标为已同步</button>` : ""}
              <button type="button" class="btn btn-xs" data-jump-tex="${escHtml(b.block_id)}">查看 TeX</button>
              <button type="button" class="btn btn-xs" data-open-ann="${escHtml(b.block_id)}">+ 批注</button>
            </div>
          </div>
          <div class="editor-wrap">
            <div class="editor-backdrop" aria-hidden="true" data-backdrop-block="${escHtml(b.block_id)}">${backdropHtml}</div>
            <textarea class="block-editor" data-zh-block="${escHtml(b.block_id)}">${escHtml(b.zh)}</textarea>
          </div>
          ${
            blockAnns.length > 0 || showForm
              ? `<div class="ann-zone">
                  ${blockAnns.map((a) => renderAnnItemHtml(a, sec.id, b.zh, false)).join("")}
                  ${
                    showForm
                      ? `<div class="ann-form">
                          <input type="text" id="annQuoteInput" placeholder="可选：引用的原文片段（先在上方划选文本会自动填入并高亮）" value="${escHtml(defaultQuote)}">
                          <textarea id="annCommentInput" placeholder="输入批注或修改要求（例如：这里删掉防御性表述 / 把数字改为 ...）"></textarea>
                          <div style="display:flex;gap:6px;justify-content:flex-end;">
                            <button type="button" class="btn btn-xs" id="cancelAnnBtn">取消</button>
                            <button type="button" class="btn btn-xs btn-primary" id="submitAnnBtn">保存批注</button>
                          </div>
                        </div>`
                      : ""
                  }
                </div>`
              : ""
          }
        </div>`;
    })
    .join("");

  body.querySelectorAll("textarea[data-zh-block]").forEach((ta) => {
    autoResizeTA(ta);
    const bid = ta.dataset.zhBlock;
    ta.addEventListener("focus", () => highlightBlock(bid, false, { syncPeer: "tex", syncPdf: true, flashPdf: true }));
    ta.addEventListener("mouseup", () => captureSelection(ta, bid));
    ta.addEventListener("keyup", () => captureSelection(ta, bid));
    ta.addEventListener("input", () => {
      autoResizeTA(ta);
      const blk = sec.blocks.find((x) => x.block_id === bid);
      if (blk) blk.zh = ta.value;
      updateBlockBackdrop(sec.id, bid);
      state.unsavedZh = true;
      updateSaveIndicator();
    });
  });

  body.querySelectorAll("[data-focus-block]").forEach((el) => {
    el.addEventListener("click", () => highlightBlock(el.dataset.focusBlock, true));
  });
  body.querySelectorAll("[data-jump-tex]").forEach((el) => {
    el.addEventListener("click", () => {
      state.activeExtraFile = null;
      state.activeTreeFile = null;
      if (state.layoutMode === "zh-pdf") applyLayoutMode("zh-tex");
      renderTexPane();
      highlightBlock(el.dataset.jumpTex, true);
    });
  });
  body.querySelectorAll("[data-sync-block]").forEach((el) => {
    el.addEventListener("click", async () => {
      const key = `${sec.id}:${el.dataset.syncBlock}`;
      const res = await apiPost("/api/mark_synced", { keys: [key] });
      state.project = res.project;
      refreshAll();
      refreshLibrary();
      showToast("已将该段标记为同步");
    });
  });
  body.querySelectorAll("[data-open-ann]").forEach((el) => {
    el.addEventListener("click", () => {
      const bid = el.dataset.openAnn;
      state.openAnnFormBlock = bid;
      state.editingAnnId = null;
      state.annDraftQuote = state.lastSelectionByBlock[bid] || "";
      renderZhPane();
      const inp = document.getElementById("annCommentInput");
      if (inp) inp.focus();
    });
  });

  bindAnnActionButtons(
    body,
    (a) => {
      const blk = sec.blocks.find((x) => x.block_id === a.block_id);
      return blk ? blk.zh : "";
    },
    false
  );

  const quoteInput = document.getElementById("annQuoteInput");
  if (quoteInput) {
    quoteInput.addEventListener("input", () => {
      state.annDraftQuote = quoteInput.value;
      updateBlockBackdrop(sec.id, state.openAnnFormBlock);
    });
  }
  document.getElementById("cancelAnnBtn")?.addEventListener("click", () => {
    state.openAnnFormBlock = null;
    state.annDraftQuote = "";
    renderZhPane();
  });
  document.getElementById("submitAnnBtn")?.addEventListener("click", async () => {
    const quote = document.getElementById("annQuoteInput").value.trim();
    const comment = document.getElementById("annCommentInput").value.trim();
    if (!comment) return showToast("请输入批注内容");
    const res = await apiPost("/api/annotations", {
      action: "add",
      section: sec.id,
      block_id: state.openAnnFormBlock,
      selected_text: quote,
      comment,
    });
    state.project = res.project;
    state.openAnnFormBlock = null;
    state.annDraftQuote = "";
    state.lastSelectionByBlock = {};
    refreshAll();
    refreshLibrary();
    showToast("批注已保存");
  });
}

function captureSelection(ta, bid) {
  const s = ta.selectionStart,
    e = ta.selectionEnd;
  if (typeof s === "number" && typeof e === "number" && e > s) {
    state.lastSelectionByBlock[bid] = ta.value.slice(s, e).trim();
  }
}

function renderTexPane() {
  const body = document.getElementById("texPaneBody");
  const sw = document.getElementById("texViewSwitch");
  const saveBtn = document.getElementById("saveTexBtn");

  // Mode A: Arbitrary text file opened from File Tree
  if (state.activeTreeFile) {
    sw.style.display = "none";
    document.getElementById("texPaneTitle").textContent = "项目文件源码";
    document.getElementById("texFileChip").textContent = state.activeTreeFile.path;
    saveBtn.textContent = "保存文件";
    body.innerHTML = `<textarea id="treeFileRawEditor" class="raw-editor">${escHtml(state.activeTreeFile.content)}</textarea>`;
    const ta = document.getElementById("treeFileRawEditor");
    ta.addEventListener("input", () => {
      state.activeTreeFile.content = ta.value;
      state.unsavedTreeFile = true;
      updateSaveIndicator();
    });
    return;
  }

  saveBtn.textContent = "保存 TeX";

  // Mode B: Extra core LaTeX file (main.tex / references.bib)
  if (state.activeExtraFile) {
    sw.style.display = "none";
    document.getElementById("texPaneTitle").textContent = "工程源码";
    document.getElementById("texFileChip").textContent = state.activeExtraFile;
    const raw = (state.project?.extra_files || {})[state.activeExtraFile] || "";
    body.innerHTML = `<textarea id="texRawEditor" class="raw-editor">${escHtml(raw)}</textarea>`;
    const ta = document.getElementById("texRawEditor");
    ta.addEventListener("input", () => {
      state.project.extra_files[state.activeExtraFile] = ta.value;
      state.unsavedTex = true;
      updateSaveIndicator();
    });
    return;
  }

  // Mode C: Section 1:1 LaTeX view
  const sec = getSectionObj();
  if (!sec) {
    sw.style.display = "none";
    document.getElementById("texPaneTitle").textContent = "英文 LaTeX 源码";
    document.getElementById("texFileChip").textContent = "无活动文件";
    body.innerHTML = `<div style="padding:24px;text-align:center;color:var(--subtle);">请从左侧选择章节或文件。</div>`;
    return;
  }

  sw.style.display = "inline-flex";
  document.getElementById("texPaneTitle").textContent = `英文 LaTeX (${sec.label})`;
  document.getElementById("texFileChip").textContent = sec.tex_path;
  document.getElementById("texViewCardsBtn").classList.toggle("active", state.texView === "cards");
  document.getElementById("texViewRawBtn").classList.toggle("active", state.texView === "raw");

  if (state.texView === "raw") {
    body.innerHTML = `<textarea id="texRawEditor" class="raw-editor">${escHtml(sec.raw_tex)}</textarea>`;
    const ta = document.getElementById("texRawEditor");
    ta.addEventListener("input", () => {
      sec.raw_tex = ta.value;
      state.unsavedTex = true;
      updateSaveIndicator();
    });
    return;
  }

  body.innerHTML = sec.blocks
    .map((b) => {
      const isActive = state.activeBlockId === b.block_id;
      return `
        <div class="block-card ${isActive ? "active" : ""}" data-tex-card="${escHtml(b.block_id)}">
          <div class="block-head">
            <div class="block-id-wrap">
              <span class="block-id">@${escHtml(b.block_id)}</span>
              ${b.dirty ? `<span class="tag-dirty">对应中文已修改</span>` : ""}
            </div>
            <div class="block-actions">
              <button type="button" class="btn btn-xs" data-focus-zh="${escHtml(b.block_id)}">定位中文</button>
            </div>
          </div>
          <textarea class="block-editor tex-editor" data-tex-block="${escHtml(b.block_id)}">${escHtml(b.tex)}</textarea>
        </div>`;
    })
    .join("");

  body.querySelectorAll("textarea[data-tex-block]").forEach((ta) => {
    autoResizeTA(ta);
    const bid = ta.dataset.texBlock;
    ta.addEventListener("focus", () => highlightBlock(bid, false, { syncPeer: "zh", syncPdf: true, flashPdf: true }));
    ta.addEventListener("input", () => {
      autoResizeTA(ta);
      const blk = sec.blocks.find((x) => x.block_id === bid);
      if (blk) blk.tex = ta.value;
      state.unsavedTex = true;
      updateSaveIndicator();
    });
  });

  body.querySelectorAll("[data-focus-zh]").forEach((el) => {
    el.addEventListener("click", () => highlightBlock(el.dataset.focusZh, true));
  });
}

function highlightBlock(blockId, scrollBoth, { syncPeer = null, syncPdf = true, flashPdf = true } = {}) {
  state.activeBlockId = blockId;
  document.querySelectorAll("[data-block]").forEach((el) => {
    el.classList.toggle("active", el.dataset.block === blockId);
  });
  document.querySelectorAll("[data-tex-card]").forEach((el) => {
    el.classList.toggle("active", el.dataset.texCard === blockId);
  });
  if (scrollBoth) {
    suppressAllSync(520);
    const zhCard = document.querySelector(`#zhPaneBody [data-block="${CSS.escape(blockId)}"]`);
    if (zhCard) zhCard.scrollIntoView({ behavior: "smooth", block: "center" });
    const texCard = document.querySelector(`#texPaneBody [data-tex-card="${CSS.escape(blockId)}"]`);
    if (texCard) texCard.scrollIntoView({ behavior: "smooth", block: "center" });
  } else if (state.syncScroll && syncPeer) {
    if (syncPeer === "tex" && !document.getElementById("texPane").classList.contains("hidden")) {
      syncCtrl.suppressTexUntil = performance.now() + 520;
      const texCard = document.querySelector(`#texPaneBody [data-tex-card="${CSS.escape(blockId)}"]`);
      if (texCard) texCard.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (syncPeer === "zh" && !document.getElementById("zhPane").classList.contains("hidden")) {
      syncCtrl.suppressZhUntil = performance.now() + 520;
      const zhCard = document.querySelector(`#zhPaneBody [data-block="${CSS.escape(blockId)}"]`);
      if (zhCard) zhCard.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }
  if (syncPdf && state.syncScroll && state.activeSection) {
    syncPdfToBlock(state.activeSection, blockId, { smooth: true, flash: flashPdf });
  }
}

// ===== Settings & 3-Way Sync (Chinese <-> TeX <-> PDF) =====
let pdfViewer = null;

const syncCtrl = {
  leader: null, // "zh" | "tex" | "pdf" | null
  leaderUntil: 0,
  suppressZhUntil: 0,
  suppressTexUntil: 0,
  suppressPdfUntil: 0,
  zhRaf: 0,
  texRaf: 0,
  pdfSwitchTimer: 0,
};

function suppressAllSync(ms = 520) {
  const until = performance.now() + ms;
  syncCtrl.suppressZhUntil = Math.max(syncCtrl.suppressZhUntil, until);
  syncCtrl.suppressTexUntil = Math.max(syncCtrl.suppressTexUntil, until);
  syncCtrl.suppressPdfUntil = Math.max(syncCtrl.suppressPdfUntil, until);
}

function applySyncScrollUI(enabled) {
  state.syncScroll = enabled !== false;
  const btn = document.getElementById("syncScrollBtn");
  if (btn) {
    btn.textContent = `联动: ${state.syncScroll ? "开" : "关"}`;
    btn.classList.toggle("sync-on", state.syncScroll);
  }
  const toggle = document.getElementById("syncScrollSettingToggle");
  if (toggle) toggle.checked = state.syncScroll;
}

async function setSyncScrollEnabled(enabled, { persist = false, silent = false } = {}) {
  const next = enabled !== false;
  applySyncScrollUI(next);
  if (state.settings) state.settings.sync_scroll = next;
  if (persist) {
    try {
      state.settings = await apiJson("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ sync_scroll: next }),
      });
    } catch (err) {
      if (!silent) showToast(`保存设置失败: ${err.message}`, 3200);
    }
  }
  if (!silent) {
    showToast(next ? "已开启 中文 / TeX / PDF 同步跟随" : "已关闭同步跟随", 1800);
  }
  if (next && state.activeSection && pdfViewer?.pdfDoc) {
    if (state.activeBlockId) {
      syncPdfToBlock(state.activeSection, state.activeBlockId, { smooth: true, flash: false });
    } else {
      syncPdfToSection(state.activeSection, { smooth: true });
    }
  }
}

async function openSettingsModal() {
  try {
    state.settings = await apiGet("/api/settings");
  } catch {}
  const s = state.settings || {};
  document.getElementById("syncScrollSettingToggle").checked = s.sync_scroll !== false;
  document.getElementById("settingsTexliveInput").value = s.texlive_bin || "";
  document.getElementById("settingsLibraryDirInput").value = s.library_dir || state.libraryDir || "";
  openModal("settingsModal");
}

async function saveSettingsModal() {
  const syncVal = document.getElementById("syncScrollSettingToggle").checked;
  const texliveBin = document.getElementById("settingsTexliveInput").value.trim();
  try {
    state.settings = await apiJson("/api/settings", {
      method: "PUT",
      body: JSON.stringify({
        sync_scroll: syncVal,
        ...(texliveBin ? { texlive_bin: texliveBin } : {}),
      }),
    });
    applySyncScrollUI(state.settings.sync_scroll !== false);
    closeModal("settingsModal");
    showToast("设置已保存", 1800);
  } catch (err) {
    showToast(`保存设置失败: ${err.message}`, 3600);
  }
}

// ---- LaTeX -> PDF Text-Geometry Anchor Matcher (Fallback + SyncTeX Fusion) ----
function extractBraceArg(str, startIdx) {
  let depth = 0;
  let i = startIdx;
  while (i < str.length && str[i] !== "{") i++;
  if (i >= str.length) return "";
  const begin = i + 1;
  for (; i < str.length; i++) {
    if (str[i] === "\\" && i + 1 < str.length) {
      i++;
      continue;
    }
    if (str[i] === "{") depth++;
    else if (str[i] === "}") {
      depth--;
      if (depth === 0) return str.slice(begin, i);
    }
  }
  return str.slice(begin);
}

function stripLatexToWords(tex) {
  let s = String(tex || "");
  // Strip % line comments (not \%)
  s = s.replace(/(^|[^\\])%[^\n]*/g, "$1 ");
  // Remove commands whose argument is non-rendered metadata
  s = s.replace(/\\(?:label|cite[a-z*]*|ref|eqref|pageref|autoref|vspace\*?|hspace\*?|setlength|renewcommand|includegraphics|rowcolor|color|definecolor|multicolumn|cline|cmidrule|arraystretch|looseness)(?:\[[^\]]*\])?(?:\{[^}]*\})*/g, " ");
  // Remove environments & layout directives
  s = s.replace(/\\(?:begin|end)\{[^}]*\}(?:\[[^\]]*\])?/g, " ");
  // Remove display / inline math blocks (PDF.js math symbols rarely normalize identically)
  s = s.replace(/\$\$[\s\S]*?\$\$/g, " ");
  s = s.replace(/\$[^$\n]*\$/g, " ");
  // Unwrap common text formatting commands iteratively
  for (let pass = 0; pass < 3; pass++) {
    s = s.replace(/\\(?:textbf|textit|emph|texttt|textsc|underline|section\*?|subsection\*?|subsubsection\*?|paragraph\*?|caption|mtag|mtagours|mbox|text)\{([^{}]*)\}/g, " $1 ");
  }
  // Remove remaining LaTeX commands
  s = s.replace(/\\[a-zA-Z@]+\*?(?:\[[^\]]*\])?/g, " ");
  s = s.replace(/[~{}\\_^&]/g, " ");
  s = s
    .toLowerCase()
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
    .trim();
  return s ? s.split(/\s+/).filter(Boolean) : [];
}

function extractCandidatePhrases(block) {
  const tex = String(block.tex || "");
  const zh = String(block.zh || "");
  const phrases = [];

  // 1. Explicit \caption{...} for figures & tables (extremely reliable!)
  const capIdx = tex.indexOf("\\caption");
  if (capIdx !== -1) {
    const capWords = stripLatexToWords(extractBraceArg(tex, capIdx + 8));
    if (capWords.length >= 4) phrases.push(capWords.slice(0, 6).join(" "));
    if (capWords.length >= 3) phrases.push(capWords.slice(0, 4).join(" "));
  }

  // 2. Explicit \section / \subsection heading
  const secMatch = tex.match(/\\(?:sub)*section\*?\{/);
  if (secMatch && secMatch.index !== undefined) {
    const headWords = stripLatexToWords(extractBraceArg(tex, secMatch.index + secMatch[0].length - 1));
    if (headWords.length >= 1) phrases.push(headWords.join(" "));
  }

  // 3. Body text n-grams (start + offset windows)
  const words = stripLatexToWords(tex);
  if (words.length >= 6) {
    phrases.push(words.slice(0, 6).join(" "));
    phrases.push(words.slice(1, 7).join(" "));
    if (words.length >= 12) {
      phrases.push(words.slice(6, 12).join(" "));
    }
    const mid = Math.floor(words.length / 2);
    if (mid + 5 <= words.length) {
      phrases.push(words.slice(mid, mid + 5).join(" "));
    }
  }
  if (words.length >= 4) {
    phrases.push(words.slice(0, 4).join(" "));
  }
  if (words.length >= 2 && words.length < 4) {
    phrases.push(words.join(" "));
  }

  // 4. Figure/Table placeholder blocks (e.g. intro-fig1 comment pointing to Figure 1)
  const figTabMatch = zh.match(/\*\*(Figure|Table)\s+(\d+)/i) || tex.match(/(Figure|Table)\s+(\d+)/i);
  if (figTabMatch) {
    phrases.push(`${figTabMatch[1].toLowerCase()} ${figTabMatch[2]}`);
  }

  return Array.from(new Set(phrases.filter((p) => p.length >= 4)));
}

function locateOffsetInSpans(spans, charIdx) {
  if (!spans || !spans.length) return { yFrac: 0.1, xFrac: 0.1 };
  let lo = 0;
  let hi = spans.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const sp = spans[mid];
    if (charIdx < sp.start) hi = mid - 1;
    else if (charIdx >= sp.end) lo = mid + 1;
    else return { yFrac: sp.yFrac, xFrac: sp.xFrac };
  }
  const clamped = Math.max(0, Math.min(spans.length - 1, lo));
  return { yFrac: spans[clamped].yFrac, xFrac: spans[clamped].xFrac };
}

function rebuildPdfBlockAnchors() {
  state.blockAnchors = new Map();
  state.pageBlocksMap = new Map();
  const sections = state.project?.sections || [];
  const totalPages = pdfViewer?.pageCount || state.project?.pdf_info?.pages || 0;
  if (!sections.length || !totalPages) return;

  const flat = [];
  for (const sec of sections) {
    for (const b of sec.blocks || []) {
      flat.push({ secId: sec.id, blockId: b.block_id, block: b, anchor: null });
    }
  }
  if (!flat.length) return;

  // Step 1: Prefer backend SyncTeX anchors when present; otherwise match via PDF.js page text index
  let minPageHint = 1;
  for (const item of flat) {
    const stx = item.block.pdf_anchor;
    if (stx && stx.page >= 1 && stx.page <= totalPages) {
      const yFrac = Math.max(0, Math.min(0.95, Number(stx.y_frac || 0)));
      item.anchor = {
        secId: item.secId,
        blockId: item.blockId,
        page: stx.page,
        yFrac,
        xFrac: null,
        pagePos: stx.page + yFrac,
        source: "synctex",
      };
      if (!/fig|tab/i.test(item.blockId)) {
        minPageHint = Math.max(minPageHint, stx.page);
      }
      continue;
    }

    if (!state.pdfPageIndex.length) continue;
    const phrases = extractCandidatePhrases(item.block);
    if (!phrases.length) continue;

    const isFloat = /fig|tab/i.test(item.blockId);
    const searchStart = Math.max(1, minPageHint - (isFloat ? 2 : 1));
    let hit = null;

    // Pass A: search forward from monotonic lower bound
    for (const phrase of phrases) {
      for (let p = searchStart; p <= state.pdfPageIndex.length; p++) {
        const pe = state.pdfPageIndex[p - 1];
        if (!pe) continue;
        const idx = pe.normText.indexOf(phrase);
        if (idx !== -1) {
          const loc = locateOffsetInSpans(pe.spans, idx);
          hit = { page: pe.page, yFrac: loc.yFrac, xFrac: loc.xFrac, source: "text" };
          break;
        }
      }
      if (hit) break;
    }

    // Pass B: fallback search from page 1 if not found forward (e.g. teaser fig on Page 1)
    if (!hit && searchStart > 1) {
      for (const phrase of phrases) {
        for (let p = 1; p < searchStart; p++) {
          const pe = state.pdfPageIndex[p - 1];
          if (!pe) continue;
          const idx = pe.normText.indexOf(phrase);
          if (idx !== -1) {
            const loc = locateOffsetInSpans(pe.spans, idx);
            hit = { page: pe.page, yFrac: loc.yFrac, xFrac: loc.xFrac, source: "text" };
            break;
          }
        }
        if (hit) break;
      }
    }

    if (hit) {
      item.anchor = {
        secId: item.secId,
        blockId: item.blockId,
        page: hit.page,
        yFrac: hit.yFrac,
        xFrac: hit.xFrac,
        pagePos: hit.page + hit.yFrac,
        source: hit.source,
      };
      if (!isFloat && hit.page >= minPageHint) {
        minPageHint = hit.page;
      }
    }
  }

  // Step 2: Interpolate any unmatched blocks (e.g. pure equation blocks) between matched neighbors
  for (let i = 0; i < flat.length; i++) {
    if (flat[i].anchor) continue;
    let prevIdx = -1;
    for (let j = i - 1; j >= 0; j--) {
      if (flat[j].anchor) {
        prevIdx = j;
        break;
      }
    }
    let nextIdx = -1;
    for (let j = i + 1; j < flat.length; j++) {
      if (flat[j].anchor) {
        nextIdx = j;
        break;
      }
    }
    let pos = 1.05;
    if (prevIdx !== -1 && nextIdx !== -1) {
      const t = (i - prevIdx) / (nextIdx - prevIdx);
      const a = flat[prevIdx].anchor.pagePos;
      const b = flat[nextIdx].anchor.pagePos;
      pos = b >= a ? a + t * (b - a) : a;
    } else if (prevIdx !== -1) {
      pos = Math.min(totalPages + 0.9, flat[prevIdx].anchor.pagePos + 0.08);
    } else if (nextIdx !== -1) {
      pos = Math.max(1.0, flat[nextIdx].anchor.pagePos - 0.08);
    } else {
      pos = 1 + (i / Math.max(1, flat.length)) * Math.max(0.9, totalPages - 0.1);
    }
    const page = Math.max(1, Math.min(totalPages, Math.floor(pos)));
    const yFrac = Math.max(0, Math.min(0.95, pos - page));
    flat[i].anchor = {
      secId: flat[i].secId,
      blockId: flat[i].blockId,
      page,
      yFrac,
      xFrac: null,
      pagePos: page + yFrac,
      source: "interp",
    };
  }

  // Step 3: Populate direct lookup map + ordered per-page map (for smooth monotonic PDF -> Text sync)
  for (const item of flat) {
    if (!item.anchor) continue;
    const key = `${item.secId}:${item.blockId}`;
    state.blockAnchors.set(key, item.anchor);
    const p = item.anchor.page;
    if (!state.pageBlocksMap.has(p)) state.pageBlocksMap.set(p, []);
    state.pageBlocksMap.get(p).push(item.anchor);
  }
}

function getBlockAnchor(secId, blockId) {
  return state.blockAnchors.get(`${secId}:${blockId}`) || null;
}

function syncPdfToBlock(secId, blockId, { smooth = true, flash = false } = {}) {
  if (!state.syncScroll || !pdfViewer?.pdfDoc) return;
  if (document.getElementById("pdfPane")?.classList.contains("hidden")) return;
  const anchor = getBlockAnchor(secId, blockId);
  if (!anchor) return;
  syncCtrl.suppressPdfUntil = performance.now() + (smooth ? 550 : 240);
  pdfViewer.scrollToPagePosition(anchor.pagePos, { smooth, headroom: 0.15 });
  if (flash) {
    pdfViewer.flashSyncGuide(anchor.page, anchor.yFrac, anchor.xFrac);
  }
}

function syncPdfToSection(secId, { smooth = true } = {}) {
  if (!state.syncScroll || !pdfViewer?.pdfDoc) return;
  if (document.getElementById("pdfPane")?.classList.contains("hidden")) return;
  const sec = getSectionObj(secId);
  if (!sec || !sec.blocks?.length) return;
  const firstAnchor = getBlockAnchor(sec.id, sec.blocks[0].block_id);
  if (firstAnchor) {
    syncCtrl.suppressPdfUntil = performance.now() + (smooth ? 550 : 240);
    pdfViewer.scrollToPagePosition(firstAnchor.pagePos, { smooth, headroom: 0.1 });
  }
}

// ---- Pane Scroll Position Helpers ----
function getPaneVisibleBlock(paneEl, cardSelector, idAttr) {
  if (!paneEl) return null;
  const cards = Array.from(paneEl.querySelectorAll(cardSelector));
  if (!cards.length) return null;

  const cRect = paneEl.getBoundingClientRect();
  const refY = cRect.top + 38;
  for (let i = 0; i < cards.length; i++) {
    const r = cards[i].getBoundingClientRect();
    if (r.bottom > refY || i === cards.length - 1) {
      const h = Math.max(1, r.height);
      const frac = Math.max(0, Math.min(1, (refY - r.top) / h));
      return {
        blockId: cards[i].dataset[idAttr],
        index: i,
        frac,
        total: cards.length,
      };
    }
  }
  return null;
}

function scrollPaneToBlockProgress(paneEl, cardSelector, blockId, frac = 0, { smooth = false } = {}) {
  if (!paneEl || !blockId) return;
  const card = paneEl.querySelector(`${cardSelector}="${CSS.escape(blockId)}"]`);
  if (!card) return;
  const cRect = paneEl.getBoundingClientRect();
  const r = card.getBoundingClientRect();
  const cardTop = r.top - cRect.top + paneEl.scrollTop;
  const maxScroll = Math.max(0, paneEl.scrollHeight - paneEl.clientHeight);
  const target = Math.max(0, Math.min(maxScroll, cardTop + frac * card.offsetHeight - 24));
  if (Math.abs(paneEl.scrollTop - target) < 1) return;
  if (smooth) paneEl.scrollTo({ top: target, behavior: "smooth" });
  else paneEl.scrollTop = target;
}

function syncPeersFromTextPane(sourceSide) {
  if (!state.syncScroll) return;
  const sec = getSectionObj();
  if (!sec || !sec.blocks?.length) return;

  const zhEl = document.getElementById("zhPaneBody");
  const texEl = document.getElementById("texPaneBody");
  const zhVisible = !document.getElementById("zhPane").classList.contains("hidden") && state.zhView === "cards";
  const texVisible =
    !document.getElementById("texPane").classList.contains("hidden") &&
    !state.activeExtraFile &&
    !state.activeTreeFile &&
    state.texView === "cards";
  const pdfVisible = !document.getElementById("pdfPane").classList.contains("hidden") && Boolean(pdfViewer?.pdfDoc);

  const cur =
    sourceSide === "zh"
      ? zhVisible
        ? getPaneVisibleBlock(zhEl, "[data-block]", "block")
        : null
      : texVisible
      ? getPaneVisibleBlock(texEl, "[data-tex-card]", "texCard")
      : null;
  if (!cur || !cur.blockId) return;

  // 1. Sync counterpart text pane (Chinese <-> TeX)
  if (sourceSide === "zh" && texVisible) {
    syncCtrl.suppressTexUntil = performance.now() + 220;
    scrollPaneToBlockProgress(texEl, "[data-tex-card", cur.blockId, cur.frac, { smooth: false });
  } else if (sourceSide === "tex" && zhVisible) {
    syncCtrl.suppressZhUntil = performance.now() + 220;
    scrollPaneToBlockProgress(zhEl, "[data-block", cur.blockId, cur.frac, { smooth: false });
  }

  // 2. Sync right PDF pane to exact block coordinate (with gentle within-block progression)
  if (pdfVisible) {
    const anchor = getBlockAnchor(sec.id, cur.blockId);
    if (anchor) {
      let targetPos = anchor.pagePos;
      const nextBlk = sec.blocks[cur.index + 1];
      if (nextBlk) {
        const nextAnchor = getBlockAnchor(sec.id, nextBlk.block_id);
        if (nextAnchor && nextAnchor.page === anchor.page && nextAnchor.yFrac > anchor.yFrac) {
          targetPos = anchor.pagePos + cur.frac * (nextAnchor.pagePos - anchor.pagePos);
        } else if (nextAnchor && nextAnchor.page === anchor.page + 1 && anchor.yFrac > 0.65) {
          targetPos = anchor.pagePos + cur.frac * Math.min(0.3, 1.0 - anchor.yFrac);
        }
      }
      syncCtrl.suppressPdfUntil = performance.now() + 240;
      pdfViewer.scrollToPagePosition(targetPos, { smooth: false, headroom: 0.14 });
    }
  }
}

function handlePdfScrollSync(pos, programmatic) {
  if (!state.syncScroll || programmatic) return;
  const now = performance.now();
  if (now < syncCtrl.suppressPdfUntil) return;
  if (syncCtrl.leader && syncCtrl.leader !== "pdf" && now < syncCtrl.leaderUntil) return;

  // Find ordered blocks living on this PDF page (or nearest previous page with blocks)
  let pageBlocks = state.pageBlocksMap.get(pos.page);
  let effFrac = pos.fraction;
  if (!pageBlocks || !pageBlocks.length) {
    for (let p = pos.page - 1; p >= 1; p--) {
      if (state.pageBlocksMap.has(p)) {
        pageBlocks = state.pageBlocksMap.get(p);
        effFrac = 1.0;
        break;
      }
    }
  }
  if (!pageBlocks || !pageBlocks.length) return;

  // Prefer non-float prose blocks if available, else all blocks on page
  const primary = pageBlocks.filter((a) => !/fig|tab/i.test(a.blockId));
  const pool = primary.length ? primary : pageBlocks;
  const scaled = Math.max(0, Math.min(pool.length - 0.001, effFrac * pool.length));
  const idx = Math.floor(scaled);
  const withinFrac = Math.max(0, Math.min(1, scaled - idx));
  const target = pool[idx];
  if (!target) return;

  const applyScrollToTarget = () => {
    const zhEl = document.getElementById("zhPaneBody");
    const texEl = document.getElementById("texPaneBody");
    if (!document.getElementById("zhPane").classList.contains("hidden") && state.zhView === "cards") {
      syncCtrl.suppressZhUntil = performance.now() + 240;
      scrollPaneToBlockProgress(zhEl, "[data-block", target.blockId, withinFrac, { smooth: false });
    }
    if (
      !document.getElementById("texPane").classList.contains("hidden") &&
      !state.activeExtraFile &&
      !state.activeTreeFile &&
      state.texView === "cards"
    ) {
      syncCtrl.suppressTexUntil = performance.now() + 240;
      scrollPaneToBlockProgress(texEl, "[data-tex-card", target.blockId, withinFrac, { smooth: false });
    }
  };

  if (target.secId === state.activeSection) {
    clearTimeout(syncCtrl.pdfSwitchTimer);
    applyScrollToTarget();
  } else {
    // Debounce cross-section switch so fast multi-page PDF scrolling doesn't flicker sections
    clearTimeout(syncCtrl.pdfSwitchTimer);
    syncCtrl.pdfSwitchTimer = setTimeout(() => {
      if (!state.syncScroll) return;
      if (state.unsavedZh || state.unsavedTex || state.unsavedTreeFile || state.openAnnFormBlock || state.editingAnnId) {
        return;
      }
      if (target.secId !== state.activeSection) {
        state.activeExtraFile = null;
        state.activeTreeFile = null;
        state.activeSection = target.secId;
        state.activeBlockId = target.blockId;
        refreshAll();
      }
      requestAnimationFrame(applyScrollToTarget);
    }, 180);
  }
}

function setupThreeWayScrollSync() {
  const zhEl = document.getElementById("zhPaneBody");
  const texEl = document.getElementById("texPaneBody");
  const pdfEl = document.getElementById("pdfContainer");

  const markLeader = (side) => {
    syncCtrl.leader = side;
    syncCtrl.leaderUntil = performance.now() + 360;
  };
  for (const evt of ["wheel", "pointerdown", "touchstart"]) {
    zhEl?.addEventListener(evt, () => markLeader("zh"), { passive: true });
    texEl?.addEventListener(evt, () => markLeader("tex"), { passive: true });
    pdfEl?.addEventListener(evt, () => markLeader("pdf"), { passive: true });
  }

  zhEl?.addEventListener(
    "scroll",
    () => {
      if (syncCtrl.zhRaf) return;
      syncCtrl.zhRaf = requestAnimationFrame(() => {
        syncCtrl.zhRaf = 0;
        if (!state.syncScroll) return;
        const now = performance.now();
        if (now < syncCtrl.suppressZhUntil) return;
        if (syncCtrl.leader && syncCtrl.leader !== "zh" && now < syncCtrl.leaderUntil) return;
        syncPeersFromTextPane("zh");
      });
    },
    { passive: true }
  );

  texEl?.addEventListener(
    "scroll",
    () => {
      if (syncCtrl.texRaf) return;
      syncCtrl.texRaf = requestAnimationFrame(() => {
        syncCtrl.texRaf = 0;
        if (!state.syncScroll) return;
        const now = performance.now();
        if (now < syncCtrl.suppressTexUntil) return;
        if (syncCtrl.leader && syncCtrl.leader !== "tex" && now < syncCtrl.leaderUntil) return;
        syncPeersFromTextPane("tex");
      });
    },
    { passive: true }
  );
}

function initPdfViewer() {
  const container = document.getElementById("pdfContainer");
  pdfViewer = new PdfViewer(container, {
    onLoaded({ pageCount, scale }) {
      document.getElementById("pdfPageTotal").textContent = `/ ${pageCount}`;
      document.getElementById("pdfPageInput").value = "1";
      document.getElementById("pdfZoomLabel").textContent = `${Math.round(scale * 100)}%`;
    },
    onPageChange(page) {
      const inp = document.getElementById("pdfPageInput");
      if (inp && document.activeElement !== inp) {
        inp.value = String(page);
      }
    },
    onZoomChange(scale) {
      document.getElementById("pdfZoomLabel").textContent = `${Math.round(scale * 100)}%`;
    },
    onScrollPosition(pos, programmatic) {
      handlePdfScrollSync(pos, programmatic);
    },
  });
}

async function refreshPdf(forceReload = false) {
  const info = state.project?.pdf_info || {};
  const chip = document.getElementById("pdfMetaChip");
  const openLink = document.getElementById("openPdfLink");
  const pidQ = state.activeProjectId ? `project_id=${encodeURIComponent(state.activeProjectId)}&` : "";
  openLink.href = `/api/pdf?${pidQ}t=${info.mtime || 0}`;

  if (!info.exists) {
    chip.textContent = "尚未生成 PDF（点击编译）";
    document.getElementById("pdfPageTotal").textContent = "/ 0";
    state.loadedPdfSig = "";
    state.pdfPageIndex = [];
    state.blockAnchors = new Map();
    state.pageBlocksMap = new Map();
    pdfViewer?.showEmpty("尚未生成 PDF，点击右上角「编译 PDF」生成预览");
    return;
  }

  const sizeMb = (info.size / (1024 * 1024)).toFixed(2);
  const pageTxt = info.pages ? `${info.pages} 页 · ` : "";
  chip.textContent = `${pageTxt}${sizeMb} MB`;

  const sig = `${state.activeProjectId || "__active__"}:${info.mtime}:${info.size}`;
  if (!forceReload && sig === state.loadedPdfSig && pdfViewer?.pdfDoc) {
    rebuildPdfBlockAnchors();
    return;
  }

  const preservePos = Boolean(forceReload && state.loadedPdfSig.startsWith(`${state.activeProjectId || "__active__"}:`));
  state.loadedPdfSig = sig;
  const bust = forceReload ? `&v=${Date.now()}` : "";
  const url = `/api/pdf?${pidQ}t=${info.mtime}${bust}`;
  try {
    const doc = await pdfViewer.load(url, { preservePosition: preservePos });
    if (!doc) return;
    if (!info.pages && doc.numPages) {
      chip.textContent = `${doc.numPages} 页 · ${sizeMb} MB`;
    }
    state.pdfPageIndex = await pdfViewer.extractPageTextIndex();
    rebuildPdfBlockAnchors();
    if (state.syncScroll && !preservePos && state.activeSection) {
      syncPdfToSection(state.activeSection, { smooth: false });
    }
  } catch (err) {
    console.warn("PDF load failed:", err);
    pdfViewer?.showEmpty(`PDF 加载失败：${escHtml(err.message)}`);
  }
}

function buildDiskSnapshotKey(proj, treeFile) {
  if (!proj) return "";
  return JSON.stringify({
    pid: proj.project_id,
    acl: proj.acl_dir,
    title: proj.title,
    pdf: proj.pdf_info,
    sections: (proj.sections || []).map((s) => [s.id, s.raw_zh, s.raw_tex]),
    extra: proj.extra_files || {},
    anns: proj.annotations || [],
    dirty: proj.dirty_blocks || {},
    treeFile: treeFile ? [treeFile.path, treeFile.content] : null,
  });
}

async function reloadFromDisk({ silent = false, forcePdf = true } = {}) {
  if (state.refreshing) return;
  const hasUnsaved = state.unsavedZh || state.unsavedTex || state.unsavedTreeFile;
  if (silent) {
    if (hasUnsaved || state.openAnnFormBlock || state.editingAnnId || state.compiling) return;
  } else if (hasUnsaved) {
    if (!confirm("当前编辑器有未保存修改，从本地重新加载将覆盖这些未保存内容。是否继续刷新？")) {
      return;
    }
  }

  state.refreshing = true;
  const btn = document.getElementById("refreshDiskBtn");
  if (!silent && btn) btn.classList.add("btn-spinning");

  const zhBody = document.getElementById("zhPaneBody");
  const texBody = document.getElementById("texPaneBody");
  const prevZhScroll = zhBody ? zhBody.scrollTop : 0;
  const prevTexScroll = texBody ? texBody.scrollTop : 0;
  const prevPdfMtime = state.project?.pdf_info?.mtime || 0;
  const prevSection = state.activeSection;
  const prevExtra = state.activeExtraFile;
  const prevTreePath = state.activeTreeFile?.path || null;
  const prevSnap = silent ? buildDiskSnapshotKey(state.project, state.activeTreeFile) : "";

  try {
    const [freshProj, freshTreeFile] = await Promise.all([
      apiGet("/api/project"),
      prevTreePath
        ? apiGet(`/api/projects/${encodeURIComponent(activeProjectKey())}/file?path=${encodeURIComponent(prevTreePath)}`).catch(() => null)
        : Promise.resolve(null),
      refreshLibrary(),
    ]);

    const nextTreeFile =
      prevTreePath && freshTreeFile && freshTreeFile.kind === "text"
        ? { path: freshTreeFile.path, name: freshTreeFile.name, content: freshTreeFile.content || "" }
        : null;

    if (silent) {
      const nextSnap = buildDiskSnapshotKey(freshProj, nextTreeFile);
      if (nextSnap === prevSnap) {
        return;
      }
    }

    state.project = freshProj;
    if (freshProj?.project_id) state.activeProjectId = freshProj.project_id;
    state.unsavedZh = false;
    state.unsavedTex = false;
    state.unsavedTreeFile = false;

    const secs = freshProj?.sections || [];
    if (prevSection && secs.some((s) => s.id === prevSection)) {
      state.activeSection = prevSection;
    } else if (secs.length) {
      state.activeSection = secs[0].id;
    } else {
      state.activeSection = null;
    }

    state.activeExtraFile =
      prevExtra && freshProj?.extra_files && prevExtra in freshProj.extra_files ? prevExtra : null;
    state.activeTreeFile = nextTreeFile;

    refreshAll();
    const pdfChanged = (freshProj?.pdf_info?.mtime || 0) !== prevPdfMtime;
    if (forcePdf || pdfChanged) {
      refreshPdf(true);
    }
    if (!silent || state.sideTab === "files") {
      await refreshFileTree();
    }

    requestAnimationFrame(() => {
      const zb = document.getElementById("zhPaneBody");
      const tb = document.getElementById("texPaneBody");
      if (zb) zb.scrollTop = prevZhScroll;
      if (tb) tb.scrollTop = prevTexScroll;
    });

    if (silent) {
      showToast("已自动同步本地最新修改", 2000);
    } else {
      showToast("已从本地磁盘刷新最新内容", 2000);
    }
  } catch (err) {
    if (!silent) showToast(`刷新失败: ${err.message}`, 3600);
  } finally {
    state.refreshing = false;
    if (btn) btn.classList.remove("btn-spinning");
  }
}

window.__paperWriterRefresh = function () {
  reloadFromDisk({ silent: false, forcePdf: true });
  return true;
};

function refreshAll() {
  renderSidebar();
  renderHeaderCounters();
  renderZhPane();
  renderTexPane();
  updateSaveIndicator();
  refreshPdf(false);
}

async function saveZh() {
  const sec = getSectionObj();
  if (!sec) return;
  const payload =
    state.zhView === "raw"
      ? { section: sec.id, raw_md: sec.raw_zh }
      : { section: sec.id, blocks: sec.blocks.map((b) => ({ block_id: b.block_id, zh: b.zh })) };
  const res = await apiPost("/api/save_zh", payload);
  state.project = res.project;
  state.unsavedZh = false;
  refreshAll();
  refreshLibrary();
  showToast(`已保存 ${sec.zh_path} 并更新 zh_full.md`);
}

async function saveTreeFile() {
  if (!state.activeTreeFile) return;
  const res = await apiPost(`/api/projects/${encodeURIComponent(activeProjectKey())}/file`, {
    path: state.activeTreeFile.path,
    content: state.activeTreeFile.content,
  });
  state.unsavedTreeFile = false;
  if (res.project) state.project = res.project;
  refreshAll();
  refreshLibrary();
  showToast(`已保存 ${state.activeTreeFile.path}`);
}

async function saveTex(markSynced = false) {
  if (state.activeTreeFile) {
    await saveTreeFile();
    return;
  }
  let payload;
  if (state.activeExtraFile) {
    payload = { target: state.activeExtraFile, raw_tex: state.project.extra_files[state.activeExtraFile] };
  } else {
    const sec = getSectionObj();
    if (!sec) return;
    payload =
      state.texView === "raw"
        ? { target: sec.id, raw_tex: sec.raw_tex, mark_synced: markSynced }
        : { target: sec.id, blocks: sec.blocks.map((b) => ({ block_id: b.block_id, tex: b.tex })), mark_synced: markSynced };
  }
  const res = await apiPost("/api/save_tex", payload);
  state.project = res.project;
  state.unsavedTex = false;
  refreshAll();
  refreshLibrary();
  showToast("已保存 TeX 文件");
}

async function saveAllDirtyEditors() {
  if (state.unsavedZh) await saveZh();
  if (state.unsavedTex) await saveTex(false);
  if (state.unsavedTreeFile) await saveTreeFile();
}

async function selectSection(secId, { syncPdf = true } = {}) {
  await saveAllDirtyEditors();
  state.activeExtraFile = null;
  state.activeTreeFile = null;
  state.activeSection = secId;
  state.activeBlockId = null;
  state.openAnnFormBlock = null;
  state.editingAnnId = null;
  state.editDraftQuote = "";
  state.focusedAnnId = null;
  refreshAll();
  const zhEl = document.getElementById("zhPaneBody");
  const texEl = document.getElementById("texPaneBody");
  if (zhEl) zhEl.scrollTop = 0;
  if (texEl) texEl.scrollTop = 0;
  if (syncPdf && state.syncScroll) {
    syncPdfToSection(secId, { smooth: true });
  }
}

async function selectExtraFile(fn) {
  await saveAllDirtyEditors();
  state.activeTreeFile = null;
  state.activeExtraFile = fn;
  if (state.layoutMode === "zh-pdf") applyLayoutMode("three");
  renderSidebar();
  renderTexPane();
}

async function runCompile() {
  if (state.compiling || !state.project?.exists) return;
  await saveAllDirtyEditors();
  state.compiling = true;
  const btn = document.getElementById("compileBtn");
  btn.disabled = true;
  btn.textContent = "编译中...";
  try {
    const res = await apiPost("/api/compile", {});
    state.project.pdf_info = res.pdf_info;
    if (res.pdf_anchors && typeof res.pdf_anchors === "object") {
      for (const sec of state.project.sections || []) {
        for (const b of sec.blocks || []) {
          const k = `${sec.id}:${b.block_id}`;
          if (res.pdf_anchors[k]) b.pdf_anchor = res.pdf_anchors[k];
        }
      }
    }
    await refreshPdf(true);
    refreshLibrary();
    const drawer = document.getElementById("buildLogDrawer");
    const pre = document.getElementById("buildLogPre");
    const sum = document.getElementById("logSummary");
    pre.textContent = res.log_tail || "";
    const secs = (res.duration_ms / 1000).toFixed(2);
    if (res.ok) {
      sum.textContent = `编译成功 · ${res.pages || "?"} 页 · 用时 ${secs}s · Warnings: ${(res.warnings || []).length}`;
      showToast(`PDF 编译成功 (${res.pages || "?"} 页, ${secs}s)`);
    } else {
      sum.textContent = `编译失败 (exit ${res.returncode}) · Errors: ${(res.errors || []).length}`;
      drawer.classList.remove("hidden");
      showToast("PDF 编译出错，请查看下方日志");
    }
  } catch (err) {
    showToast("编译请求失败: " + err.message);
  } finally {
    state.compiling = false;
    btn.disabled = false;
    btn.textContent = "编译 PDF";
  }
}

function openAnnModal() {
  const modal = document.getElementById("annModal");
  const body = document.getElementById("annModalBody");
  const dirty = Object.values(state.project?.dirty_blocks || {});
  const anns = state.project?.annotations || [];
  const openAnns = anns.filter((a) => a.status !== "resolved");
  const resolvedAnns = anns.filter((a) => a.status === "resolved");
  const sortedAnns = [...openAnns, ...resolvedAnns];
  const getBlockText = (secId, blockId) => {
    const sec = getSectionObj(secId);
    const blk = sec ? sec.blocks.find((b) => b.block_id === blockId) : null;
    return blk ? blk.zh : "";
  };

  let html = `<h4 style="margin:0 0 8px;">批注总览 (待处理 ${openAnns.length} · 已处理 ${resolvedAnns.length})</h4>`;
  if (!sortedAnns.length) {
    html += `<p style="color:var(--muted);">暂无批注。在左侧任一中文段落点击“+ 批注”即可添加。</p>`;
  } else {
    html += sortedAnns.map((a) => renderAnnItemHtml(a, a.section, getBlockText(a.section, a.block_id), true)).join("");
  }

  html += `<h4 style="margin:14px 0 8px;">待同步英文的中文修改 (${dirty.length})</h4>`;
  if (!dirty.length) {
    html += `<p style="color:var(--muted);">当前所有中文段落均已与同步基线一致。</p>`;
  } else {
    html += dirty
      .map(
        (d) => `
      <div class="ann-item" style="border-left-color:var(--amber-border);">
        <div class="ann-meta">
          <span><b>${escHtml(d.section)}</b> · @${escHtml(d.block_id)}</span>
          <button type="button" class="btn btn-xs" data-jump-sec="${escHtml(d.section)}" data-jump-blk="${escHtml(d.block_id)}">定位</button>
        </div>
        <div style="font-size:11.5px;color:var(--muted);">修改后：${escHtml(d.current_zh.slice(0, 180))}${d.current_zh.length > 180 ? "..." : ""}</div>
      </div>`
      )
      .join("");
  }
  body.innerHTML = html;
  bindAnnActionButtons(body, (a) => getBlockText(a.section, a.block_id), true);
  body.querySelectorAll("[data-jump-sec]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      modal.classList.add("hidden");
      await selectSection(btn.dataset.jumpSec);
      if (btn.dataset.jumpAnn) locateAnnInEditor(btn.dataset.jumpAnn);
      else highlightBlock(btn.dataset.jumpBlk, true);
    });
  });
  openModal("annModal");
}

function buildAiSyncPrompt() {
  const openCount = (state.project?.annotations || []).filter((a) => a.status === "open").length;
  const dirtyCount = Object.keys(state.project?.dirty_blocks || {}).length;
  const aclDir = state.project?.acl_dir || "";
  const mainTex = state.project?.main_tex || "main.tex";
  const mainPdf = mainTex.replace(/\.tex$/i, ".pdf");
  const texBin = (state.project?.texlive_bin || "").trim().replace(/\/+$/, "");
  const latexmkCmd = texBin ? `${texBin}/latexmk` : "latexmk";

  return [
    `请读取论文项目 \`${aclDir}\` 中的 \`${aclDir}/studio/annotations.json\`，处理其中全部 \`status == "open"\` 的未处理批注（当前 ${openCount} 条）以及 \`dirty_blocks\` 中的中文直接修改记录（当前 ${dirtyCount} 处），完成中英文论文同步修改并重新编译 PDF：`,
    `1. 文件与 @block 对照结构：\`${aclDir}/zh/*.md\`（使用 \`<!-- @block: id -->\`）与 \`${aclDir}/sections/*.tex\`（使用 \`% @block: id\`）按块一一对应。请同步修改对应中文 \`zh/*.md\` 与英文 \`sections/*.tex\`，保持两侧 \`@block\` ID 与顺序严格一致，并同步更新 \`${aclDir}/zh_full.md\`。`,
    `2. 论文写作规范：行文平实直接、去防御性，保持学术严谨；若批注涉及图表或表格调整，请同时编译并检查 PDF 页面排版。`,
    `3. 编译与状态回写：在 \`${aclDir}\` 目录下使用 \`${latexmkCmd} -pdf -synctex=1 -interaction=nonstopmode -outdir=build ${mainTex} && cp build/${mainPdf} ${mainPdf}\` 编译最新 PDF 并确认无报错；完成后更新 \`${aclDir}/studio/annotations.json\`，将已处理批注设为 \`"status": "resolved"\`，在每条批注的 \`"resolution_note"\` 字段简明说明修改内容，并更新 \`baselines\` 且清空已同步的 \`dirty_blocks\`。`,
  ].join("\n");
}

// ===== Event Wiring =====
function wireEvents() {
  // Sidebar collapse & tabs
  document.getElementById("toggleSidebarBtn").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("collapsed");
    requestAnimationFrame(() => {
      resizeAllBlockTextareas();
      if (pdfViewer?.pdfDoc && pdfViewer.fitMode === "width") pdfViewer.fitWidth();
    });
  });
  document.getElementById("brandProjectTrigger").addEventListener("click", () => {
    document.getElementById("sidebar").classList.remove("collapsed");
    setSideTab("projects");
  });
  document.getElementById("tabProjectsBtn").addEventListener("click", () => setSideTab("projects"));
  document.getElementById("tabSectionsBtn").addEventListener("click", () => setSideTab("sections"));
  document.getElementById("tabFilesBtn").addEventListener("click", () => setSideTab("files"));

  // Close modal buttons & backdrop click
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll(".modal-backdrop").forEach((bd) => {
    bd.addEventListener("click", (e) => {
      if (e.target === bd) bd.classList.add("hidden");
    });
  });

  // Library toolbar & modals
  document.getElementById("projectSearchInput").addEventListener("input", renderProjectList);
  document.getElementById("newCategoryBtn").addEventListener("click", () => {
    const prefix = getCurrentCategoryForCreate();
    openCategoryModal("create", prefix ? `${prefix}/` : "");
  });
  document.getElementById("addProjectBtn").addEventListener("click", () => openAddProjectModal("link"));
  document.getElementById("confirmCategoryBtn").addEventListener("click", submitCategoryModal);
  document.getElementById("categoryNameInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") submitCategoryModal();
  });
  document.getElementById("confirmMoveProjectBtn").addEventListener("click", submitMoveProjectModal);
  document.querySelectorAll("#addProjectTabs button").forEach((btn) => {
    btn.addEventListener("click", () => setAddProjectTab(btn.dataset.aptab));
  });
  document.getElementById("pickLinkDirBtn").addEventListener("click", () => {
    if (!postNative("pickDirectory", { title: "选择要关联或导入的本地论文目录", target: "linkProject" })) {
      showToast("浏览器模式请直接粘贴本地目录绝对路径");
    }
  });
  document.getElementById("confirmAddProjectBtn").addEventListener("click", submitAddProjectModal);
  document.getElementById("confirmRenameProjectBtn").addEventListener("click", submitRenameProjectModal);

  // Sections tab shortcuts
  document.getElementById("quickAddSectionBtn").addEventListener("click", () => {
    openFsModal("create-file", "sections/");
  });
  document.getElementById("revealActiveProjBtn").addEventListener("click", async () => {
    try {
      await apiPost(`/api/projects/${encodeURIComponent(activeProjectKey())}/reveal`, {});
    } catch (err) {
      showToast(err.message, 3200);
    }
  });

  // File Tree toolbar & root drop zone
  document.getElementById("fsNewFileBtn").addEventListener("click", () => openFsModal("create-file", ""));
  document.getElementById("fsNewFolderBtn").addEventListener("click", () => openFsModal("mkdir", ""));
  document.getElementById("fsRefreshBtn").addEventListener("click", () => {
    refreshFileTree();
    showToast("文件树已刷新", 1400);
  });
  document.getElementById("fsToggleBuildBtn").addEventListener("click", () => {
    state.showBuildDir = !state.showBuildDir;
    refreshFileTree();
  });
  document.getElementById("fsRevealRootBtn").addEventListener("click", async () => {
    try {
      await apiPost(`/api/projects/${encodeURIComponent(activeProjectKey())}/reveal`, {});
    } catch (err) {
      showToast(err.message, 3200);
    }
  });

  const rootDrop = document.getElementById("treeRootDrop");
  rootDrop.addEventListener("dragover", (e) => {
    if (!state.draggedTreePath) return;
    e.preventDefault();
    rootDrop.classList.add("drag-over");
  });
  rootDrop.addEventListener("dragleave", () => rootDrop.classList.remove("drag-over"));
  rootDrop.addEventListener("drop", async (e) => {
    e.preventDefault();
    rootDrop.classList.remove("drag-over");
    const src = state.draggedTreePath || e.dataTransfer?.getData("text/tree-path");
    state.draggedTreePath = null;
    if (!src) return;
    await performFsMove(src, "");
  });

  document.getElementById("confirmFsModalBtn").addEventListener("click", submitFsModal);
  document.getElementById("fsPathInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") submitFsModal();
  });
  document.getElementById("previewRevealBtn").addEventListener("click", async () => {
    if (!state.previewRelPath) return;
    try {
      await apiPost(`/api/projects/${encodeURIComponent(activeProjectKey())}/reveal`, { path: state.previewRelPath });
    } catch (err) {
      showToast(err.message, 3200);
    }
  });

  // Workspace controls (exact existing behavior + PDF.js & Settings)
  window.addEventListener("resize", () =>
    requestAnimationFrame(() => {
      resizeAllBlockTextareas();
      if (pdfViewer?.pdfDoc && pdfViewer.fitMode === "width") pdfViewer.fitWidth();
    })
  );

  // Settings modal & quick sync toggle
  document.getElementById("settingsBtn").addEventListener("click", openSettingsModal);
  document.getElementById("saveSettingsBtn").addEventListener("click", saveSettingsModal);
  document.getElementById("syncScrollBtn").addEventListener("click", () => {
    setSyncScrollEnabled(!state.syncScroll, { persist: true, silent: false });
  });

  // PDF.js toolbar controls
  document.getElementById("pdfPrevPageBtn").addEventListener("click", () => {
    if (pdfViewer?.pdfDoc) pdfViewer.scrollToPage(pdfViewer.currentPage - 1, true);
  });
  document.getElementById("pdfNextPageBtn").addEventListener("click", () => {
    if (pdfViewer?.pdfDoc) pdfViewer.scrollToPage(pdfViewer.currentPage + 1, true);
  });
  document.getElementById("pdfPageInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && pdfViewer?.pdfDoc) {
      const p = parseInt(e.target.value, 10);
      if (Number.isFinite(p)) pdfViewer.scrollToPage(p, true);
      e.target.blur();
    }
  });
  document.getElementById("pdfZoomOutBtn").addEventListener("click", () => pdfViewer?.zoomOut());
  document.getElementById("pdfZoomInBtn").addEventListener("click", () => pdfViewer?.zoomIn());
  document.getElementById("pdfFitWidthBtn").addEventListener("click", () => pdfViewer?.fitWidth());
  document.querySelectorAll("#layoutModeGroup button").forEach((btn) => {
    btn.addEventListener("click", () => applyLayoutMode(btn.dataset.mode));
  });
  document.getElementById("zhViewCardsBtn").addEventListener("click", async () => {
    if (state.unsavedZh) await saveZh();
    state.zhView = "cards";
    renderZhPane();
  });
  document.getElementById("zhViewRawBtn").addEventListener("click", async () => {
    if (state.unsavedZh) await saveZh();
    state.zhView = "raw";
    renderZhPane();
  });
  document.getElementById("texViewCardsBtn").addEventListener("click", async () => {
    if (state.unsavedTex) await saveTex();
    state.texView = "cards";
    renderTexPane();
  });
  document.getElementById("texViewRawBtn").addEventListener("click", async () => {
    if (state.unsavedTex) await saveTex();
    state.texView = "raw";
    renderTexPane();
  });

  document.getElementById("saveZhBtn").addEventListener("click", saveZh);
  document.getElementById("saveTexBtn").addEventListener("click", () => saveTex(false));
  document.getElementById("compileBtn").addEventListener("click", runCompile);
  document.getElementById("refreshDiskBtn").addEventListener("click", () => {
    reloadFromDisk({ silent: false, forcePdf: true });
  });

  // Auto-sync external disk edits cleanly when returning focus to the app
  const triggerSilentSync = () => {
    const now = Date.now();
    if (now - state.lastAutoSyncCheckAt < 1200) return;
    state.lastAutoSyncCheckAt = now;
    reloadFromDisk({ silent: true, forcePdf: false });
  };
  window.addEventListener("focus", triggerSilentSync);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") triggerSilentSync();
  });

  document.getElementById("markSectionSyncedBtn").addEventListener("click", async () => {
    const sec = getSectionObj();
    if (!sec) return;
    const keys = sec.blocks.filter((b) => b.dirty).map((b) => `${sec.id}:${b.block_id}`);
    if (!keys.length) return;
    const res = await apiPost("/api/mark_synced", { keys });
    state.project = res.project;
    refreshAll();
    refreshLibrary();
    showToast("本节已标记为同步");
  });

  document.getElementById("dirtyCountPill").addEventListener("click", () => {
    const first = Object.values(state.project?.dirty_blocks || {})[0];
    if (!first) return openAnnModal();
    selectSection(first.section).then(() => highlightBlock(first.block_id, true));
  });
  document.getElementById("annCountPill").addEventListener("click", openAnnModal);

  document.getElementById("toggleLogBtn").addEventListener("click", () => {
    document.getElementById("buildLogDrawer").classList.toggle("hidden");
  });
  document.getElementById("closeLogBtn").addEventListener("click", () => {
    document.getElementById("buildLogDrawer").classList.add("hidden");
  });

  document.getElementById("copyPromptBtn").addEventListener("click", async () => {
    await saveAllDirtyEditors();
    const prompt = buildAiSyncPrompt();
    try {
      if (!postNative("copyText", { text: prompt })) {
        await navigator.clipboard.writeText(prompt);
      }
      showToast("已保存并复制完整 AI 同步指令到剪贴板");
    } catch {
      window.prompt("复制以下同步指令发给 AI 助手（可直接用于新对话窗口）：", prompt);
    }
  });

  document.addEventListener("keydown", (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "s") {
      e.preventDefault();
      saveAllDirtyEditors();
    } else if (mod && e.key.toLowerCase() === "r" && !e.shiftKey) {
      e.preventDefault();
      reloadFromDisk({ silent: false, forcePdf: true });
    } else if (mod && e.key === "Enter") {
      e.preventDefault();
      runCompile();
    } else if (e.key === "Escape") {
      document.querySelectorAll(".modal-backdrop:not(.hidden)").forEach((m) => m.classList.add("hidden"));
    }
  });
}

async function boot() {
  initPdfViewer();
  setupThreeWayScrollSync();
  wireEvents();
  try {
    state.settings = await apiGet("/api/settings");
    applySyncScrollUI(state.settings?.sync_scroll !== false);
  } catch {
    applySyncScrollUI(true);
  }
  await refreshLibrary();
  const proj = await apiGet("/api/project");
  applyLayoutMode("zh-pdf");
  applyLoadedProject(proj, true);
  setSideTab("sections");
}

boot().catch((err) => {
  showToast("初始化失败: " + err.message, 4500);
});
