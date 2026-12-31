/* ==========================================================================
   STORM MULTIMEDIA - СИНХРОНИЗАЦИЯ AMBILIGHT С УМНЫМ ДОМОМ
   Поддержка протоколов WLED, Hyperion, Philips Hue, Yeelight и Webhook
   ========================================================================== */

import { showToast } from './auth.js?v=1.9.7';
import { stormIcon } from './storm-icons.js?v=1.9.7';

let lightsConfig = {
  enabled: false,
  protocol: 'wled', // 'wled', 'hyperion', 'hue', 'yeelight', 'webhook'
  ip: '',
  hueApiKey: '',
  brightness: 180,
  rateLimitMs: 120
};

try {
  const saved = localStorage.getItem('storm_smart_lights_config');
  if (saved) {
    const parsed = JSON.parse(saved);
    lightsConfig = {
      ...lightsConfig,
      ...parsed,
      hueApiKey: parsed.hueApiKey || parsed.hueKey || ''
    };
  }
} catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }

let lastSendTime = 0;
let isSending = false;

export function getSmartLightsConfig() {
  return lightsConfig;
}

export function saveSmartLightsConfig(newConfig) {
  lightsConfig = {
    ...lightsConfig,
    ...newConfig,
    hueApiKey: newConfig.hueApiKey !== undefined
      ? String(newConfig.hueApiKey || '').trim()
      : (newConfig.hueKey !== undefined ? String(newConfig.hueKey || '').trim() : (lightsConfig.hueApiKey || ''))
  };
  localStorage.setItem('storm_smart_lights_config', JSON.stringify(lightsConfig));
}

function rgbToHueHsb(r, g, b, bri) {
  const rn = Math.max(0, Math.min(255, Number(r) || 0)) / 255;
  const gn = Math.max(0, Math.min(255, Number(g) || 0)) / 255;
  const bn = Math.max(0, Math.min(255, Number(b) || 0)) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta > 0.0001) {
    if (max === rn) h = ((gn - bn) / delta) % 6;
    else if (max === gn) h = (bn - rn) / delta + 2;
    else h = (rn - gn) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max <= 0.0001 ? 0 : delta / max;
  return {
    on: true,
    bri: Math.max(1, Math.min(254, Math.round(bri))),
    hue: Math.round((h / 360) * 65535) % 65536,
    sat: Math.round(s * 254),
    transitiontime: 2
  };
}

function buildSmartLightRequest(cfg, r, g, b, { forTest = false } = {}) {
  const cleanIp = String(cfg.ip || '').trim().replace(/\/+$/, '');
  const proto = cfg.protocol || 'wled';
  const bri = Math.min(255, Math.max(10, Number(cfg.brightness) || 180));
  const rr = Math.round(r);
  const gg = Math.round(g);
  const bb = Math.round(b);
  const baseHttp = /^https?:\/\//i.test(cleanIp) ? cleanIp : `http://${cleanIp}`;

  if (proto === 'wled') {
    return {
      url: `${baseHttp}/json/state`,
      method: 'POST',
      allowNoCorsFallback: true,
      body: JSON.stringify({
        on: true,
        bri,
        seg: [{ col: [[rr, gg, bb]] }]
      })
    };
  }
  if (proto === 'hyperion') {
    const hasPort = /^https?:\/\/[^/]+:\d+/i.test(baseHttp);
    const targetBase = hasPort ? baseHttp : `${baseHttp}:8090`;
    return {
      url: `${targetBase}/json-rpc`,
      method: 'POST',
      allowNoCorsFallback: true,
      body: JSON.stringify({
        command: 'color',
        color: [rr, gg, bb],
        priority: 50,
        origin: 'STORM MULTIMEDIA'
      })
    };
  }
  if (proto === 'hue') {
    const apiKey = String(cfg.hueApiKey || cfg.hueKey || '').trim();
    if (!apiKey) {
      if (forTest) {
        throw new Error('Укажите API-ключ (username) Philips Hue Bridge');
      }
      return null;
    }
    return {
      url: `${baseHttp}/api/${encodeURIComponent(apiKey)}/groups/0/action`,
      method: 'PUT',
      allowNoCorsFallback: false,
      body: JSON.stringify(rgbToHueHsb(rr, gg, bb, bri))
    };
  }
  if (proto === 'yeelight') {
    return {
      url: `${baseHttp}/color`,
      method: 'POST',
      allowNoCorsFallback: true,
      body: JSON.stringify({ r: rr, g: gg, b: bb, brightness: bri })
    };
  }
  return {
    url: baseHttp,
    method: 'POST',
    allowNoCorsFallback: true,
    body: JSON.stringify({ r: rr, g: gg, b: bb, bri })
  };
}

