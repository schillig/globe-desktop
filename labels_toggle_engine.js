// === [GLOBAL_LABELS_TOGGLE_ENGINE — REV 10.9] ===
// Adds a synchronized "Labels On" / "Labels Off" toggle across every view
// (250 AU Overview, Earth, Moon, Sun, Planets, Dwarf Planets, Moons & Probes).
// When OFF, static canvas/DOM labels are suppressed while marker dots remain
// visible, and mousing over any target immediately reveals its label.

export function initGlobalLabelsToggle() {
  if (window.__GLOBES_LABELS_ENGINE_INIT) return;
  window.__GLOBES_LABELS_ENGINE_INIT = true;

  const st = {
    rev: "10.9",
    enabled: true,
    mouseX: -9999,
    mouseY: -9999,
    hookedCanvases: new WeakSet()
  };
  window.__GLOBES_LABELS_STATE = st;
  window.__GLOBES_LABELS_ENABLED = true;

  // Track live cursor viewport position for hover-reveal when Labels Off
  window.addEventListener("pointermove", (e) => {
    st.mouseX = e.clientX;
    st.mouseY = e.clientY;
  }, { passive: true, capture: true });

  document.addEventListener("pointerleave", () => {
    st.mouseX = -9999;
    st.mouseY = -9999;
  }, { passive: true });

  window.addEventListener("blur", () => {
    st.mouseX = -9999;
    st.mouseY = -9999;
  });

  // Helper exposed for any module that wants to query label visibility directly
  window.__shouldShowLabelAt = function shouldShowLabelAt(sx, sy, box = null, forceHover = false) {
    if (window.__GLOBES_LABELS_ENABLED !== false) return true;
    if (forceHover) return true;
    const mx = st.mouseX;
    const my = st.mouseY;
    if (mx < -1000) return false;
    if (box && typeof box.x === "number") {
      if (mx >= box.x - 42 && mx <= box.x + box.w + 18 && my >= box.y - 22 && my <= box.y + box.h + 22) {
        return true;
      }
    }
    if (typeof sx === "number" && typeof sy === "number") {
      return Math.hypot(mx - sx, my - sy) <= 44;
    }
    return false;
  };

  // --- Synchronized Button State Across All Views ---
  function syncAllLabelButtons() {
    const on = Boolean(st.enabled);
    document.body.dataset.labelsMode = on ? "ON" : "OFF";
    const btns = document.querySelectorAll('[data-global-labels-btn="1"]');
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      b.textContent = on ? "🏷️ Labels On" : "🏷️ Labels Off";
      b.classList.toggle("btn-labels-on", on);
      b.classList.toggle("btn-labels-off", !on);
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  function setLabelsEnabled(nextVal, source = "button") {
    st.enabled = Boolean(nextVal);
    window.__GLOBES_LABELS_ENABLED = st.enabled;
    syncAllLabelButtons();
    console.log(
      `[LABELS REV 10.9] Labels -> ${st.enabled ? "ON" : "OFF (mouseover reveal active)"} ` +
      `(source=${source}, context=${document.body.dataset.uiContext || "UNKNOWN"})`
    );
  }

  window.__setGlobalLabelsEnabled = setLabelsEnabled;
  window.__toggleGlobalLabels = () => setLabelsEnabled(!st.enabled, "toggle");

  // Inject synchronized buttons into dynamically created bars (#lunar-context-bar & #clean-space-pill)
  function ensureDynamicViewButtons() {
    const lunarBar = document.getElementById("lunar-context-bar");
    if (lunarBar && !document.getElementById("btn-lunar-labels-toggle")) {
      const btn = document.createElement("button");
      btn.id = "btn-lunar-labels-toggle";
      btn.setAttribute("data-global-labels-btn", "1");
      btn.className = "btn-toggle btn-labels-on active";
      btn.title = "Toggle Labels On / Off across all views (Mouseover still reveals labels when Off • Shortcut: L)";
      lunarBar.appendChild(btn);
      syncAllLabelButtons();
    }

    const cleanPill = document.getElementById("clean-space-pill");
    if (cleanPill && !document.getElementById("btn-clean-labels-toggle")) {
      const btn = document.createElement("button");
      btn.id = "btn-clean-labels-toggle";
      btn.setAttribute("data-global-labels-btn", "1");
      btn.className = "clean-pill-btn btn-labels-on";
      btn.title = "Toggle Labels On / Off across all views (Mouseover still reveals labels when Off • Shortcut: L)";
      cleanPill.appendChild(btn);
      syncAllLabelButtons();
    }
  }

  // Click handler for all synchronized label buttons
  window.addEventListener("click", (ev) => {
    const btn = ev.target?.closest?.('[data-global-labels-btn="1"]');
    if (!btn) return;
    ev.stopPropagation();
    setLabelsEnabled(!st.enabled, btn.id || "button");
  }, true);

  // Keyboard shortcut: L toggles Labels On / Off when not typing in an input
  window.addEventListener("keydown", (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const tag = (document.activeElement?.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (ev.key === "l" || ev.key === "L") {
      setLabelsEnabled(!st.enabled, "hotkey:L");
    }
  });

  // --- Universal 2D Overlay Canvas Label Interceptor (Zero-overhead when Labels On) ---
  if (!window.__GLOBES_CANVAS_LABEL_HOOKED) {
    window.__GLOBES_CANVAS_LABEL_HOOKED = true;

    const proto = CanvasRenderingContext2D.prototype;
    const orig = {
      clearRect:        proto.clearRect,
      beginPath:        proto.beginPath,
      closePath:        proto.closePath,
      moveTo:           proto.moveTo,
      lineTo:           proto.lineTo,
      quadraticCurveTo: proto.quadraticCurveTo,
      bezierCurveTo:    proto.bezierCurveTo,
      arcTo:            proto.arcTo,
      rect:             proto.rect,
      roundRect:        proto.roundRect,
      arc:              proto.arc,
      fill:             proto.fill,
      stroke:           proto.stroke,
      fillRect:         proto.fillRect,
      strokeRect:       proto.strokeRect,
      fillText:         proto.fillText,
      strokeText:       proto.strokeText,
      measureText:      proto.measureText
    };

    const ctxMap = new WeakMap();

    function getState(ctx) {
      let s = ctxMap.get(ctx);
      if (!s) {
        s = {
          minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity,
          segs: 0, hasArc: false, isRect: false, closed: false,
          pathDecision: null,
          lastPill: null,
          rectCache: null,
          rectCacheAt: 0
        };
        ctxMap.set(ctx, s);
      }
      return s;
    }

    function resetPath(s) {
      s.minX = Infinity; s.minY = Infinity;
      s.maxX = -Infinity; s.maxY = -Infinity;
      s.segs = 0; s.hasArc = false; s.isRect = false; s.closed = false;
      s.pathDecision = null;
    }

    function addPt(s, x, y) {
      if (x < s.minX) s.minX = x;
      if (x > s.maxX) s.maxX = x;
      if (y < s.minY) s.minY = y;
      if (y > s.maxY) s.maxY = y;
    }

    function isOverlayCtx(ctx) {
      const c = ctx.canvas;
      if (!c || !c.isConnected) return false;
      if (!st.hookedCanvases.has(c)) {
        st.hookedCanvases.add(c);
        console.log(`[LABELS REV 10.9] Hooked overlay canvas id="${c.id || "(unnamed)"}" (${c.clientWidth}x${c.clientHeight})`);
      }
      return true;
    }

    function getCanvasRectCached(ctx, s) {
      const now = performance.now();
      if (!s.rectCache || now - s.rectCacheAt > 250) {
        s.rectCache = ctx.canvas.getBoundingClientRect();
        s.rectCacheAt = now;
      }
      return s.rectCache;
    }

    function toCssBox(ctx, s, x0, y0, x1, y1) {
      const c = ctx.canvas;
      const r = getCanvasRectCached(ctx, s);
      const sx = c.width > 0 ? r.width / c.width : 1;
      const sy = c.height > 0 ? r.height / c.height : 1;
      const m = ctx.getTransform();

      const p1x = r.left + (m.a * x0 + m.c * y0 + m.e) * sx;
      const p1y = r.top  + (m.b * x0 + m.d * y0 + m.f) * sy;
      const p2x = r.left + (m.a * x1 + m.c * y0 + m.e) * sx;
      const p2y = r.top  + (m.b * x1 + m.d * y0 + m.f) * sy;
      const p3x = r.left + (m.a * x0 + m.c * y1 + m.e) * sx;
      const p3y = r.top  + (m.b * x0 + m.d * y1 + m.f) * sy;
      const p4x = r.left + (m.a * x1 + m.c * y1 + m.e) * sx;
      const p4y = r.top  + (m.b * x1 + m.d * y1 + m.f) * sy;

      return {
        x0: Math.min(p1x, p2x, p3x, p4x),
        y0: Math.min(p1y, p2y, p3y, p4y),
        x1: Math.max(p1x, p2x, p3x, p4x),
        y1: Math.max(p1y, p2y, p3y, p4y)
      };
    }

    function isTopHudBanner(b) {
      const bw = b.x1 - b.x0;
      // Preserve top-center status banners and interactive Earth conflict filter/jump bars
      if (b.y0 < 36 && bw > 240) return true;
      if (b.y0 < 88 && document.body.dataset.uiContext === "EARTH" && document.querySelector("#btn-military-conflicts.conflict-active")) {
        return true;
      }
      return false;
    }

    function isMouseNearBox(b, padLeft = 44, padRight = 18, padY = 22) {
      const mx = st.mouseX;
      const my = st.mouseY;
      if (mx < -1000) return false;
      return mx >= b.x0 - padLeft && mx <= b.x1 + padRight && my >= b.y0 - padY && my <= b.y1 + padY;
    }

    function evaluateCurrentPath(ctx, s) {
      if (s.pathDecision) return s.pathDecision;
      if (!Number.isFinite(s.minX) || !Number.isFinite(s.maxX)) {
        s.pathDecision = { isPill: false, allowed: true };
        return s.pathDecision;
      }
      const b = toCssBox(ctx, s, s.minX, s.minY, s.maxX, s.maxY);
      const bw = b.x1 - b.x0;
      const bh = b.y1 - b.y0;

      // Label pills are closed/rect horizontal badges (never circular marker dots or long orbit/cable paths)
      const isSimpleCircle = s.hasArc && s.segs === 0;
      const isPill = !isSimpleCircle && (s.isRect || s.closed) && bw >= 24 && bw <= 560 && bh >= 11 && bh <= 52 && bw > bh * 1.15;

      if (!isPill || isTopHudBanner(b)) {
        s.pathDecision = { isPill: false, allowed: true };
        return s.pathDecision;
      }

      const allowed = isMouseNearBox(b, 44, 18, 22);
      s.lastPill = { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, allowed, at: performance.now() };
      s.pathDecision = { isPill: true, allowed };
      return s.pathDecision;
    }

    function shouldDrawText(ctx, s, text, x, y, maxWidth) {
      const str = String(text ?? "");
      if (!str.trim()) return true;

      let tw = orig.measureText.call(ctx, str).width;
      if (typeof maxWidth === "number" && maxWidth > 0 && tw > maxWidth) tw = maxWidth;
      const fm = /(\d+(?:\.\d+)?)px/i.exec(ctx.font || "");
      const fh = fm ? parseFloat(fm[1]) : 11;

      let tx0 = x;
      const align = ctx.textAlign || "start";
      if (align === "center") tx0 = x - tw * 0.5;
      else if (align === "right" || align === "end") tx0 = x - tw;

      let ty0 = y - fh * 0.8;
      const base = ctx.textBaseline || "alphabetic";
      if (base === "middle") ty0 = y - fh * 0.55;
      else if (base === "top" || base === "hanging") ty0 = y;
      else if (base === "bottom") ty0 = y - fh;

      const b = toCssBox(ctx, s, tx0, ty0, tx0 + tw, ty0 + fh * 1.2);
      if (isTopHudBanner(b)) return true;

      // Atomically follow the enclosing pill's allow/suppress decision if drawn inside it
      const lp = s.lastPill;
      if (lp && performance.now() - lp.at < 40) {
        const cx = (b.x0 + b.x1) * 0.5;
        const cy = (b.y0 + b.y1) * 0.5;
        if (cx >= lp.x0 - 8 && cx <= lp.x1 + 8 && cy >= lp.y0 - 8 && cy <= lp.y1 + 8) {
          return lp.allowed;
        }
      }

      return isMouseNearBox(b, 44, 18, 22);
    }

    proto.clearRect = function (x, y, w, h) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        const s = getState(this);
        s.lastPill = null;
        s.pathDecision = null;
        s.rectCache = this.canvas.getBoundingClientRect();
        s.rectCacheAt = performance.now();
      }
      return orig.clearRect.call(this, x, y, w, h);
    };

    proto.beginPath = function () {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        resetPath(getState(this));
      }
      return orig.beginPath.call(this);
    };

    proto.closePath = function () {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        getState(this).closed = true;
      }
      return orig.closePath.call(this);
    };

    proto.moveTo = function (x, y) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        const s = getState(this);
        addPt(s, x, y);
        s.segs++;
      }
      return orig.moveTo.call(this, x, y);
    };

    proto.lineTo = function (x, y) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        const s = getState(this);
        addPt(s, x, y);
        s.segs++;
      }
      return orig.lineTo.call(this, x, y);
    };

    proto.quadraticCurveTo = function (cpx, cpy, x, y) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        const s = getState(this);
        addPt(s, cpx, cpy); addPt(s, x, y);
        s.segs++;
      }
      return orig.quadraticCurveTo.call(this, cpx, cpy, x, y);
    };

    proto.bezierCurveTo = function (cp1x, cp1y, cp2x, cp2y, x, y) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        const s = getState(this);
        addPt(s, cp1x, cp1y); addPt(s, cp2x, cp2y); addPt(s, x, y);
        s.segs++;
      }
      return orig.bezierCurveTo.call(this, cp1x, cp1y, cp2x, cp2y, x, y);
    };

    proto.arcTo = function (x1, y1, x2, y2, r) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        const s = getState(this);
        addPt(s, x1, y1); addPt(s, x2, y2);
        s.segs++;
      }
      return orig.arcTo.call(this, x1, y1, x2, y2, r);
    };

    proto.rect = function (x, y, w, h) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        const s = getState(this);
        addPt(s, x, y); addPt(s, x + w, y + h);
        s.isRect = true;
      }
      return orig.rect.call(this, x, y, w, h);
    };

    if (typeof orig.roundRect === "function") {
      proto.roundRect = function (x, y, w, h, radii) {
        if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
          const s = getState(this);
          addPt(s, x, y); addPt(s, x + w, y + h);
          s.isRect = true;
        }
        return orig.roundRect.call(this, x, y, w, h, radii);
      };
    }

    proto.arc = function (x, y, r, sa, ea, ccw) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        const s = getState(this);
        addPt(s, x - r, y - r); addPt(s, x + r, y + r);
        s.hasArc = true;
      }
      return orig.arc.call(this, x, y, r, sa, ea, ccw);
    };

    proto.fill = function (...args) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        if (!(args[0] instanceof Path2D)) {
          const d = evaluateCurrentPath(this, getState(this));
          if (d.isPill && !d.allowed) return;
        }
      }
      return orig.fill.apply(this, args);
    };

    proto.stroke = function (...args) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        if (!(args[0] instanceof Path2D)) {
          const d = evaluateCurrentPath(this, getState(this));
          if (d.isPill && !d.allowed) return;
        }
      }
      return orig.stroke.apply(this, args);
    };

    proto.fillRect = function (x, y, w, h) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        const s = getState(this);
        const b = toCssBox(this, s, x, y, x + w, y + h);
        const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
        if (bw >= 24 && bw <= 560 && bh >= 11 && bh <= 52 && bw > bh * 1.15 && !isTopHudBanner(b)) {
          const allowed = isMouseNearBox(b, 44, 18, 22);
          s.lastPill = { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, allowed, at: performance.now() };
          if (!allowed) return;
        }
      }
      return orig.fillRect.call(this, x, y, w, h);
    };

    proto.strokeRect = function (x, y, w, h) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        const s = getState(this);
        const b = toCssBox(this, s, x, y, x + w, y + h);
        const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
        if (bw >= 24 && bw <= 560 && bh >= 11 && bh <= 52 && bw > bh * 1.15 && !isTopHudBanner(b)) {
          const allowed = isMouseNearBox(b, 44, 18, 22);
          s.lastPill = { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, allowed, at: performance.now() };
          if (!allowed) return;
        }
      }
      return orig.strokeRect.call(this, x, y, w, h);
    };

    proto.fillText = function (text, x, y, maxWidth) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        if (!shouldDrawText(this, getState(this), text, x, y, maxWidth)) return;
      }
      return orig.fillText.call(this, text, x, y, maxWidth);
    };

    proto.strokeText = function (text, x, y, maxWidth) {
      if (window.__GLOBES_LABELS_ENABLED === false && isOverlayCtx(this)) {
        if (!shouldDrawText(this, getState(this), text, x, y, maxWidth)) return;
      }
      return orig.strokeText.call(this, text, x, y, maxWidth);
    };
  }

  // Watch DOM so dynamically created bars (#lunar-context-bar, #clean-space-pill) get buttons immediately
  ensureDynamicViewButtons();
  syncAllLabelButtons();
  const mo = new MutationObserver(() => ensureDynamicViewButtons());
  mo.observe(document.body, { childList: true, subtree: false });
  setTimeout(ensureDynamicViewButtons, 400);
  setTimeout(ensureDynamicViewButtons, 1200);

  console.log("[LABELS REV 10.9] Global Labels On/Off engine initialized (Shortcut: L, mouseover reveal when Off)");
}
