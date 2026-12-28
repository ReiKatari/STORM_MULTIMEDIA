/* ==========================================================================
   STORM MULTIMEDIA - STORM REMOTE 2.0 ХОСТ (ПРИЕМ КОМАНД С ТЕЛЕФОНА)
   Генерация QR-кода (с автоопределением LAN IP) и управление ТВ/плеером
   ========================================================================== */

import { showToast } from './auth.js?v=1.9.2';

let remoteSessionId = localStorage.getItem('storm_remote_session') || ('storm_' + Math.random().toString(36).substring(2, 8));
localStorage.setItem('storm_remote_session', remoteSessionId);

let hostWs = null;
let isRemotePhoneConnected = false;
let resolvedBaseOrigin = window.location.origin;

export function getRemoteSessionId() {
  return remoteSessionId;
}

export function initRemoteHost() {
  if (typeof window === 'undefined' || window.location.protocol === 'file:') return;
  if (hostWs && (hostWs.readyState === WebSocket.OPEN || hostWs.readyState === WebSocket.CONNECTING)) {
    return;
  }

  try {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    hostWs = new WebSocket(`${proto}//${window.location.host}/ws/rooms?code=${encodeURIComponent(remoteSessionId)}&role=host`);

    hostWs.onopen = () => {
      try {
        hostWs.send(JSON.stringify({
          type: 'join_remote_session',
          session: remoteSessionId,
          role: 'host'
        }));
      } catch (_) {}
    };

    hostWs.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'remote_connected') {
          isRemotePhoneConnected = true;
          updateRemoteModalStatus(true);
          showToast('📱 Смартфон подключен как пульт управления', 'success');
        } else if (data.type === 'storm_remote_action') {
          isRemotePhoneConnected = true;
          updateRemoteModalStatus(true);
          handleIncomingRemoteAction(data);
        }
      } catch (_) {}
    };

    hostWs.onclose = () => {
      const modal = document.getElementById('storm-remote-modal');
      if (isRemotePhoneConnected || (modal && modal.classList.contains('is-open'))) {
        setTimeout(initRemoteHost, 3500);
      }
    };
  } catch (_) {}
}