export async function sendSmartLightsFrame(r, g, b, overrideConfig = null) {
  const cfg = overrideConfig || lightsConfig;
  const bypassEnabled = Boolean(overrideConfig);
  if ((!bypassEnabled && !cfg.enabled) || !cfg.ip || (!bypassEnabled && isSending)) return;

  const now = Date.now();
  if (!bypassEnabled && now - lastSendTime < (cfg.rateLimitMs || 120)) return;

  if (!bypassEnabled) {
    lastSendTime = now;
    isSending = true;
  }

  try {
    const req = buildSmartLightRequest(cfg, r, g, b, { forTest: false });
    if (!req) return;
    const fetchOpts = {
      method: req.method,
      headers: { 'Content-Type': 'application/json' },
      body: req.body
    };
    if (req.allowNoCorsFallback) {
      fetchOpts.mode = 'no-cors';
    }
    await fetch(req.url, fetchOpts);
  } catch (err) {
    // Безопасно игнорируем одиночные сбои сетевых кадров
  } finally {
    if (!bypassEnabled) isSending = false;
  }
}

function readLiveSmartLightsFormConfig() {
  const protoEl = document.getElementById('smart-lights-proto-select');
  const ipEl = document.getElementById('smart-lights-ip-input');
  const briEl = document.getElementById('smart-lights-bri-slider');
  const hueKeyEl = document.getElementById('smart-lights-hue-key-input');
  return {
    ...lightsConfig,
    protocol: protoEl ? protoEl.value : lightsConfig.protocol,
    ip: ipEl ? ipEl.value.trim() : String(lightsConfig.ip || '').trim(),
    brightness: briEl ? (parseInt(briEl.value, 10) || 180) : (lightsConfig.brightness || 180),
    hueApiKey: hueKeyEl ? hueKeyEl.value.trim() : String(lightsConfig.hueApiKey || '').trim()
  };
}

