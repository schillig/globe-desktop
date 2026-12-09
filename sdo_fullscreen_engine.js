/**
 * @file sdo_fullscreen_engine.js
 * @module SdoFullscreenEngine
 * @description
 * Live NASA SDO HMI/AIA Solar Observatory Full-Screen Lightbox Engine.
 *
 * Responsibilities:
 * 1. Injects a full-screen toggle button (`⛶` / `🗗`), double-click handler, and `Escape` exit
 *    onto the Live NASA SDO Photosphere card for high-detail sunspot inspection.
 */

export function initSdoFullscreenEngine() {
  if (window.__SDO_FULLSCREEN_INIT) return;
  window.__SDO_FULLSCREEN_INIT = true;

  // Inject full-screen CSS rules
  if (!document.getElementById('sdo-fullscreen-style')) {
    const st = document.createElement('style');
    st.id = 'sdo-fullscreen-style';
    st.textContent = `
      .sdo-card-fullscreen {
        position: fixed !important;
        inset: 14px !important;
        top: 14px !important;
        left: 14px !important;
        right: 14px !important;
        bottom: 14px !important;
        width: calc(100vw - 28px) !important;
        height: calc(100vh - 28px) !important;
        max-width: none !important;
        max-height: none !important;
        z-index: 9800 !important;
        display: flex !important;
        flex-direction: column !important;
        background: rgba(3, 6, 14, 0.98) !important;
        box-shadow: 0 0 0 100vmax rgba(2, 4, 10, 0.82), 0 20px 60px rgba(0, 0, 0, 0.95) !important;
      }
      .sdo-card-fullscreen img,
      .sdo-card-fullscreen canvas {
        flex: 1 1 auto !important;
        width: 100% !important;
        height: calc(100% - 64px) !important;
        max-height: calc(100vh - 108px) !important;
        object-fit: contain !important;
        background: #000000 !important;
        cursor: zoom-out !important;
      }
      .sdo-card-fullscreen #sdo-modal-capture-meta {
        flex-shrink: 0 !important;
        display: flex !important;
        padding-top: 6px !important;
        border-top: 1px solid rgba(148, 163, 184, 0.2) !important;
      }
      .sdo-fs-btn {
        width: 24px;
        height: 22px;
        margin-right: 5px;
        border-radius: 6px;
        border: 1px solid #38bdf8;
        background: rgba(14, 165, 233, 0.20);
        color: #bae6fd;
        font-size: 12px;
        font-weight: 700;
        line-height: 1;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
      }
      .sdo-fs-btn:hover {
        background: rgba(56, 189, 248, 0.36);
        border-color: #7dd3fc;
        color: #ffffff;
      }
    `;
    document.head.appendChild(st);
  }

  let activeFsCard = null;

  function setCardFullscreen(card, enable) {
    if (!card) return;
    const btn = card.querySelector('.sdo-fs-btn');
    if (enable) {
      card.classList.add('sdo-card-fullscreen');
      activeFsCard = card;
      if (btn) {
        btn.textContent = '🗗';
        btn.title = 'Exit Full Screen (Esc or Double-Click)';
      }
    } else {
      card.classList.remove('sdo-card-fullscreen');
      if (activeFsCard === card) activeFsCard = null;
      if (btn) {
        btn.textContent = '⛶';
        btn.title = 'Full Screen SDO Photosphere (Double-Click Image)';
      }
    }
  }

  function findSdoCard() {
    // Check common IDs first
    const byId = document.querySelector(
      '#nasa-sdo-photo-modal, #sdo-photosphere-card, #sun-sdo-card, #live-sdo-card, #sdo-preview-card'
    );
    if (byId) return byId;

    // Fallback: locate the floating card whose header contains "LIVE NASA SDO"
    const nodes = document.querySelectorAll('div');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (el.children.length < 2 || el.children.length > 5) continue;
      const firstTxt = (el.firstElementChild?.textContent || '').toUpperCase();
      if (firstTxt.includes('LIVE NASA SDO') && (el.querySelector('img') || el.querySelector('canvas'))) {
        return el;
      }
    }
    return null;
  }

  function enhanceSdoCard() {
    const card = findSdoCard();
    if (!card || card.dataset.sdoFsWired === '1') return;

    const closeBtn = card.querySelector('button');
    if (!closeBtn || !closeBtn.parentElement) return;

    card.dataset.sdoFsWired = '1';

    // Insert Full Screen button immediately to the left of the close (×) button
    const fsBtn = document.createElement('button');
    fsBtn.type = 'button';
    fsBtn.className = 'sdo-fs-btn';
    fsBtn.textContent = '⛶';
    fsBtn.title = 'Full Screen SDO Photosphere (Double-Click Image)';
    fsBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      setCardFullscreen(card, !card.classList.contains('sdo-card-fullscreen'));
    });

    closeBtn.parentElement.insertBefore(fsBtn, closeBtn);

    // Ensure closing the card also clears full-screen state
    closeBtn.addEventListener('click', () => setCardFullscreen(card, false));

    // Double-click image/canvas to toggle full screen
    const media = card.querySelector('img, canvas');
    if (media) {
      media.style.cursor = 'zoom-in';
      media.title = 'Double-click to toggle Full Screen';
      media.addEventListener('dblclick', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        setCardFullscreen(card, !card.classList.contains('sdo-card-fullscreen'));
      });
    }
  }

  // Esc key exits SDO full screen cleanly
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeFsCard && activeFsCard.classList.contains('sdo-card-fullscreen')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      setCardFullscreen(activeFsCard, false);
    }
  }, true);

  // Observe DOM for dynamically created SDO cards
  const obs = new MutationObserver(() => enhanceSdoCard());
  obs.observe(document.body, { childList: true, subtree: true });
  enhanceSdoCard();
  setInterval(enhanceSdoCard, 1200);
}
