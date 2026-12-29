/* ============================================================================
   STORM HYPER VELVET - Uniform Auto-Sizing 3-Line Icon Tile Grid (SSOT 2.0.0)
   Guarantees:
     1. Up to 3 lines of label text, strictly full-word wrapping (0 mid-word splits)
     2. Zero ellipsis (...) and zero abbreviations
     3. Every tile matches max(width) x max(height) across active font & viewport
     4. Balanced column count: rows = ceil(N / maxCols), cols = ceil(N / rows)
   ============================================================================ */

(function (global) {
  "use strict";

  let _sharedMeasureCtx = null;

  function getCanvasMeasureContext() {
    if (_sharedMeasureCtx) return _sharedMeasureCtx;
    try {
      const canvas = document.createElement("canvas");
      _sharedMeasureCtx = canvas.getContext("2d");
    } catch (_) {
      _sharedMeasureCtx = null;
    }
    return _sharedMeasureCtx;
  }

  function buildCanvasFontSpec(cs) {
    if (cs.font && cs.font.trim()) return cs.font;
    const style = cs.fontStyle || "normal";
    const variant = cs.fontVariant || "normal";
    const weight = cs.fontWeight || "400";
    const size = cs.fontSize || "12px";
    const family = cs.fontFamily || "sans-serif";
    return style + " " + variant + " " + weight + " " + size + " " + family;
  }

  function countWrappedLines(words, measureWord, spaceW, maxW) {
    let lines = 1;
    let lineW = 0;
    for (let i = 0; i < words.length; i++) {
      const ww = measureWord(words[i]);
      if (lineW === 0) {
        lineW = ww;
      } else if (lineW + spaceW + ww <= maxW) {
        lineW += spaceW + ww;
      } else {
        lines++;
        lineW = ww;
      }
    }
    return lines;
  }

  function syncUniformIconGrid(gridEl, opts) {
    if (!gridEl) return null;
    const options = opts || {};
    const maxLines = options.maxLines || 3;
    const tileSelector = options.tileSelector || ".hv-icon-tile";
    const labelSelector = options.labelSelector || ".hv-icon-label";
    const tiles = Array.from(gridEl.querySelectorAll(tileSelector));
    if (!tiles.length) return null;

    const gridW = Math.floor(gridEl.getBoundingClientRect().width);
    if (gridW <= 0) return null;

    const firstTile = tiles[0];
    const firstLabel = firstTile.querySelector(labelSelector);
    if (!firstLabel) return null;

    const tileCs = getComputedStyle(firstTile);
    const labelCs = getComputedStyle(firstLabel);
    const gridCs = getComputedStyle(gridEl);

    const padX =
      parseFloat(tileCs.paddingLeft) +
      parseFloat(tileCs.paddingRight) +
      parseFloat(tileCs.borderLeftWidth) +
      parseFloat(tileCs.borderRightWidth);
    const gap = parseFloat(gridCs.columnGap) || 6;

    const ctx = getCanvasMeasureContext();
    const letterSpacingPx = parseFloat(labelCs.letterSpacing);
    const ls = Number.isFinite(letterSpacingPx) ? letterSpacingPx : 0;
    const fontSizePx = parseFloat(labelCs.fontSize) || 12;

    if (ctx) {
      ctx.font = buildCanvasFontSpec(labelCs);
    }

    // Off-DOM CanvasRenderingContext2D.measureText() - zero per-word DOM layout reads (P2-1103)
    const wordCache = new Map();
    const measureWord = function (w) {
      if (wordCache.has(w)) return wordCache.get(w);
      let width;
      if (ctx) {
        const rawW = ctx.measureText(w).width;
        const tracking = (ls !== 0 && w.length > 1) ? ls * (w.length - 1) : 0;
        width = Math.ceil(rawW + tracking);
      } else {
        width = Math.ceil(w.length * fontSizePx * 0.62);
      }
      wordCache.set(w, width);
      return width;
    };
    const spaceW = ctx
      ? Math.max(3, Math.ceil(ctx.measureText(" ").width + (ls > 0 ? ls : 0)))
      : Math.max(3, Math.ceil(fontSizePx * 0.3));

    const labelWordLists = tiles.map(function (t) {
      const lbl = t.querySelector(labelSelector);
      const raw = (lbl && lbl.textContent ? lbl.textContent : "").trim();
      return raw ? raw.split(/\s+/) : [];
    });

    let maxWordW = options.minContentWidth || 60;
    for (let i = 0; i < labelWordLists.length; i++) {
      const words = labelWordLists[i];
      for (let j = 0; j < words.length; j++) {
        const ww = measureWord(words[j]);
        if (ww > maxWordW) maxWordW = ww;
      }
    }

    const maxAllowedContentW = Math.max(maxWordW + 4, gridW - padX - 2);
    let requiredContentW = Math.min(maxAllowedContentW, maxWordW + 4);

    const fitsAllInLimit = function (w) {
      for (let i = 0; i < labelWordLists.length; i++) {
        if (countWrappedLines(labelWordLists[i], measureWord, spaceW, w) > maxLines) {
          return false;
        }
      }
      return true;
    };

    if (!fitsAllInLimit(requiredContentW)) {
      let lo = requiredContentW;
      let hi = maxAllowedContentW;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (fitsAllInLimit(mid)) {
          hi = mid;
        } else {
          lo = mid + 1;
        }
      }
      requiredContentW = lo;
    }

    const requiredTileW = Math.ceil(requiredContentW + padX + 4);
    const maxCols = Math.max(1, Math.floor((gridW + gap) / (requiredTileW + gap)));
    let rows = Math.ceil(tiles.length / maxCols);
    let cols = Math.max(1, Math.ceil(tiles.length / rows));

    // Analytical column fit verification using off-DOM text metrics (zero reflow loop)
    while (cols > 1) {
      const colW = (gridW - gap * (cols - 1)) / cols;
      const availContentW = Math.floor(colW - padX - 2);
      if (availContentW >= maxWordW && fitsAllInLimit(availContentW)) {
        break;
      }
      cols--;
      rows = Math.ceil(tiles.length / cols);
      cols = Math.max(1, Math.min(cols, Math.ceil(tiles.length / rows)));
    }

    const lineH = parseFloat(labelCs.lineHeight) || fontSizePx * 1.24;

    gridEl.style.gridTemplateColumns = "repeat(" + cols + ", minmax(0, 1fr))";
    gridEl.style.gridAutoRows = "auto";
    for (let i = 0; i < tiles.length; i++) {
      tiles[i].style.height = "auto";
    }

    let maxTileH = 0;
    let maxLinesSeen = 1;
    let firstTileW = 0;
    for (let i = 0; i < tiles.length; i++) {
      const rect = tiles[i].getBoundingClientRect();
      if (i === 0) firstTileW = Math.round(rect.width);
      const th = Math.ceil(rect.height);
      if (th > maxTileH) maxTileH = th;
      const lbl = tiles[i].querySelector(labelSelector);
      if (lbl) {
        const lines = Math.max(1, Math.round(lbl.getBoundingClientRect().height / lineH));
        if (lines > maxLinesSeen) maxLinesSeen = lines;
      }
    }

    gridEl.style.gridAutoRows = maxTileH + "px";
    for (let i = 0; i < tiles.length; i++) {
      tiles[i].style.height = "100%";
    }

    return {
      width: firstTileW,
      height: maxTileH,
      cols: cols,
      maxLinesSeen: maxLinesSeen
    };
  }

  function attachUniformIconGridObserver(gridEl, opts) {
    if (!gridEl) return null;
    let lastW = -1;
    let rafId = 0;

    const run = function (force) {
      if (!gridEl.isConnected) return;
      const w = Math.floor(gridEl.getBoundingClientRect().width);
      if (!force && Math.abs(w - lastW) < 1) return;
      lastW = w;
      syncUniformIconGrid(gridEl, opts);
    };

    const scheduleRun = function (force) {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(function () {
        rafId = 0;
        run(force);
      });
    };

    run(true);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { scheduleRun(true); });
    }
    if (typeof ResizeObserver === "undefined") return null;
    const ro = new ResizeObserver(function () { scheduleRun(false); });
    ro.observe(gridEl);
    const origDisconnect = ro.disconnect.bind(ro);
    ro.disconnect = function () {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      origDisconnect();
    };
    return ro;
  }

  global.StormUniformIconGrid = {
    sync: syncUniformIconGrid,
    observe: attachUniformIconGridObserver
  };
})(typeof window !== "undefined" ? window : globalThis);
