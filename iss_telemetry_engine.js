// ============================================================================
// Globes — Live NASA ISS Lightstreamer Telemetry Engine (REV 12.62)
// Connects directly to wss://push.lightstreamer.com/lightstreamer (ISSLIVE)
// via TLCP-2.1.0 WebSocket for real-time Cabin Pressure, O2/CO2, Cabin Temp,
// Solar Array Voltages (P4/P6/S4/S6), and GNC Attitude (Roll/Pitch/Yaw).
// ============================================================================

const LS_WS_URL = 'wss://push.lightstreamer.com/lightstreamer';
const CACHE_KEY = 'globes_iss_lightstreamer_telemetry_v1';

// 1-indexed order matches Lightstreamer U,1,<idx> updates
const ISS_ITEMS = [
  'USLAB000058', // 1: Cabin Pressure (mmHg)
  'USLAB000059', // 2: Cabin Temperature (°C)
  'USLAB000053', // 3: ppO2 (mmHg)
  'USLAB000054', // 4: ppCO2 (mmHg)
  'P4000001',    // 5: Port 4 Solar Array Voltage (V)
  'P6000001',    // 6: Port 6 Solar Array Voltage (V)
  'S4000001',    // 7: Starboard 4 Solar Array Voltage (V)
  'S6000001',    // 8: Starboard 6 Solar Array Voltage (V)
  'USLAB000018', // 9: GNC Attitude Quaternion Q0
  'USLAB000019', // 10: GNC Attitude Quaternion Q1
  'USLAB000020', // 11: GNC Attitude Quaternion Q2
  'USLAB000021', // 12: GNC Attitude Quaternion Q3
];

function quatToEulerDeg(q0, q1, q2, q3) {
  const n = Math.hypot(q0, q1, q2, q3);
  if (!Number.isFinite(n) || n < 1e-6) return null;
  const w = q0 / n, x = q1 / n, y = q2 / n, z = q3 / n;
  const sinr = 2 * (w * x + y * z);
  const cosr = 1 - 2 * (x * x + y * y);
  const roll = Math.atan2(sinr, cosr) * (180 / Math.PI);

  const sinp = 2 * (w * y - z * x);
  const pitch = (Math.abs(sinp) >= 1 ? Math.sign(sinp) * 90 : Math.asin(sinp) * (180 / Math.PI));

  const siny = 2 * (w * z + x * y);
  const cosy = 1 - 2 * (y * y + z * z);
  const yaw = Math.atan2(siny, cosy) * (180 / Math.PI);
  return { roll, pitch, yaw };
}

