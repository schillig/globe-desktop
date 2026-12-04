/**
 * @file labels_consistency_engine.js
 * @module LabelsConsistencyEngine
 * @description
 * Cross-Engine Labels State Enforcer (`window.__GLOBAL_LABELS_ENABLED` & `data-global-labels`).
 *
 * Responsibilities:
 * 1. Keeps `window.__GLOBAL_LABELS_ENABLED` and `document.body.dataset.globalLabels` strictly
 *    synchronized with all `[data-global-labels-btn="1"]` buttons across view switches.
 * 2. Suppresses `#hover-tooltip` and residual 2D pill borders whenever Labels Off is active.
 */

export function initLabelsConsistencyEngine({ labelsCanvas, labelsCtx }) {
  if (window.__LABELS_CONSISTENCY_INIT) return;
  window.__LABELS_CONSISTENCY_INIT = true;

  // Hide floating #hover-tooltip whenever Labels Off is active
  if (!document.getElementById('strict-labels-off-style')) {
    const st = document.createElement('style');
    st.id = 'strict-labels-off-style';
    st.textContent = `
      body[data-global-labels="off"] #hover-tooltip {
        display: none !important;
      }
    `;
    document.head.appendChild(st);
  }

  function readLabelsEnabledFromDOM() {
    const btns = document.querySelectorAll('[data-global-labels-btn="1"]');
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      if (b.classList.contains('btn-labels-off') || /labels\s*off/i.test(b.textContent || '')) {
        return false;
      }
      if (b.classList.contains('btn-labels-on') || /labels\s*on/i.test(b.textContent || '')) {
        return true;
      }
    }
    return window.__GLOBAL_LABELS_ENABLED !== false;
  }

  function syncGlobalLabelFlag() {
    const enabled = readLabelsEnabledFromDOM();
    window.__GLOBAL_LABELS_ENABLED = enabled;
    window.__LABELS_ENABLED = enabled;
    if (document.body) {
      document.body.dataset.globalLabels = enabled ? 'on' : 'off';
    }
    if (!enabled) {
      const tt = document.getElementById('hover-tooltip');
      if (tt) tt.style.display = 'none';
    }
  }

  // Strict check: when Labels Off is active, return false even on mouseover
  window.__shouldDraw2DLabel = () => window.__GLOBAL_LABELS_ENABLED !== false;

  window.addEventListener('click', (e) => {
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('[data-global-labels-btn="1"]')) {
      setTimeout(syncGlobalLabelFlag, 0);
    }
  }, true);

  window.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/i.test(e.target.tagName)) return;
    if (e.key === 'l' || e.key === 'L') {
      setTimeout(syncGlobalLabelFlag, 0);
    }
  }, true);

  setInterval(syncGlobalLabelFlag, 350);
  syncGlobalLabelFlag();

  if (labelsCtx && labelsCanvas) {
    const origFillText = labelsCtx.fillText.bind(labelsCtx);
    const origStrokeText = labelsCtx.strokeText.bind(labelsCtx);
    const origFillRect = labelsCtx.fillRect.bind(labelsCtx);
    const origStrokeRect = labelsCtx.strokeRect.bind(labelsCtx);
    const origBeginPath = labelsCtx.beginPath.bind(labelsCtx);
    const origMoveTo = labelsCtx.moveTo.bind(labelsCtx);
    const origLineTo = labelsCtx.lineTo.bind(labelsCtx);
    const origQuadTo = labelsCtx.quadraticCurveTo.bind(labelsCtx);
    const origArcTo = labelsCtx.arcTo.bind(labelsCtx);
    const origRect = labelsCtx.rect.bind(labelsCtx);
    const origRoundRect = typeof labelsCtx.roundRect === 'function' ? labelsCtx.roundRect.bind(labelsCtx) : null;
    const origFill = labelsCtx.fill.bind(labelsCtx);
    const origStroke = labelsCtx.stroke.bind(labelsCtx);

    const isSpaceContext = () => {
      const ctx = document.body?.dataset?.uiContext || '';
      return ctx !== '' && ctx !== 'EARTH';
    };

    const pState = {
      minX: Infinity, minY: Infinity,
      maxX: -Infinity, maxY: -Infinity,
      isArcOnly: true,
      hasPoints: false,
    };

    function resetPathState() {
      pState.minX = Infinity;
      pState.minY = Infinity;
      pState.maxX = -Infinity;
      pState.maxY = -Infinity;
      pState.isArcOnly = true;
      pState.hasPoints = false;
    }

    function addPoint(x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      if (x < pState.minX) pState.minX = x;
      if (y < pState.minY) pState.minY = y;
      if (x > pState.maxX) pState.maxX = x;
      if (y > pState.maxY) pState.maxY = y;
      pState.hasPoints = true;
    }

    function isSuppressedPillPath() {
      if (window.__GLOBAL_LABELS_ENABLED !== false || !isSpaceContext()) return false;
      if (!pState.hasPoints || pState.isArcOnly) return false;
      const w = pState.maxX - pState.minX;
      const h = pState.maxY - pState.minY;
      // Suppress ALL label pill boxes below the top bar (no mouseover exception)
      return pState.minY > 46 && h >= 10 && h <= 34 && w >= 24 && w <= 420;
    }

    labelsCtx.beginPath = function trackedBeginPath() {
      resetPathState();
      return origBeginPath();
    };
    labelsCtx.moveTo = function trackedMoveTo(x, y) {
      pState.isArcOnly = false;
      addPoint(x, y);
      return origMoveTo(x, y);
    };
    labelsCtx.lineTo = function trackedLineTo(x, y) {
      pState.isArcOnly = false;
      addPoint(x, y);
      return origLineTo(x, y);
    };
    labelsCtx.quadraticCurveTo = function trackedQuadTo(cpx, cpy, x, y) {
      pState.isArcOnly = false;
      addPoint(x, y);
      return origQuadTo(cpx, cpy, x, y);
    };
    labelsCtx.arcTo = function trackedArcTo(x1, y1, x2, y2, r) {
      pState.isArcOnly = false;
      addPoint(x1, y1);
      addPoint(x2, y2);
      return origArcTo(x1, y1, x2, y2, r);
    };
    labelsCtx.rect = function trackedRect(x, y, w, h) {
      pState.isArcOnly = false;
      addPoint(x, y);
      addPoint(x + w, y + h);
      return origRect(x, y, w, h);
    };
    if (origRoundRect) {
      labelsCtx.roundRect = function trackedRoundRect(x, y, w, h, radii) {
        pState.isArcOnly = false;
        addPoint(x, y);
        addPoint(x + w, y + h);
        return origRoundRect(x, y, w, h, radii);
      };
    }

    labelsCtx.fill = function guardedFill(...args) {
      if (isSuppressedPillPath()) return;
      return origFill(...args);
    };
    labelsCtx.stroke = function guardedStroke(...args) {
      if (isSuppressedPillPath()) return;
      return origStroke(...args);
    };

    labelsCtx.fillText = function guardedFillText(text, x, y, maxWidth) {
      if (window.__GLOBAL_LABELS_ENABLED === false && isSpaceContext() && y > 46) return;
      return maxWidth !== undefined ? origFillText(text, x, y, maxWidth) : origFillText(text, x, y);
    };
    labelsCtx.strokeText = function guardedStrokeText(text, x, y, maxWidth) {
      if (window.__GLOBAL_LABELS_ENABLED === false && isSpaceContext() && y > 46) return;
      return maxWidth !== undefined ? origStrokeText(text, x, y, maxWidth) : origStrokeText(text, x, y);
    };
    labelsCtx.fillRect = function guardedFillRect(x, y, w, h) {
      if (window.__GLOBAL_LABELS_ENABLED === false && isSpaceContext()) {
        if (y > 46 && h >= 10 && h <= 34 && w >= 24 && w <= 420) return;
      }
      return origFillRect(x, y, w, h);
    };
    labelsCtx.strokeRect = function guardedStrokeRect(x, y, w, h) {
      if (window.__GLOBAL_LABELS_ENABLED === false && isSpaceContext()) {
        if (y > 46 && h >= 10 && h <= 34 && w >= 24 && w <= 420) return;
      }
      return origStrokeRect(x, y, w, h);
    };
  }
}
