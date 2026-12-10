/**
 * Offline PDF.js v4 viewer for PaperWriter Studio.
 * Retina HiDPI rendering, selectable TextLayer, fractional page scroll sync,
 * visual sync pulse indicator, and fast page text-geometry extraction for block alignment.
 */
import * as pdfjsLib from "/static/vendor/pdfjs/pdf.min.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc = "/static/vendor/pdfjs/pdf.worker.min.mjs";

export class PdfViewer {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.pdfDoc = null;
    this.loadedUrl = "";
    this.scale = 1.15;
    this.fitMode = "width"; // "width" | "custom"
    this.pageCount = 0;
    this.currentPage = 1;
    this.pageNodes = new Map(); // pageNum -> { wrap, canvas, textLayer, pulseLayer, renderedScale, rendering }
    this.observer = null;
    this.scrollRaf = 0;
    this._ignoreScrollUntil = 0;
    this._loadToken = 0;

    this._bindScroll();
  }

  async load(pdfUrl, { preservePosition = false } = {}) {
    const token = ++this._loadToken;
    const prevPos = preservePosition && this.pdfDoc ? this.getPagePosition() : null;
    this.destroy();
    this.loadedUrl = pdfUrl;
    this.currentPage = 1;

    this.container.innerHTML = `<div class="pdf-empty-msg">正在加载编译后的 PDF...</div>`;

    const loadingTask = pdfjsLib.getDocument({
      url: pdfUrl,
      cMapUrl: "/static/vendor/pdfjs/cmaps/",
      cMapPacked: true,
      standardFontDataUrl: "/static/vendor/pdfjs/standard_fonts/",
    });
    const doc = await loadingTask.promise;
    if (token !== this._loadToken) {
      try {
        doc.destroy();
      } catch {}
      return null;
    }
    this.pdfDoc = doc;
    this.pageCount = doc.numPages;

    const firstPage = await doc.getPage(1);
    const baseVp = firstPage.getViewport({ scale: 1.0 });
    if (this.fitMode === "width") {
      const avail = Math.max(300, this.container.clientWidth - 36);
      this.scale = Math.max(0.55, Math.min(2.4, avail / baseVp.width));
    }

    await this._buildPlaceholders(baseVp.width, baseVp.height);
    this.callbacks.onLoaded?.({ pageCount: this.pageCount, scale: this.scale });
    this._setupObserver();

    if (prevPos && prevPos.page <= this.pageCount) {
      this.scrollToPagePosition(prevPos.pagePos, { smooth: false });
    } else {
      await this._renderPage(1);
      if (this.pageCount >= 2) this._renderPage(2);
    }
    return doc;
  }

  showEmpty(message = "尚未生成 PDF，点击右上角「编译 PDF」生成预览") {
    this._loadToken++;
    this.destroy();
    this.loadedUrl = "";
    this.container.innerHTML = `<div class="pdf-empty-msg">${message}</div>`;
  }

  destroy() {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    if (this.pdfDoc) {
      try {
        this.pdfDoc.destroy();
      } catch {}
      this.pdfDoc = null;
    }
    this.pageNodes.clear();
    this.pageCount = 0;
  }

  async _buildPlaceholders(defaultW, defaultH) {
    this.container.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (let p = 1; p <= this.pageCount; p++) {
      const wrap = document.createElement("div");
      wrap.className = "pdf-page-wrap";
      wrap.dataset.page = String(p);
      wrap.style.width = `${Math.round(defaultW * this.scale)}px`;
      wrap.style.height = `${Math.round(defaultH * this.scale)}px`;
      wrap.style.setProperty("--scale-factor", String(this.scale));

      const badge = document.createElement("div");
      badge.className = "pdf-page-badge";
      badge.textContent = `P.${p}`;

      const canvas = document.createElement("canvas");
      const textLayer = document.createElement("div");
      textLayer.className = "textLayer";
      const pulseLayer = document.createElement("div");
      pulseLayer.className = "pdf-pulse-layer";

      wrap.appendChild(canvas);
      wrap.appendChild(textLayer);
      wrap.appendChild(pulseLayer);
      wrap.appendChild(badge);

      this.pageNodes.set(p, {
        wrap,
        canvas,
        textLayer,
        pulseLayer,
        renderedScale: 0,
        rendering: false,
      });
      frag.appendChild(wrap);
    }
    this.container.appendChild(frag);
  }

  _setupObserver() {
    if (this.observer) this.observer.disconnect();
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const ent of entries) {
          if (ent.isIntersecting) {
            const p = Number(ent.target.dataset.page);
            this._renderPage(p);
          }
        }
      },
      { root: this.container, rootMargin: "700px 0px", threshold: 0.01 }
    );
    for (const node of this.pageNodes.values()) {
      this.observer.observe(node.wrap);
    }
  }

  async _renderPage(pageNum) {
    if (!this.pdfDoc) return;
    const node = this.pageNodes.get(pageNum);
    if (!node || node.rendering || Math.abs(node.renderedScale - this.scale) < 0.005) return;

    node.rendering = true;
    const targetScale = this.scale;
    const activeDoc = this.pdfDoc;
    try {
      const page = await activeDoc.getPage(pageNum);
      if (this.pdfDoc !== activeDoc) return;
      const viewport = page.getViewport({ scale: targetScale });
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

      node.wrap.style.width = `${Math.floor(viewport.width)}px`;
      node.wrap.style.height = `${Math.floor(viewport.height)}px`;
      node.wrap.style.setProperty("--scale-factor", String(viewport.scale));

      node.canvas.width = Math.floor(viewport.width * dpr);
      node.canvas.height = Math.floor(viewport.height * dpr);
      node.canvas.style.width = `${Math.floor(viewport.width)}px`;
      node.canvas.style.height = `${Math.floor(viewport.height)}px`;

      const ctx = node.canvas.getContext("2d", { alpha: false });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      await page.render({ canvasContext: ctx, viewport }).promise;
      if (this.pdfDoc !== activeDoc) return;

      node.textLayer.innerHTML = "";
      const textContent = await page.getTextContent();
      if (this.pdfDoc !== activeDoc) return;
      const tl = new pdfjsLib.TextLayer({
        textContentSource: textContent,
        container: node.textLayer,
        viewport,
      });
      await tl.render();
      node.renderedScale = targetScale;
    } catch (err) {
      if (err?.name !== "RenderingCancelledException") {
        console.warn("PDF page render error:", pageNum, err);
      }
    } finally {
      node.rendering = false;
    }
  }

  async setScale(newScale, custom = true) {
    if (!this.pdfDoc) return;
    this.fitMode = custom ? "custom" : "width";
    const clamped = Math.max(0.5, Math.min(2.8, Number(newScale)));
    if (Math.abs(clamped - this.scale) < 0.02) return;

    const anchorPos = this.getPagePosition();
    this.scale = clamped;
    const firstPage = await this.pdfDoc.getPage(1);
    const vp = firstPage.getViewport({ scale: this.scale });
    for (const node of this.pageNodes.values()) {
      node.renderedScale = 0;
      node.wrap.style.width = `${Math.floor(vp.width)}px`;
      node.wrap.style.height = `${Math.floor(vp.height)}px`;
      node.wrap.style.setProperty("--scale-factor", String(this.scale));
    }
    this.callbacks.onZoomChange?.(this.scale);
    this.scrollToPagePosition(anchorPos.pagePos, { smooth: false });
    this._renderVisiblePages();
  }

  async fitWidth() {
    if (!this.pdfDoc) return;
    const avail = this.container.clientWidth - 36;
    if (avail < 200) return;
    const firstPage = await this.pdfDoc.getPage(1);
    const baseVp = firstPage.getViewport({ scale: 1.0 });
    await this.setScale(avail / baseVp.width, false);
  }

  zoomIn() {
    return this.setScale(this.scale * 1.15, true);
  }

  zoomOut() {
    return this.setScale(this.scale / 1.15, true);
  }

  getPagePosition() {
    if (!this.pdfDoc || !this.pageCount) {
      return { page: 1, fraction: 0, pagePos: 1 };
    }
    const firstNode = this.pageNodes.get(1);
    const pdfPad = firstNode ? firstNode.wrap.offsetTop : 14;
    const anchorY = this.container.scrollTop + pdfPad;

    for (let p = 1; p <= this.pageCount; p++) {
      const node = this.pageNodes.get(p);
      if (!node) continue;
      const top = node.wrap.offsetTop;
      const nextNode = p < this.pageCount ? this.pageNodes.get(p + 1) : null;
      const nextTop = nextNode ? nextNode.wrap.offsetTop : top + node.wrap.offsetHeight;
      if (anchorY < nextTop || p === this.pageCount) {
        const span = Math.max(1, nextTop - top);
        const fraction = Math.max(0, Math.min(1, (anchorY - top) / span));
        return { page: p, fraction, pagePos: p + fraction };
      }
    }
    return { page: this.pageCount, fraction: 1, pagePos: this.pageCount + 1 };
  }

  scrollToPagePosition(pagePos, { smooth = false, headroom = 0.1 } = {}) {
    if (!this.pdfDoc || !this.pageCount) return;
    const clamped = Math.max(1, Math.min(this.pageCount + 0.999, Number(pagePos) || 1));
    const p = Math.min(this.pageCount, Math.max(1, Math.floor(clamped)));
    const rawFrac = Math.max(0, Math.min(1, clamped - p));
    const node = this.pageNodes.get(p);
    const firstNode = this.pageNodes.get(1);
    if (!node || !firstNode) return;

    const firstTop = firstNode.wrap.offsetTop;
    const top = node.wrap.offsetTop;
    const nextNode = p < this.pageCount ? this.pageNodes.get(p + 1) : null;
    const nextTop = nextNode ? nextNode.wrap.offsetTop : top + node.wrap.offsetHeight;
    const span = Math.max(1, nextTop - top);
    const maxScroll = Math.max(0, this.container.scrollHeight - this.container.clientHeight);
    const headroomPx = Math.round(this.container.clientHeight * Math.max(0, headroom));
    const targetTop = Math.max(0, Math.min(maxScroll, top + rawFrac * span - firstTop - headroomPx));

    this._ignoreScrollUntil = performance.now() + (smooth ? 520 : 220);
    if (Math.abs(this.container.scrollTop - targetTop) >= 0.75) {
      if (smooth) {
        this.container.scrollTo({ top: targetTop, behavior: "smooth" });
      } else {
        this.container.scrollTop = targetTop;
      }
    }

    const pageChanged = p !== this.currentPage;
    this.currentPage = p;
    this._renderPage(p);
    if (p + 1 <= this.pageCount) this._renderPage(p + 1);
    if (p > 1 && rawFrac < 0.25) this._renderPage(p - 1);
    if (pageChanged) {
      this.callbacks.onPageChange?.(p, true);
    }
  }

  scrollToPage(pageNum, smooth = true) {
    this.scrollToPagePosition(Math.max(1, Math.min(this.pageCount, Number(pageNum) || 1)), {
      smooth,
      headroom: 0,
    });
  }

  flashSyncGuide(pageNum, yFrac = 0.1, xFrac = null) {
    const node = this.pageNodes.get(Number(pageNum));
    if (!node) return;
    node.pulseLayer.innerHTML = "";
    const bar = document.createElement("div");
    bar.className = "pdf-sync-pulse";
    const pctY = Math.max(2, Math.min(94, Number(yFrac || 0) * 100));
    bar.style.top = `${pctY.toFixed(2)}%`;
    if (typeof xFrac === "number" && Number.isFinite(xFrac)) {
      if (xFrac < 0.44) {
        bar.style.left = "4%";
        bar.style.width = "45%";
      } else if (xFrac > 0.48) {
        bar.style.left = "51%";
        bar.style.width = "45%";
      }
    }
    node.pulseLayer.appendChild(bar);
    setTimeout(() => {
      if (bar.parentNode === node.pulseLayer) bar.remove();
    }, 1500);
  }

  /**
   * Extract normalized plain text + Y/X fractional coordinate spans for every page.
   * Fast (~60-120ms for an 18-page ACL paper) and enables accurate block-to-PDF mapping
   * even without a .synctex.gz file.
   */
  async extractPageTextIndex() {
    if (!this.pdfDoc) return [];
    const activeDoc = this.pdfDoc;
    const total = activeDoc.numPages;
    const pages = new Array(total);

    const processPage = async (p) => {
      const page = await activeDoc.getPage(p);
      if (this.pdfDoc !== activeDoc) return;
      const vp = page.getViewport({ scale: 1.0 });
      const tc = await page.getTextContent();
      let norm = "";
      const spans = [];

      for (const item of tc.items || []) {
        const raw = String(item.str || "").trim();
        if (!raw) continue;
        const cleaned = raw
          .toLowerCase()
          .replace(/[\u2010-\u2015]/g, "-")
          .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
          .trim();
        if (!cleaned) continue;
        if (norm.length > 0) norm += " ";
        const start = norm.length;
        norm += cleaned;
        const end = norm.length;

        const tx = item.transform || [1, 0, 0, 1, 0, vp.height];
        const xFrac = Math.max(0, Math.min(1, Number(tx[4] || 0) / Math.max(1, vp.width)));
        const yFromTop = vp.height - Number(tx[5] || 0);
        const yFrac = Math.max(0, Math.min(0.96, yFromTop / Math.max(1, vp.height)));
        spans.push({ start, end, yFrac, xFrac });
      }
      pages[p - 1] = { page: p, normText: norm, spans };
    };

    const batchSize = 6;
    for (let i = 1; i <= total; i += batchSize) {
      if (this.pdfDoc !== activeDoc) return [];
      const batch = [];
      for (let p = i; p < i + batchSize && p <= total; p++) {
        batch.push(processPage(p));
      }
      await Promise.all(batch);
    }
    return pages.filter(Boolean);
  }

  _renderVisiblePages() {
    const cRect = this.container.getBoundingClientRect();
    for (const [p, node] of this.pageNodes.entries()) {
      const r = node.wrap.getBoundingClientRect();
      if (r.bottom >= cRect.top - 500 && r.top <= cRect.bottom + 500) {
        this._renderPage(p);
      }
    }
  }

  _bindScroll() {
    this.container.addEventListener(
      "scroll",
      () => {
        if (this.scrollRaf) return;
        this.scrollRaf = requestAnimationFrame(() => {
          this.scrollRaf = 0;
          if (!this.pdfDoc) return;
          const pos = this.getPagePosition();
          const programmatic = performance.now() < this._ignoreScrollUntil;
          if (pos.page !== this.currentPage) {
            this.currentPage = pos.page;
            this.callbacks.onPageChange?.(pos.page, programmatic);
          }
          this.callbacks.onScrollPosition?.(pos, programmatic);
        });
      },
      { passive: true }
    );
  }
}