export async function testSmartLightsConnection() {
  const liveCfg = readLiveSmartLightsFormConfig();
  if (!liveCfg.ip) {
    showToast('Введите IP-адрес или URL умной подсветки', 'warning');
    return false;
  }

  let req;
  try {
    req = buildSmartLightRequest(liveCfg, 0, 210, 255, { forTest: true });
  } catch (validationErr) {
    showToast(validationErr.message, 'warning');
    return false;
  }

  showToast(`Проверка подключения к ${liveCfg.ip} (${liveCfg.protocol.toUpperCase()})...`, 'info');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(req.url, {
      method: req.method,
      headers: { 'Content-Type': 'application/json' },
      body: req.body,
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      showToast(`Устройство ${liveCfg.ip} вернуло ошибку HTTP ${res.status}`, 'error');
      return false;
    }

    if (liveCfg.protocol === 'hue') {
      try {
        const json = await res.json();
        const hueErr = Array.isArray(json) && json.find(entry => entry && entry.error);
        if (hueErr) {
          showToast(`Philips Hue ошибка: ${hueErr.error.description || 'неверный API-ключ'}`, 'error');
          return false;
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    }

    showToast(`Соединение подтверждено: ${liveCfg.ip} ответил успешно`, 'success');
    return true;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err && err.name === 'AbortError') {
      showToast(`Таймаут подключения: ${liveCfg.ip} не отвечает`, 'error');
      return false;
    }

    // Для POST-контроллеров без CORS заголовков проверяем сетевую доступность в режиме no-cors
    if (req.allowNoCorsFallback) {
      const probeCtrl = new AbortController();
      const probeTimer = setTimeout(() => probeCtrl.abort(), 3000);
      try {
        await fetch(req.url, {
          method: req.method,
          body: req.body,
          mode: 'no-cors',
          signal: probeCtrl.signal
        });
        clearTimeout(probeTimer);
        showToast(`Сигнал доставлен на ${liveCfg.ip} (ответ скрыт CORS-политикой контроллера)`, 'info');
        return true;
      } catch (probeErr) {
        clearTimeout(probeTimer);
        const reason = probeErr?.name === 'AbortError' ? 'устройство не отвечает (таймаут)' : (probeErr?.message || 'хост недоступен');
        showToast(`Ошибка подключения к ${liveCfg.ip}: ${reason}`, 'error');
        return false;
      }
    }

    showToast(`Ошибка подключения к ${liveCfg.ip}: ${err?.message || 'проверьте IP, CORS и сеть'}`, 'error');
    return false;
  }
}

function formatBrightnessLabel(rawVal) {
  const val = Math.min(255, Math.max(10, parseInt(rawVal, 10) || 180));
  const pct = Math.round((val / 255) * 100);
  return `${pct}% (${val})`;
}

export function renderSmartLightsSettings(container) {
  if (!container) return;

  const isHue = lightsConfig.protocol === 'hue';
  const curBri = lightsConfig.brightness || 180;

  container.innerHTML = `
    <div class="smart-lights-panel" style="color: var(--hyp-fg, var(--text-primary));">
      <div style="font-weight: 700; font-size: 13px; margin-bottom: 8px; color: var(--accent); display: flex; align-items: center; gap: 6px;">
        <span style="display:inline-flex;align-items:center;">${stormIcon('lightbulb', 15)}</span>
        <span>Синхронизация с умным домом (WLED / Hyperion / Hue / Yeelight)</span>
      </div>

      <div style="display: flex; gap: 10px; align-items: center; margin-bottom: 10px; flex-wrap: wrap;">
        <label style="display: flex; align-items: center; gap: 8px; cursor: pointer; font-size: 12px; color: var(--hyp-fg, var(--text-primary));">
          <input type="checkbox" id="smart-lights-enabled-check" ${lightsConfig.enabled ? 'checked' : ''}>
          <span>Включить трансляцию цветов на умные лампы</span>
        </label>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; margin-bottom: 10px;">
        <div>
          <label style="font-size: 11px; font-weight: 700; color: var(--text-muted); display: block; margin-bottom: 4px;">Протокол устройства</label>
          <select class="storm-select" id="smart-lights-proto-select" style="width: 100%; font-size: 12px; padding: 6px;">
            <option value="wled" ${lightsConfig.protocol === 'wled' ? 'selected' : ''}>WLED контроллер</option>
            <option value="hyperion" ${lightsConfig.protocol === 'hyperion' ? 'selected' : ''}>Hyperion NG (JSON-RPC)</option>
            <option value="yeelight" ${lightsConfig.protocol === 'yeelight' ? 'selected' : ''}>Yeelight (HTTP)</option>
            <option value="hue" ${lightsConfig.protocol === 'hue' ? 'selected' : ''}>Philips Hue Bridge</option>
            <option value="webhook" ${lightsConfig.protocol === 'webhook' ? 'selected' : ''}>Кастомный Webhook</option>
          </select>
        </div>

        <div>
          <label style="font-size: 11px; font-weight: 700; color: var(--text-muted); display: block; margin-bottom: 4px;">IP-адрес / URL ленты</label>
          <input type="text" class="storm-input" id="smart-lights-ip-input" value="${lightsConfig.ip || ''}" placeholder="192.168.1.150" style="width: 100%; font-size: 12px; padding: 6px;">
        </div>

        <div id="smart-lights-hue-key-wrap" style="display: ${isHue ? 'block' : 'none'};">
          <label style="font-size: 11px; font-weight: 700; color: var(--text-muted); display: block; margin-bottom: 4px;">API-ключ Philips Hue</label>
          <input type="text" class="storm-input" id="smart-lights-hue-key-input" value="${lightsConfig.hueApiKey || ''}" placeholder="hue-bridge-username" style="width: 100%; font-size: 12px; padding: 6px;">
        </div>

        <div>
          <label style="font-size: 11px; font-weight: 700; color: var(--text-muted); display: block; margin-bottom: 4px;">Яркость: <span id="smart-lights-bri-label" style="color: var(--hyp-fg, var(--text-primary));">${formatBrightnessLabel(curBri)}</span></label>
          <input type="range" class="storm-slider" id="smart-lights-bri-slider" min="10" max="255" value="${curBri}">
        </div>
      </div>

      <div style="display: flex; justify-content: flex-end; gap: 8px;">
        <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="smart-lights-test-btn">Проверить связь</button>
        <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="smart-lights-save-btn">Сохранить</button>
      </div>
    </div>
  `;

  const enabledCheck = container.querySelector('#smart-lights-enabled-check');
  const protoSelect = container.querySelector('#smart-lights-proto-select');
  const ipInput = container.querySelector('#smart-lights-ip-input');
  const hueKeyWrap = container.querySelector('#smart-lights-hue-key-wrap');
  const hueKeyInput = container.querySelector('#smart-lights-hue-key-input');
  const briSlider = container.querySelector('#smart-lights-bri-slider');
  const briLabel = container.querySelector('#smart-lights-bri-label');
  const testBtn = container.querySelector('#smart-lights-test-btn');
  const saveBtn = container.querySelector('#smart-lights-save-btn');

  if (protoSelect && hueKeyWrap) {
    protoSelect.onchange = () => {
      hueKeyWrap.style.display = protoSelect.value === 'hue' ? 'block' : 'none';
    };
  }

  if (briSlider && briLabel) {
    briSlider.oninput = () => {
      briLabel.textContent = formatBrightnessLabel(briSlider.value);
    };
  }

  if (testBtn) testBtn.onclick = testSmartLightsConnection;

  if (saveBtn) {
    saveBtn.onclick = () => {
      saveSmartLightsConfig({
        enabled: enabledCheck.checked,
        protocol: protoSelect.value,
        ip: ipInput.value.trim(),
        hueApiKey: hueKeyInput ? hueKeyInput.value.trim() : '',
        brightness: parseInt(briSlider.value, 10) || 180
      });
      showToast('Настройки умной подсветки сохранены', 'success');
      const host = container.closest('#ambilight-settings-panel-host');
      if (host) {
        setTimeout(() => { host.innerHTML = ''; }, 350);
      }
    };
  }
}