export function initIssTelemetryEngine() {
  if (window.__ISS_TELEMETRY_ENGINE_INIT) return;
  window.__ISS_TELEMETRY_ENGINE_INIT = true;

  // Inject compact ISS Telemetry HUD styles
  if (!document.getElementById('iss-telemetry-hud-style')) {
    const st = document.createElement('style');
    st.id = 'iss-telemetry-hud-style';
    st.textContent = `
      #iss-telemetry-hud {
        position: fixed;
        right: 12px;
        bottom: 44px;
        z-index: 63;
        width: 312px;
        display: none;
        flex-direction: column;
        gap: 6px;
        padding: 9px 11px;
        border-radius: 10px;
        background: rgba(8, 14, 28, 0.92);
        backdrop-filter: blur(10px);
        border: 1px solid rgba(56, 189, 248, 0.60);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.78);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        color: #f8fafc;
        pointer-events: auto;
      }
      .iss-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        border-bottom: 1px solid rgba(56, 189, 248, 0.28);
        padding-bottom: 5px;
      }
      .iss-title {
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.04em;
        color: #7dd3fc;
      }
      .iss-status {
        font-size: 9px;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 4px;
        background: rgba(30, 41, 59, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.35);
        color: #fde047;
      }
      .iss-status.live { color: #4ade80; border-color: rgba(74, 222, 128, 0.55); }
      .iss-close {
        padding: 1px 6px;
        border-radius: 5px;
        border: 1px solid rgba(248, 113, 113, 0.55);
        background: rgba(30, 41, 59, 0.85);
        color: #fecaca;
        font-size: 10px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
      }
      .iss-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 5px 7px;
      }
      .iss-cell {
        background: rgba(15, 23, 42, 0.78);
        border: 1px solid rgba(148, 163, 184, 0.16);
        border-radius: 6px;
        padding: 4px 6px;
      }
      .iss-lbl {
        font-size: 8.5px;
        color: #94a3b8;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .iss-val {
        font-size: 10.5px;
        font-weight: 700;
        color: #f8fafc;
        margin-top: 1px;
      }
      .iss-foot {
        display: flex;
        justify-content: space-between;
        font-size: 9px;
        color: #94a3b8;
      }
    `;
    document.head.appendChild(st);
  }

  const card = document.createElement('div');
  card.id = 'iss-telemetry-hud';
  card.innerHTML = `
    <div class="iss-head">
      <span class="iss-title">🛰️ NASA ISS LIVE TELEMETRY</span>
      <span id="iss-tel-status" class="iss-status">CONNECTING</span>
      <button id="iss-tel-close" class="iss-close" title="Hide ISS Telemetry HUD">&times;</button>
    </div>
    <div class="iss-grid">
      <div class="iss-cell">
        <div class="iss-lbl">Cabin Pressure</div>
        <div id="iss-tel-press" class="iss-val" style="color:#38bdf8;">--</div>
      </div>
      <div class="iss-cell">
        <div class="iss-lbl">Cabin Temp</div>
        <div id="iss-tel-temp" class="iss-val" style="color:#fb923c;">--</div>
      </div>
      <div class="iss-cell">
        <div class="iss-lbl">O2 Partial Press</div>
        <div id="iss-tel-o2" class="iss-val" style="color:#4ade80;">--</div>
      </div>
      <div class="iss-cell">
        <div class="iss-lbl">CO2 Partial Press</div>
        <div id="iss-tel-co2" class="iss-val" style="color:#facc15;">--</div>
      </div>
      <div class="iss-cell" style="grid-column: span 2;">
        <div class="iss-lbl">Solar Arrays (P4 / P6 / S4 / S6)</div>
        <div id="iss-tel-solar" class="iss-val" style="color:#fde047;">--</div>
      </div>
      <div class="iss-cell" style="grid-column: span 2;">
        <div class="iss-lbl">GNC Attitude (Roll / Pitch / Yaw)</div>
        <div id="iss-tel-att" class="iss-val" style="color:#c084fc;">--</div>
      </div>
    </div>
    <div class="iss-foot">
      <span>Feed: NASA ISSLIVE</span>
      <span id="iss-tel-updated">Waiting for AOS…</span>
    </div>
  `;
  document.body.appendChild(card);

  const values = {};
  let ws = null;
  let reconnectTimer = null;
  let backoffMs = 2000;
  let userPinnedOpen = false;
  let userDismissed = false;

  // Hydrate from local cache
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (cached && typeof cached === 'object') Object.assign(values, cached);
  } catch (_e) {}

  function setStatus(text, isLive = false) {
    const el = document.getElementById('iss-tel-status');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('live', isLive);
  }

  function renderTelemetry() {
    window.__ISS_LIVE_TELEMETRY = { ...values };
    const pMmHg = Number(values.USLAB000058);
    const tC = Number(values.USLAB000059);
    const o2 = Number(values.USLAB000053);
    const co2 = Number(values.USLAB000054);

    const pressEl = document.getElementById('iss-tel-press');
    const tempEl = document.getElementById('iss-tel-temp');
    const o2El = document.getElementById('iss-tel-o2');
    const co2El = document.getElementById('iss-tel-co2');
    const solarEl = document.getElementById('iss-tel-solar');
    const attEl = document.getElementById('iss-tel-att');

    if (pressEl && Number.isFinite(pMmHg)) {
      pressEl.innerHTML = `${pMmHg.toFixed(1)} mmHg <span style="color:#94a3b8;font-weight:500;">(${(pMmHg * 0.133322).toFixed(1)} kPa)</span>`;
    }
    if (tempEl && Number.isFinite(tC)) {
      const tF = (tC * 9) / 5 + 32;
      tempEl.innerHTML = `${tF.toFixed(1)}°F <span style="color:#94a3b8;font-weight:500;">(${tC.toFixed(1)}°C)</span>`;
    }
    if (o2El && Number.isFinite(o2)) o2El.textContent = `${o2.toFixed(1)} mmHg`;
    if (co2El && Number.isFinite(co2)) co2El.textContent = `${co2.toFixed(2)} mmHg`;

    const fmtV = (k) => (Number.isFinite(Number(values[k])) ? `${Number(values[k]).toFixed(1)}V` : '--');
    if (solarEl) {
      solarEl.textContent = `${fmtV('P4000001')} | ${fmtV('P6000001')} | ${fmtV('S4000001')} | ${fmtV('S6000001')}`;
    }

    const q0 = Number(values.USLAB000018), q1 = Number(values.USLAB000019);
    const q2 = Number(values.USLAB000020), q3 = Number(values.USLAB000021);
    if (attEl && Number.isFinite(q0) && Number.isFinite(q1) && Number.isFinite(q2) && Number.isFinite(q3)) {
      const eul = quatToEulerDeg(q0, q1, q2, q3);
      if (eul) {
        attEl.textContent = `R ${eul.roll.toFixed(1)}°  P ${eul.pitch.toFixed(1)}°  Y ${eul.yaw.toFixed(1)}°`;
      }
    }
  }
  renderTelemetry();

  function connectLightstreamer() {
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
    setStatus('CONNECTING', false);
    try {
      ws = new WebSocket(LS_WS_URL, 'TLCP-2.5.0.lightstreamer.com');
    } catch (_e) {
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      backoffMs = 2000;
      ws.send('create_session\r\nLS_adapter_set=ISSLIVE&LS_cid=mgQkwtwdysogQz2BJ4Ji%20kOj2Bg\r\n');
    };

    ws.onmessage = (ev) => {
      const lines = String(ev.data || '').split(/\r?\n/);
      let dirty = false;
      for (const line of lines) {
        if (!line) continue;
        if (line.startsWith('CONOK,')) {
          setStatus('LIVE', true);
          const group = ISS_ITEMS.join('+');
          ws.send(
            `control\r\nLS_reqId=1&LS_op=add&LS_subId=1&LS_mode=MERGE&LS_group=${group}&LS_schema=Value+TimeStamp&LS_snapshot=true\r\n`
          );
        } else if (line.startsWith('U,1,')) {
          const parts = line.split(',');
          const itemIdx = parseInt(parts[2], 10);
          const payload = parts.slice(3).join(',');
          const rawVal = payload.split('|')[0];
          const itemKey = ISS_ITEMS[itemIdx - 1];
          if (itemKey && rawVal !== '' && rawVal !== '$' && rawVal !== '#') {
            values[itemKey] = rawVal;
            dirty = true;
          }
        } else if (line.startsWith('REQERR,')) {
          console.warn('[ISS TELEMETRY] Server REQERR:', line);
        } else if (line.startsWith('END,') || line.startsWith('CONERR,')) {
          console.warn('[ISS TELEMETRY] Server closed session:', line);
          setStatus('RECONNECTING', false);
          try { ws.close(); } catch (_e) {}
        }
      }
      if (dirty) {
        renderTelemetry();
        const upd = document.getElementById('iss-tel-updated');
        if (upd) upd.textContent = `AOS ${new Date().toISOString().slice(11, 19)} UTC`;
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(values)); } catch (_e) {}
      }
    };

    ws.onerror = () => setStatus('OFFLINE', false);
    ws.onclose = () => {
      setStatus('RECONNECTING', false);
      scheduleReconnect();
    };
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      backoffMs = Math.min(30000, backoffMs * 1.5);
      if (card.style.display !== 'none') connectLightstreamer();
    }, backoffMs);
  }

  document.getElementById('iss-tel-close')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    userPinnedOpen = false;
    userDismissed = true;
    card.style.display = 'none';
    const b = document.getElementById('btn-iss-telemetry-toggle');
    if (b) b.classList.remove('active');
  });

  // Add a compact '🛰️ ISS Live' toggle button to the Earth HUD location bar
  function ensureToggleButton() {
    const bar = document.querySelector('.location-bar-wrap');
    if (!bar || document.getElementById('btn-iss-telemetry-toggle')) return;
    const b = document.createElement('button');
    b.id = 'btn-iss-telemetry-toggle';
    b.className = 'btn-toggle';
    b.style.cssText = 'padding:5px 7px; border-color:#38bdf8; color:#bae6fd; white-space:nowrap; font-size:9.8px;';
    b.textContent = '🛰️ ISS Live';
    b.title = 'Toggle Live NASA ISS Lightstreamer Telemetry HUD (Cabin Pressure, O2, Solar Power, Attitude)';
    b.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      userPinnedOpen = !userPinnedOpen;
      userDismissed = !userPinnedOpen;
      b.classList.toggle('active', userPinnedOpen);
      card.style.display = userPinnedOpen ? 'flex' : 'none';
      if (userPinnedOpen) connectLightstreamer();
    });
    bar.appendChild(b);
  }
  ensureToggleButton();
  setInterval(ensureToggleButton, 2000);

  // Auto-open when ISS is selected in #selected-card or focused in Space Nav
  setInterval(() => {
    const cardName = String(document.getElementById('card-name')?.textContent || '');
    const selVisible = document.getElementById('selected-card')?.style?.display !== 'none';
    const isIssSelected = selVisible && /\bISS\b|ZARYA|SPACE STATION/i.test(cardName);
    const shouldShow = userPinnedOpen || (isIssSelected && !userDismissed);

    if (shouldShow && card.style.display !== 'flex') {
      card.style.display = 'flex';
      connectLightstreamer();
    } else if (!shouldShow && card.style.display !== 'none') {
      card.style.display = 'none';
    }
    if (!isIssSelected && userDismissed && !userPinnedOpen) {
      userDismissed = false;
    }
  }, 600);
}