const ICON_PHONE_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5" stroke="var(--ico-cyan, #22d3ee)" stroke-width="2" fill="var(--ico-violet, #c084fc)" fill-opacity="0.18"/><line x1="10" y1="18" x2="14" y2="18" stroke="var(--ico-amber, #fbbf24)" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="9" r="2.2" stroke="var(--ico-sky, #38bdf8)" stroke-width="1.8"/></svg>';
const ICON_STATUS_ONLINE_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="var(--ico-emerald, #34d399)" fill-opacity="0.25" stroke="var(--ico-emerald, #34d399)" stroke-width="2"/><circle cx="12" cy="12" r="3.5" fill="var(--ico-lime, #a3e635)"/></svg>';
const ICON_STATUS_WAIT_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12.5a9.5 9.5 0 0 1 14 0" stroke="var(--ico-cyan, #22d3ee)" stroke-width="2" stroke-linecap="round"/><path d="M8.5 16a5 5 0 0 1 7 0" stroke="var(--ico-sky, #38bdf8)" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="19" r="1.6" fill="var(--ico-amber, #fbbf24)"/></svg>';
const ICON_COPY_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" stroke="var(--ico-cyan, #22d3ee)" stroke-width="2" fill="var(--ico-sky, #38bdf8)" fill-opacity="0.16"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="var(--ico-violet, #c084fc)" stroke-width="2" stroke-linecap="round"/></svg>';
const ICON_LAUNCH_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14 3h7v7" stroke="var(--ico-amber, #fbbf24)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 14L21 3" stroke="var(--ico-cyan, #22d3ee)" stroke-width="2" stroke-linecap="round"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" stroke="var(--ico-emerald, #34d399)" stroke-width="2" stroke-linecap="round"/></svg>';

function encodeLocalQrMatrix(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  // QR Versions 1..6 (ECC Level L): [version, size, totalDataCodewords, ecPerBlock, alignmentCenters]
  const versions = [
    [1, 21, 19, 7, []],
    [2, 25, 34, 10, [6, 18]],
    [3, 29, 55, 15, [6, 22]],
    [4, 33, 80, 20, [6, 26]],
    [5, 37, 108, 26, [6, 30]],
    [6, 41, 136, 18, [6, 34]] // V6-L has 2 blocks of (68 data + 18 ec)
  ];
  const spec = versions.find(v => bytes.length + 2 <= v[2]);
  if (!spec) return null;

  const [ver, size, totalData, ecCount, alignCoords] = spec;
  const gfExp = new Uint8Array(512);
  const gfLog = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    gfExp[i] = x;
    gfLog[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) gfExp[i] = gfExp[i - 255];
  const gfMul = (a, b) => (a === 0 || b === 0) ? 0 : gfExp[gfLog[a] + gfLog[b]];

  const rsGenPoly = (deg) => {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = gfExp[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  };

  const rsRemainder = (data, deg) => {
    const gen = rsGenPoly(deg);
    const res = new Uint8Array(deg);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.copyWithin(0, 1);
      res[deg - 1] = 0;
      for (let j = 0; j < deg; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return Array.from(res);
  };

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = totalData * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const pads = [0xec, 0x11];
  for (let i = 0; bits.length < maxBits; i++) pushBits(pads[i % 2], 8);

  const dataCw = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    dataCw.push(v);
  }

  let codewords;
  if (ver === 6) {
    const b1 = dataCw.slice(0, 68);
    const b2 = dataCw.slice(68, 136);
    const ec1 = rsRemainder(b1, ecCount);
    const ec2 = rsRemainder(b2, ecCount);
    codewords = [];
    for (let i = 0; i < 68; i++) { codewords.push(b1[i], b2[i]); }
    for (let i = 0; i < ecCount; i++) { codewords.push(ec1[i], ec2[i]); }
  } else {
    codewords = dataCw.concat(rsRemainder(dataCw, ecCount));
  }

  const mod = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const reserved = Array.from({ length: size }, () => new Uint8Array(size));
  const setMod = (r, c, val, isRes = true) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      mod[r][c] = val;
      if (isRes) reserved[r][c] = 1;
    }
  };

  const placeFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr, c = c0 + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        const outside = dr === -1 || dr === 7 || dc === -1 || dc === 7;
        setMod(r, c, (!outside && (onBorder || inCore)) ? 1 : 0, true);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    setMod(6, i, i % 2 === 0 ? 1 : 0, true);
    setMod(i, 6, i % 2 === 0 ? 1 : 0, true);
  }
  setMod(size - 8, 8, 1, true);

  if (alignCoords.length >= 2) {
    for (const r0 of alignCoords) {
      for (const c0 of alignCoords) {
        if (reserved[r0][c0]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const onEdge = Math.abs(dr) === 2 || Math.abs(dc) === 2;
            const center = dr === 0 && dc === 0;
            setMod(r0 + dr, c0 + dc, (onEdge || center) ? 1 : 0, true);
          }
        }
      }
    }
  }

  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = 1;
      reserved[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = 1;
    if (i < 7) reserved[size - 1 - i][8] = 1;
  }

  const allBits = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) allBits.push((cw >>> i) & 1);
  }
  let bitIdx = 0;
  let dir = -1;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = dir === -1 ? (size - 1 - step) : step;
      for (let cOff = 0; cOff < 2; cOff++) {
        const c = col - cOff;
        if (!reserved[r][c]) {
          const bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
          const mask = ((r + c) % 2 === 0) ? 1 : 0;
          mod[r][c] = bit ^ mask;
        }
      }
    }
    dir = -dir;
  }

  // Format string for ECC Level L (01) + Mask 0 (000) -> 0b111011111000100
  const fmt = 0b111011111000100;
  for (let i = 0; i < 15; i++) {
    const bit = (fmt >>> (14 - i)) & 1;
    if (i < 6) mod[i][8] = bit;
    else if (i < 8) mod[i + 1][8] = bit;
    else mod[size - 15 + i][8] = bit;

    if (i < 8) mod[8][size - 1 - i] = bit;
    else if (i < 9) mod[8][15 - i] = bit;
    else mod[8][14 - i] = bit;
  }
  return mod;
}

function renderLocalQrCanvas(canvas, url) {
  if (!canvas) return false;
  const mod = encodeLocalQrMatrix(url);
  if (!mod) return false;
  const size = mod.length;
  const quiet = 2;
  const total = size + quiet * 2;
  const pxSize = 200;
  const cell = Math.floor(pxSize / total);
  const offset = Math.floor((pxSize - cell * total) / 2);
  canvas.width = pxSize;
  canvas.height = pxSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.fillStyle = '#0e1117';
  ctx.fillRect(0, 0, pxSize, pxSize);
  ctx.fillStyle = '#00d2ff';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (mod[r][c] === 1) {
        ctx.fillRect(offset + (c + quiet) * cell, offset + (r + quiet) * cell, cell, cell);
      }
    }
  }
  return true;
}

function updateRemoteModalStatus(connected) {
  const statusEl = document.getElementById('remote-host-status-badge');
  if (!statusEl) return;
  if (connected) {
    statusEl.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;">${ICON_STATUS_ONLINE_SVG}<span>Смартфон подключен и готов к управлению</span></span>`;
    statusEl.style.background = 'rgba(0, 255, 102, 0.14)';
    statusEl.style.color = 'var(--ico-emerald, #34d399)';
    statusEl.style.borderColor = 'rgba(52, 211, 153, 0.35)';
  } else {
    statusEl.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;">${ICON_STATUS_WAIT_SVG}<span>Ожидание сканирования QR-кода...</span></span>`;
    statusEl.style.background = 'rgba(0, 210, 255, 0.12)';
    statusEl.style.color = 'var(--accent-primary, #00d2ff)';
    statusEl.style.borderColor = 'rgba(0, 210, 255, 0.3)';
  }
}

export async function openRemoteQrModal() {
  initRemoteHost();

  try {
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      const r = await fetch('/api/remote/info', { signal: AbortSignal.timeout(2000) });
      if (r.ok) {
        const info = await r.json();
        if (info && info.baseUrl) {
          resolvedBaseOrigin = info.baseUrl;
        }
      }
    } else {
      resolvedBaseOrigin = window.location.origin;
    }
  } catch (_) {}

  const remoteUrl = `${resolvedBaseOrigin}/remote.html?session=${encodeURIComponent(remoteSessionId)}`;
  const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(remoteUrl)}&color=00d2ff&bgcolor=0e1117`;

  let modal = document.getElementById('storm-remote-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'storm-modal-backdrop';
    modal.id = 'storm-remote-modal';
    document.body.appendChild(modal);
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('is-open'); };
  }

  modal.innerHTML = `
    <div class="storm-modal" style="max-width: 460px; text-align: center;">
      <div class="storm-modal-header" style="justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 8px;">
          ${ICON_PHONE_SVG}
          <h3 style="margin: 0; font-size: 16px;">Мобильный пульт (STORM Remote 2.0)</h3>
        </div>
        <button type="button" class="storm-modal-close" id="remote-modal-close-btn" aria-label="Закрыть"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ico-rose, #fb7185)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18" stroke="var(--ico-orange, #fb923c)"/></svg></button>
      </div>
      <div class="storm-modal-body" style="display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 20px;">
        <div id="remote-host-status-badge" style="font-size: 12px; font-weight: 700; padding: 6px 14px; border-radius: 999px; border: 1px solid rgba(0, 210, 255, 0.3); background: rgba(0, 210, 255, 0.12); color: var(--accent-primary, #00d2ff);">
          ${isRemotePhoneConnected ? `${ICON_STATUS_ONLINE_SVG} Смартфон подключен и готов к управлению` : `${ICON_STATUS_WAIT_SVG} Ожидание сканирования QR-кода...`}
        </div>
        <p style="font-size: 13px; color: var(--text-secondary); margin: 0; line-height: 1.45;">
          Отсканируйте QR-код камерой смартфона для управления ТВ-интерфейсом, переключением серий, громкостью и голосовым поиском:
        </p>
        <div style="padding: 14px; background: #0e1117; border-radius: 18px; border: 2px solid rgba(0, 210, 255, 0.45); box-shadow: 0 0 28px rgba(0, 210, 255, 0.22);">
          <img id="remote-qr-img" src="${qrApiUrl}" alt="QR-код пульта" style="width: 200px; height: 200px; border-radius: 8px; display: block;">
          <div id="remote-qr-fallback" style="display: none; width: 200px; min-height: 200px; align-items: center; justify-content: center; flex-direction: column; gap: 8px; color: #00d2ff; font-size: 12px;">
            <canvas id="remote-qr-fallback-canvas" width="200" height="200" style="width: 200px; height: 200px; border-radius: 8px; display: none;" aria-label="Локальный QR-код пульта"></canvas>
            <div id="remote-qr-fallback-text" style="display: none; flex-direction: column; align-items: center; gap: 8px; padding: 10px;">
              ${ICON_PHONE_SVG}
              <span>Откройте ссылку на телефоне:</span>
              <b style="word-break: break-all; color: #fff;">${remoteUrl}</b>
            </div>
          </div>
        </div>
        <div style="font-size: 11.5px; color: var(--text-muted); word-break: break-all; max-width: 380px; background: rgba(255,255,255,0.04); padding: 8px 12px; border-radius: 8px; border: 1px solid var(--border-subtle);">
          Адрес пульта: <b style="color: var(--text-primary);">${remoteUrl}</b>
        </div>
        <div style="display: flex; gap: 8px; flex-wrap: wrap; justify-content: center;">
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="copy-remote-link-btn" style="display:inline-flex;align-items:center;gap:6px;">
            ${ICON_COPY_SVG}
            <span>Скопировать ссылку</span>
          </button>
          <a href="${remoteUrl}" target="_blank" rel="noopener" class="storm-btn storm-btn-primary storm-btn-sm" style="text-decoration: none;display:inline-flex;align-items:center;gap:6px;">
            ${ICON_LAUNCH_SVG}
            <span>Открыть веб-пульт</span>
          </a>
        </div>
      </div>
    </div>
  `;

  const qrImg = modal.querySelector('#remote-qr-img');
  const qrFallback = modal.querySelector('#remote-qr-fallback');
  const qrCanvas = modal.querySelector('#remote-qr-fallback-canvas');
  const qrFallbackText = modal.querySelector('#remote-qr-fallback-text');
  if (qrImg && qrFallback) {
    qrImg.onerror = () => {
      qrImg.style.display = 'none';
      qrFallback.style.display = 'flex';
      const drawn = renderLocalQrCanvas(qrCanvas, remoteUrl);
      if (drawn && qrCanvas) {
        qrCanvas.style.display = 'block';
      } else if (qrFallbackText) {
        qrFallbackText.style.display = 'flex';
      }
    };
  }

  updateRemoteModalStatus(isRemotePhoneConnected);

  const closeBtn = modal.querySelector('#remote-modal-close-btn');
  if (closeBtn) closeBtn.onclick = () => modal.classList.remove('is-open');

  const copyBtn = modal.querySelector('#copy-remote-link-btn');
  if (copyBtn) {
    copyBtn.onclick = () => {
      navigator.clipboard.writeText(remoteUrl);
      showToast('Ссылка на пульт скопирована', 'success');
    };
  }

  modal.classList.add('is-open');
}

export function handleIncomingRemoteAction(data) {
  if (!data || !data.action) return;

  // Автоматически закрываем окно QR-кода при получении первой команды со смартфона
  const qrModal = document.getElementById('storm-remote-modal');
  if (qrModal && qrModal.classList.contains('is-open')) {
    qrModal.classList.remove('is-open');
  }

  // Если пришли навигационные команды с телефона, автоматически включаем удобный ТВ-режим
  if (['up', 'down', 'left', 'right', 'enter'].includes(data.action) && !document.body.classList.contains('tv-mode')) {
    if (typeof window.toggleTvMode === 'function') {
      window.toggleTvMode(true);
    }
  }

  const video = document.getElementById('storm-video-player') || document.querySelector('#cinema-player-wrapper video');
  const iframe = document.querySelector('#cinema-player-wrapper iframe');

  switch (data.action) {
    case 'up':
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', code: 'ArrowUp', bubbles: true }));
      break;
    case 'down':
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true }));
      break;
    case 'left':
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true }));
      break;
    case 'right':
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true }));
      break;
    case 'enter': {
      const focused = document.querySelector('.tv-focused') || document.activeElement;
      if (focused && focused !== document.body && typeof focused.click === 'function') {
        focused.click();
      } else {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      }
      break;
    }
    case 'back':
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      break;
    case 'home':
      document.getElementById('storm-remote-modal')?.classList.remove('is-open');
      document.getElementById('cinema-modal')?.classList.remove('is-open');
      document.querySelector('.storm-tab-btn[data-tab="home"]')?.click();
      showToast('🏠 Переход на главную страницу', 'info');
      break;
    case 'play_pause':
      if (video) {
        if (video.paused) video.play().catch(() => {}); else video.pause();
        showToast(video.paused ? '⏸️ Пауза' : '▶ Воспроизведение', 'info');
      } else if (iframe && iframe.contentWindow) {
        try {
          iframe.contentWindow.postMessage({ key: 'kodik_player_api', value: { method: 'play_pause' } }, '*');
          iframe.contentWindow.postMessage(JSON.stringify({ method: 'play_pause' }), '*');
        } catch (_) {}
        showToast('⏯ Переключение воспроизведения', 'info');
      }
      break;
    case 'seek_back': {
      const jogBack = document.getElementById('jog-step-back10');
      if (video) {
        video.currentTime = Math.max(0, video.currentTime - 10);
      } else if (jogBack && jogBack.offsetParent !== null) {
        jogBack.click();
      } else if (iframe && iframe.contentWindow) {
        try {
          iframe.contentWindow.postMessage({ type: 'STORM_SEEK_DELTA', delta: -10 }, '*');
        } catch (_) {}
      } else if (jogBack) {
        jogBack.click();
      }
      showToast('⏪ -10 сек', 'info');
      break;
    }
    case 'seek_forward': {
      const jogFwd = document.getElementById('jog-step-fwd10');
      if (video) {
        video.currentTime = Math.min(video.duration || 99999, video.currentTime + 10);
      } else if (jogFwd && jogFwd.offsetParent !== null) {
        jogFwd.click();
      } else if (iframe && iframe.contentWindow) {
        try {
          iframe.contentWindow.postMessage({ type: 'STORM_SEEK_DELTA', delta: 10 }, '*');
        } catch (_) {}
      } else if (jogFwd) {
        jogFwd.click();
      }
      showToast('⏩ +10 сек', 'info');
      break;
    }
    case 'next_ep':
      import('./player.js?v=1.9.2').then(m => {
        if (m.playInPlayerNextEpisode) m.playInPlayerNextEpisode();
      }).catch(() => {});
      break;
    case 'prev_ep':
      import('./player.js?v=1.9.2').then(m => {
        if (m.playInPlayerPrevEpisode) m.playInPlayerPrevEpisode();
      }).catch(() => {});
      break;
    case 'cycle_player': {
      const sourceItems = Array.from(document.querySelectorAll('#player-source-list .player-dropdown-item'));
      if (sourceItems.length > 1) {
        const curIdx = sourceItems.findIndex(p => p.classList.contains('active'));
        const nextItem = sourceItems[(curIdx + 1) % sourceItems.length];
        if (nextItem) nextItem.click();
      } else {
        document.getElementById('player-fallback-btn')?.click();
      }
      break;
    }
    case 'toggle_tv_mode':
      import('./gamepad-tv.js?v=1.9.2').then(m => {
        if (m.toggleTvMode) m.toggleTvMode();
      }).catch(() => {});
      break;
    case 'mute':
      if (video) {
        video.muted = !video.muted;
        showToast(video.muted ? '🔇 Звук выключен' : '🔊 Звук включен', 'info');
      } else if (iframe && iframe.contentWindow) {
        try {
          iframe.contentWindow.postMessage({ key: 'kodik_player_api', value: { method: 'mute' } }, '*');
        } catch (_) {}
        showToast('🔇 Переключение звука', 'info');
      }
      break;
    case 'volume':
      if (data.level !== undefined) {
        const vol = Math.max(0, Math.min(1, parseFloat(data.level) / 100));
        if (video) {
          video.volume = vol;
          video.muted = vol === 0;
        } else if (iframe && iframe.contentWindow) {
          try {
            iframe.contentWindow.postMessage({ key: 'kodik_player_api', value: { method: 'volume', volume: vol } }, '*');
          } catch (_) {}
        }
        showToast(`🔊 Громкость: ${data.level}%`, 'info');
      }
      break;
    case 'toggle_ambilight':
      (document.getElementById('studio-tab-ambilight') || document.getElementById('toggle-ambilight-btn'))?.click();
      break;
    case 'toggle_fullscreen':
      try {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      } catch {}
      break;
    case 'search':
      if (data.query) {
        document.getElementById('storm-remote-modal')?.classList.remove('is-open');
        const input = document.getElementById('global-search-input');
        if (input) input.value = data.query;
        if (typeof window.executeSearch === 'function') {
          window.executeSearch(data.query);
        }
        showToast(`🔍 Удаленный поиск: ${data.query}`, 'info');
      }
      break;
  }
}

// Хост пульта инициализируется по запросу при открытии QR-окна (openRemoteQrModal)
