/* ==========================================================================
   STORM MULTIMEDIA - ГОЛОСОВАЯ СТУДИЯ И КИБЕР-АССИСТЕНТ 3.0
   Выбор микрофона (Browser WebAudio + Windows Native WinMM), живой эквалайзер
   уровня сигнала (VU-Meter), потоковое и серверное распознавание речи 16 кГц
   ========================================================================== */

import { showToast } from './auth.js?v=2.2.0';
import { trackClientAction } from './achievements.js?v=2.2.0';
import { stormIcon } from './storm-icons.js?v=2.2.0';

let recognition = null;
let isListening = false;
let onSearchCallback = null;
let onTabSwitchCallback = null;
let onThemeSwitchCallback = null;
let onRandomMediaCallback = null;
let interimSearchTimer = null;
let lastDispatchedQuery = '';

// Состояние WebAudio записи и выбора микрофона
let availableMics = [];
let selectedMicId = localStorage.getItem('storm_selected_mic_id') || '';
let activeMediaStream = null;
let activeAudioCtx = null;
let activeAnalyser = null;
let activeProcessor = null;
let vuAnimFrame = null;
let recordedPcmChunks = [];
let recordingSampleRate = 16000;
let speechDetectedInSession = false;
let silenceDurationSec = 0;
let sessionStartTime = 0;
let webSpeechGotResult = false;
let nativeListenAbort = null;
let finalizeInProgress = false;
let androidVoiceTimeoutId = null;
let androidVoiceListenerBound = false;
let handsFreeVoiceEnabled = localStorage.getItem('storm_voice_handsfree') === '1';

function getAndroidVoiceBridge() {
  if (typeof window === 'undefined') return null;
  const bridge = window.StormAndroidBridge || window.StormNativeApp || window.StormAndroid || null;
  return bridge && typeof bridge.startVoiceSearch === 'function' ? bridge : null;
}

export function handleAndroidVoicePartialEvent(event) {
  const txt = String(event?.detail?.text || event?.detail || '').trim();
  if (!txt) return;
  setVoiceHudText(`«${txt}»`, true, false);
}

export function handleAndroidVoiceResultEvent(event) {
  if (androidVoiceTimeoutId) {
    clearTimeout(androidVoiceTimeoutId);
    androidVoiceTimeoutId = null;
  }

  const detail = event?.detail;
  let rawTranscript = '';
  let alternatives = [];
  let errorMsg = '';

  if (typeof detail === 'string') {
    rawTranscript = detail.trim();
    if (rawTranscript) alternatives = [rawTranscript];
  } else if (detail && typeof detail === 'object') {
    if (Array.isArray(detail.results)) {
      alternatives = detail.results.map(x => String(x || '').trim()).filter(Boolean);
    }
    rawTranscript = String(
      detail.transcript ||
      detail.text ||
      detail.query ||
      alternatives[0] ||
      ''
    ).trim();
    if (rawTranscript && !alternatives.includes(rawTranscript)) {
      alternatives.unshift(rawTranscript);
    }
    if (detail.error) errorMsg = String(detail.error);
  }

  isListening = false;
  finalizeInProgress = false;
  updateMicButtonState(false);

  if (alternatives.length === 0) {
    setVoiceHudText('', false);
    if (errorMsg && errorMsg !== 'cancelled' && errorMsg !== 'canceled' && errorMsg !== 'no_match') {
      showToast(`Голосовой пульт: ${errorMsg}`, 'warning');
    }
    return;
  }

  setVoiceHudText(`«${alternatives[0]}»`, true, true);
  setTimeout(() => setVoiceHudText('', false), 850);

  executeVoiceInput(alternatives);
}

function ensureAndroidVoiceResultListener() {
  if (androidVoiceListenerBound || typeof window === 'undefined') return;
  androidVoiceListenerBound = true;
  window.addEventListener('storm:android-voice-result', handleAndroidVoiceResultEvent);
  window.addEventListener('storm:android-voice-partial', handleAndroidVoicePartialEvent);
}

ensureAndroidVoiceResultListener();

const LOCAL_BRIDGE_ORIGINS = (() => {
  const list = [''];
  const host = window.location.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') {
    list.push('http://localhost:3900');
    list.push('http://127.0.0.1:3900');
  }
  return list;
})();

function ensureVoiceLiveHud() {
  let hud = document.getElementById('storm-voice-live-hud');
  if (!hud) {
    hud = document.createElement('div');
    hud.id = 'storm-voice-live-hud';
    hud.style.cssText = [
      'position:fixed',
      'top:74px',
      'left:50%',
      'transform:translateX(-50%)',
      'z-index:10095',
      'width:min(540px, calc(100vw - 24px))',
      'background:linear-gradient(145deg, rgba(13, 18, 34, 0.97), rgba(8, 11, 22, 0.98))',
      'border:1px solid rgba(0, 210, 255, 0.5)',
      'border-radius:8px',
      'padding:14px 18px',
      'color:#f8fafc',
      'box-shadow:0 22px 55px rgba(0,0,0,0.78), 0 0 28px rgba(0,210,255,0.18)',
      'backdrop-filter:blur(20px)',
      'display:none',
      'flex-direction:column',
      'gap:12px',
      'pointer-events:auto',
      'transition:all 0.22s cubic-bezier(0.16, 1, 0.3, 1)'
    ].join(';');

    const barsHtml = Array.from({ length: 14 }, (_, i) =>
      `<span class="storm-vu-bar" data-idx="${i}" style="width:4px;height:6px;border-radius:99px;background:var(--accent,#00d2ff);transition:height 0.06s ease,background 0.1s ease;opacity:0.85;"></span>`
    ).join('');

    hud.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
          <span id="storm-voice-pulse-dot" style="display:inline-block;width:11px;height:11px;border-radius:50%;background:#ef4444;box-shadow:0 0 12px #ef4444;flex-shrink:0;"></span>
          <span id="storm-voice-live-text" style="font-size:13.5px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Говорите название фильма, сериала или аниме...</span>
        </div>
        <div id="storm-voice-vu-bars" style="display:flex;align-items:center;gap:3px;height:24px;padding:0 6px;">
          ${barsHtml}
        </div>
        <button type="button" id="storm-voice-hud-close" data-close="1" title="Закрыть голосовой ввод" aria-label="Закрыть голосовой ввод" style="background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.12);color:#94a3b8;width:28px;height:28px;border-radius:8px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;">${stormIcon('close', 13)}</button>
      </div>

      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);">
        <div style="display:flex;align-items:center;gap:6px;flex:1;min-width:200px;">
          ${stormIcon('mic', 15)}
          <select id="storm-voice-mic-select" title="Выберите микрофон для голосового поиска" style="flex:1;background:rgba(15,23,42,0.9);color:#e2e8f0;border:1px solid rgba(255,255,255,0.15);border-radius:8px;padding:6px 10px;font-size:12px;font-weight:600;outline:none;cursor:pointer;min-width:0;">
            <option value="">Микрофон по умолчанию</option>
          </select>
          <button type="button" id="storm-voice-refresh-mics" title="Обновить список микрофонов" aria-label="Обновить список микрофонов" style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);color:#cbd5e1;border-radius:8px;padding:5px 8px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;">${stormIcon('refresh', 13)}</button>
        </div>
        <button type="button" id="storm-voice-handsfree-btn" tabindex="0" class="storm-btn storm-btn-secondary storm-btn-sm storm-focusable" title="Непрерывное прослушивание команд" style="padding:6px 12px;font-size:12px;font-weight:700;border-radius:6px;${handsFreeVoiceEnabled ? 'border-color:var(--accent,#00d2ff);color:var(--accent,#00d2ff);' : ''}">
          ${handsFreeVoiceEnabled ? 'Непрерывно: Вкл' : 'Непрерывно'}
        </button>
        <button type="button" id="storm-voice-finish-btn" tabindex="0" class="storm-btn storm-btn-primary storm-btn-sm storm-focusable" style="padding:6px 14px;font-size:12px;font-weight:700;border-radius:6px;">
          Распознать
        </button>
      </div>
    `;
    document.body.appendChild(hud);

    const closeBtn = hud.querySelector('#storm-voice-hud-close');
    if (closeBtn) {
      closeBtn.setAttribute('tabindex', '0');
      closeBtn.classList.add('storm-focusable');
      closeBtn.onclick = () => stopAllVoiceListening(true);
    }

    const handsfreeBtn = hud.querySelector('#storm-voice-handsfree-btn');
    if (handsfreeBtn) {
      handsfreeBtn.onclick = () => {
        handsFreeVoiceEnabled = !handsFreeVoiceEnabled;
        localStorage.setItem('storm_voice_handsfree', handsFreeVoiceEnabled ? '1' : '0');
        handsfreeBtn.textContent = handsFreeVoiceEnabled ? 'Непрерывно: Вкл' : 'Непрерывно';
        handsfreeBtn.style.borderColor = handsFreeVoiceEnabled ? 'var(--accent,#00d2ff)' : '';
        handsfreeBtn.style.color = handsFreeVoiceEnabled ? 'var(--accent,#00d2ff)' : '';
        showToast(handsFreeVoiceEnabled ? 'Непрерывный голосовой режим включен' : 'Непрерывный голосовой режим выключен', 'info');
      };
    }

    const finishBtn = hud.querySelector('#storm-voice-finish-btn');
    if (finishBtn) {
      finishBtn.onclick = () => finalizeVoiceCaptureAndRecognize();
    }

    const refreshBtn = hud.querySelector('#storm-voice-refresh-mics');
    if (refreshBtn) {
      refreshBtn.onclick = async () => {
        await enumerateAllAvailableMicrophones(true);
        showToast('Список доступных микрофонов обновлён', 'info');
      };
    }

    const micSelect = hud.querySelector('#storm-voice-mic-select');
    if (micSelect) {
      micSelect.onchange = async () => {
        selectedMicId = micSelect.value || '';
        localStorage.setItem('storm_selected_mic_id', selectedMicId);
        const pickedLabel = micSelect.options[micSelect.selectedIndex]?.text || 'Микрофон по умолчанию';
        showToast(`Выбран микрофон: ${pickedLabel}`, 'info');
        if (isListening) {
          await restartListeningWithSelectedMic();
        }
      };
    }
  }
  return hud;
}

function setVoiceHudText(text, visible = true, isProcessing = false) {
  const hud = ensureVoiceLiveHud();
  const txtEl = hud.querySelector('#storm-voice-live-text');
  const dotEl = hud.querySelector('#storm-voice-pulse-dot');
  if (txtEl && text) txtEl.textContent = text;
  if (dotEl) {
    dotEl.style.background = isProcessing ? '#00d2ff' : '#ef4444';
    dotEl.style.boxShadow = isProcessing ? '0 0 12px #00d2ff' : '0 0 12px #ef4444';
  }
  hud.style.display = visible ? 'flex' : 'none';
  if (typeof window !== 'undefined') {
    if (visible && typeof window.registerEscapeHandler === 'function') {
      window.registerEscapeHandler('storm-voice-live-hud', () => {
        if (!hud || hud.style.display === 'none') return false;
        stopAllVoiceListening(true);
        return true;
      });
    } else if (!visible && typeof window.unregisterEscapeHandler === 'function') {
      window.unregisterEscapeHandler('storm-voice-live-hud');
    }
  }
}

function updateVuBars(rmsNorm = 0) {
  const hud = document.getElementById('storm-voice-live-hud');
  if (!hud || hud.style.display === 'none') return;
  const bars = hud.querySelectorAll('.storm-vu-bar');
  const total = bars.length;
  bars.forEach((bar, i) => {
    const centerDist = Math.abs(i - (total - 1) / 2) / (total / 2);
    const wave = Math.max(0.15, (1 - centerDist * 0.65) * rmsNorm * (0.75 + Math.random() * 0.5));
    const h = Math.round(4 + Math.min(1, wave) * 18);
    bar.style.height = `${h}px`;
    bar.style.background = rmsNorm > 0.25 ? '#00ff66' : 'var(--accent,#00d2ff)';
  });
}

export async function enumerateAllAvailableMicrophones(requestPermission = false) {
  const hud = ensureVoiceLiveHud();
  const selectEl = hud.querySelector('#storm-voice-mic-select');
  const devicesOut = [];
  const seenLabels = new Set();

  // 1. Браузерные аудиоустройства (WebAudio / MediaDevices)
  if (navigator.mediaDevices && typeof navigator.mediaDevices.enumerateDevices === 'function') {
    try {
      if (requestPermission && typeof navigator.mediaDevices.getUserMedia === 'function') {
        const tmpStream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
        if (tmpStream) tmpStream.getTracks().forEach(t => t.stop());
      }
      const list = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = list.filter(d => d.kind === 'audioinput');
      audioInputs.forEach((d, idx) => {
        const lbl = (d.label || `Микрофон браузера #${idx + 1}`).trim();
        const key = lbl.toLowerCase().slice(0, 26);
        seenLabels.add(key);
        devicesOut.push({
          id: `web:${d.deviceId}`,
          rawDeviceId: d.deviceId,
          label: lbl,
          type: 'web'
        });
      });
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  // 2. Аппаратные микрофоны Windows ПК (через локальный мост или текущий сервер)
  for (const base of LOCAL_BRIDGE_ORIGINS) {
    try {
      const res = await fetch(`${base}/api/voice/devices`, { signal: AbortSignal.timeout(2200) });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.devices) && data.devices.length > 0) {
          for (const nd of data.devices) {
            const lbl = String(nd.label || `Микрофон ПК #${nd.index + 1}`).trim();
            const key = lbl.toLowerCase().slice(0, 26);
            // Если браузер не вернул имена (например на HTTP LAN IP) или это устройство ещё не в списке
            if (devicesOut.length === 0 || !seenLabels.has(key)) {
              seenLabels.add(key);
              devicesOut.push({
                id: `${base ? base + '|' : ''}${nd.id}`,
                rawDeviceId: nd.id,
                bridgeBase: base,
                label: `${lbl}`,
                type: 'native'
              });
            }
          }
          break;
        }
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  availableMics = devicesOut;

  if (selectEl) {
    const prevVal = selectedMicId || localStorage.getItem('storm_selected_mic_id') || '';
    selectEl.innerHTML = `<option value="">Автоматический выбор микрофона</option>` +
      devicesOut.map(d => `<option value="${d.id}">${d.label}</option>`).join('');
    if (prevVal && devicesOut.some(d => d.id === prevVal)) {
      selectEl.value = prevVal;
      selectedMicId = prevVal;
    } else if (devicesOut.length > 0 && !prevVal) {
      selectEl.value = devicesOut[0].id;
      selectedMicId = devicesOut[0].id;
    }
  }

  return devicesOut;
}

export function cleanVoiceTranscript(raw) {
  let s = String(raw || '')
    .replace(/[.,!?;:"«»'()\[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  s = s.replace(/^(?:пожалуйста\s+)?(?:ассистент\s+|шторм\s+|storm\s+)?(?:найди|найти|ищи|искать|поиск|включи|включить|покажи|показать|открой|открыть|смотреть|хочу посмотреть)\s+/i, '');
  s = s.replace(/^(?:мне\s+|нам\s+)?(?:фильм|сериал|мультфильм|мультик|мультсериал|аниме\s+сериал|аниме\s+фильм|аниме)\s+(.+)$/i, '$1');
  return s.trim();
}

function downsampleFloat32ToInt16(float32Arr, inSampleRate, outSampleRate = 16000) {
  if (!float32Arr || float32Arr.length === 0) return new Int16Array(0);
  if (inSampleRate === outSampleRate) {
    const out = new Int16Array(float32Arr.length);
    for (let i = 0; i < float32Arr.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Arr[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return out;
  }
  const ratio = inSampleRate / outSampleRate;
  const newLength = Math.round(float32Arr.length / ratio);
  const result = new Int16Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < float32Arr.length; i++) {
      accum += float32Arr[i];
      count++;
    }
    const avg = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, avg));
    result[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7FFF;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function int16ChunksToBase64(chunks) {
  let totalSamples = 0;
  for (const c of chunks) totalSamples += c.length;
  const merged = new Int16Array(totalSamples);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }
  const bytes = new Uint8Array(merged.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function initVoiceAssistant({ onSearch, onTabSwitch, onThemeSwitch, onRandomMedia }) {
  onSearchCallback = onSearch;
  onTabSwitchCallback = onTabSwitch;
  onThemeSwitchCallback = onThemeSwitch;
  onRandomMediaCallback = onRandomMedia;

  ensureAndroidVoiceResultListener();

  // На Android TV с нативным BT Voice Remote (StormAndroidBridge.startVoiceSearch) используем системный RecognizerIntent
  if (getAndroidVoiceBridge()) {
    return true;
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.lang = 'ru-RU';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;

    recognition.onresult = (event) => {
      let interimText = '';
      let finalAlts = [];

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript || '';
        if (res.isFinal) {
          for (let a = 0; a < res.length; a++) {
            const altTxt = String(res[a]?.transcript || '').trim();
            if (altTxt && !finalAlts.includes(altTxt)) finalAlts.push(altTxt);
          }
        } else {
          interimText += transcript;
        }
      }

      const activeRaw = (finalAlts[0] || interimText).trim();
      if (!activeRaw) return;
      webSpeechGotResult = true;

      const previewClean = cleanVoiceTranscript(activeRaw);
      const isCmd = isStrictNavigationCommand(activeRaw);
      const searchInput = document.getElementById('global-search-input');
      if (searchInput && previewClean && !isCmd) {
        searchInput.value = previewClean;
      }
      setVoiceHudText(`«${activeRaw}»`, true, false);

      if (finalAlts.length > 0) {
        if (interimSearchTimer) {
          clearTimeout(interimSearchTimer);
          interimSearchTimer = null;
        }
        if (!handsFreeVoiceEnabled) {
          stopAllVoiceListening(false);
        }
        setTimeout(() => { if (!isListening || !handsFreeVoiceEnabled) setVoiceHudText('', false); }, 700);
        executeVoiceInput(finalAlts);
      } else if (previewClean.length >= 2 && onSearchCallback && !isCmd) {
        if (interimSearchTimer) clearTimeout(interimSearchTimer);
        interimSearchTimer = setTimeout(() => {
          if (previewClean !== lastDispatchedQuery && !isStrictNavigationCommand(activeRaw)) {
            lastDispatchedQuery = previewClean;
            onSearchCallback(previewClean);
          }
        }, 220);
      }
    };

    // Никогда не обрываем запись ложной ошибкой WebSpeech API - работает резервный канал микрофона!
    recognition.onerror = () => {};
    recognition.onend = () => {
      if (handsFreeVoiceEnabled && isListening) {
        setTimeout(() => {
          if (handsFreeVoiceEnabled && isListening && recognition) {
            try { recognition.start(); } catch (_) { void _; }
          }
        }, 180);
      }
    };
  }

  // Предварительное заполнение списка микрофонов
  setTimeout(() => {
    enumerateAllAvailableMicrophones(false).catch(() => {});
  }, 800);

  return true;
}

function cleanupWebAudioCapture() {
  if (vuAnimFrame) {
    cancelAnimationFrame(vuAnimFrame);
    vuAnimFrame = null;
  }
  if (activeProcessor) {
    try { activeProcessor.disconnect(); } catch (_) { /* storm-monolith handled */ void _; }
    activeProcessor = null;
  }
  if (activeAnalyser) {
    try { activeAnalyser.disconnect(); } catch (_) { /* storm-monolith handled */ void _; }
    activeAnalyser = null;
  }
  if (activeAudioCtx) {
    try { activeAudioCtx.close(); } catch (_) { /* storm-monolith handled */ void _; }
    activeAudioCtx = null;
  }
  if (activeMediaStream) {
    try { activeMediaStream.getTracks().forEach(t => t.stop()); } catch (_) { /* storm-monolith handled */ void _; }
    activeMediaStream = null;
  }
}

export function stopAllVoiceListening(hideHud = true) {
  isListening = false;
  finalizeInProgress = false;
  if (androidVoiceTimeoutId) {
    clearTimeout(androidVoiceTimeoutId);
    androidVoiceTimeoutId = null;
  }
  updateMicButtonState(false);
  try { if (recognition) recognition.abort(); } catch (_) { /* storm-monolith handled */ void _; }
  if (nativeListenAbort) {
    try { nativeListenAbort.abort(); } catch (_) { /* storm-monolith handled */ void _; }
    nativeListenAbort = null;
  }
  cleanupWebAudioCapture();
  if (hideHud) setVoiceHudText('', false);
}

async function startBrowserWebAudioCapture(rawDeviceId) {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    return false;
  }
  cleanupWebAudioCapture();
  const audioConstraints = rawDeviceId
    ? { deviceId: { exact: rawDeviceId }, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    : { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

  let stream = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
  } catch (_) {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
  }
  if (!stream) return false;

  activeMediaStream = stream;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  activeAudioCtx = new AudioCtx();
  recordingSampleRate = activeAudioCtx.sampleRate || 48000;

  const source = activeAudioCtx.createMediaStreamSource(stream);
  activeAnalyser = activeAudioCtx.createAnalyser();
  activeAnalyser.fftSize = 256;
  source.connect(activeAnalyser);

  activeProcessor = activeAudioCtx.createScriptProcessor(4096, 1, 1);
  recordedPcmChunks = [];
  speechDetectedInSession = false;
  silenceDurationSec = 0;
  sessionStartTime = Date.now();

  activeProcessor.onaudioprocess = (e) => {
    if (!isListening || finalizeInProgress) return;
    const input = e.inputBuffer.getChannelData(0);
    let sumSq = 0;
    for (let i = 0; i < input.length; i++) {
      sumSq += input[i] * input[i];
    }
    const rms = Math.sqrt(sumSq / input.length);
    const rmsNorm = Math.min(1, rms * 14);
    updateVuBars(rmsNorm);

    const pcm16 = downsampleFloat32ToInt16(input, recordingSampleRate, 16000);
    recordedPcmChunks.push(pcm16);

    const chunkDur = input.length / recordingSampleRate;
    if (rms > 0.018) {
      speechDetectedInSession = true;
      silenceDurationSec = 0;
      if (!webSpeechGotResult) {
        setVoiceHudText('Слышу ваш голос... Говорите название', true, false);
      }
    } else if (speechDetectedInSession) {
      silenceDurationSec += chunkDur;
      if (silenceDurationSec >= 1.15 && (Date.now() - sessionStartTime) > 1300 && !webSpeechGotResult) {
        finalizeVoiceCaptureAndRecognize();
      }
    }

    if ((Date.now() - sessionStartTime) > 7500 && !finalizeInProgress) {
      finalizeVoiceCaptureAndRecognize();
    }
  };

  source.connect(activeProcessor);
  activeProcessor.connect(activeAudioCtx.destination);
  return true;
}

async function startNativeWindowsMicCapture(micOptionId) {
  let bridgeBase = '';
  let devId = 'winmm:0';
  if (micOptionId && micOptionId.includes('|')) {
    const parts = micOptionId.split('|');
    bridgeBase = parts[0];
    devId = parts[1] || 'winmm:0';
  } else if (micOptionId && micOptionId.startsWith('winmm:')) {
    devId = micOptionId;
    for (const b of LOCAL_BRIDGE_ORIGINS) {
      if (b) { bridgeBase = b; break; }
    }
  } else {
    for (const b of LOCAL_BRIDGE_ORIGINS) {
      if (b) { bridgeBase = b; break; }
    }
  }

  nativeListenAbort = new AbortController();
  const fakeVuInterval = setInterval(() => {
    if (!isListening) { clearInterval(fakeVuInterval); return; }
    updateVuBars(0.25 + Math.random() * 0.45);
  }, 90);

  try {
    const tryBases = bridgeBase ? [bridgeBase, ''] : LOCAL_BRIDGE_ORIGINS;
    for (const base of tryBases) {
      try {
        const res = await fetch(`${base}/api/voice/listen-native`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceId: devId, durationSec: 3.6 }),
          signal: nativeListenAbort.signal
        });
        if (!res.ok) continue;
        const data = await res.json();
        clearInterval(fakeVuInterval);
        if (!isListening) return;
        stopAllVoiceListening(false);
        if (data && data.transcript) {
          setVoiceHudText(`«${cleanVoiceTranscript(data.transcript) || data.transcript}»`, true, true);
          setTimeout(() => setVoiceHudText('', false), 800);
          processVoiceCommand(data.transcript);
          return;
        } else {
          setVoiceHudText('Речь не расслышана. Проверьте выбранный микрофон в списке ниже.', true, false);
          return;
        }
      } catch (e) {
        if (e.name === 'AbortError') {
          clearInterval(fakeVuInterval);
          return;
        }
      }
    }
    clearInterval(fakeVuInterval);
    setVoiceHudText('Выберите активный микрофон в выпадающем списке', true, false);
  } catch (_) {
    clearInterval(fakeVuInterval);
  }
}

async function finalizeVoiceCaptureAndRecognize() {
  if (finalizeInProgress) return;
  finalizeInProgress = true;

  if (webSpeechGotResult) {
    if (!handsFreeVoiceEnabled) {
      stopAllVoiceListening(true);
    } else {
      finalizeInProgress = false;
      sessionStartTime = Date.now();
    }
    return;
  }

  const chunks = recordedPcmChunks.slice();
  recordedPcmChunks = [];
  cleanupWebAudioCapture();
  try { if (recognition) recognition.abort(); } catch (_) { /* storm-monolith handled */ void _; }

  if (!chunks || chunks.length === 0) {
    stopAllVoiceListening(true);
    return;
  }

  setVoiceHudText('Распознавание речи...', true, true);
  try {
    const pcmBase64 = int16ChunksToBase64(chunks);
    const res = await fetch('/api/voice/recognize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pcmBase64, lang: 'ru-RU' })
    });
    const data = await res.json().catch(() => ({}));
    stopAllVoiceListening(false);
    if (data && data.transcript) {
      const clean = cleanVoiceTranscript(data.transcript) || data.transcript;
      const searchInput = document.getElementById('global-search-input');
      if (searchInput) searchInput.value = clean;
      setVoiceHudText(`«${clean}»`, true, true);
      setTimeout(() => setVoiceHudText('', false), 850);
      processVoiceCommand(data.transcript);
    } else {
      setVoiceHudText('Голос не распознан. Проверьте выбранный микрофон или скажите громче.', true, false);
      setTimeout(() => { if (!isListening) setVoiceHudText('', false); }, 2600);
    }
  } catch (err) {
    stopAllVoiceListening(true);
    showToast('Ошибка связи с сервером распознавания речи', 'error');
  }
}

async function restartListeningWithSelectedMic() {
  stopAllVoiceListening(false);
  await startVoiceListeningSession();
}

async function startVoiceListeningSession(skipNativeBridge = false) {
  isListening = true;
  finalizeInProgress = false;
  webSpeechGotResult = false;
  lastDispatchedQuery = '';
  updateMicButtonState(true);

  // Android TV BT Voice Remote (Kickpi KP1 / Google Certified ATV): нативный RecognizerIntent вместо WebView SpeechRecognition / winmm:0
  const androidVoiceBridge = skipNativeBridge ? null : getAndroidVoiceBridge();
  if (androidVoiceBridge) {
    ensureAndroidVoiceResultListener();
    setVoiceHudText('Говорите в микрофон ТВ-пульта...', true, false);
    if (androidVoiceTimeoutId) clearTimeout(androidVoiceTimeoutId);
    androidVoiceTimeoutId = setTimeout(() => {
      androidVoiceTimeoutId = null;
      if (isListening) {
        isListening = false;
        updateMicButtonState(false);
        setVoiceHudText('', false);
      }
    }, 15000);
    try {
      androidVoiceBridge.startVoiceSearch();
      return;
    } catch (err) {
      if (androidVoiceTimeoutId) {
        clearTimeout(androidVoiceTimeoutId);
        androidVoiceTimeoutId = null;
      }
      isListening = false;
      updateMicButtonState(false);
      setVoiceHudText('', false);
      showToast('Не удалось запустить голосовой поиск Android TV', 'warning');
      return;
    }
  }

  setVoiceHudText('Слушаю... Скажите название или команду (Принять, Отмена, Пауза)', true, false);

  await enumerateAllAvailableMicrophones(true);

  const chosen = availableMics.find(m => m.id === selectedMicId) || availableMics[0] || null;
  if (chosen && chosen.type === 'web') {
    const startedWeb = await startBrowserWebAudioCapture(chosen.rawDeviceId);
    if (startedWeb) {
      await enumerateAllAvailableMicrophones(false);
      try { if (recognition) recognition.start(); } catch (_) { /* storm-monolith handled */ void _; }
      return;
    }
  }

  // Если выбран или доступен аппаратный микрофон Windows ПК (или браузер на HTTP LAN без mediaDevices)
  const webStartedFallback = await startBrowserWebAudioCapture('');
  if (webStartedFallback) {
    await enumerateAllAvailableMicrophones(false);
    try { if (recognition) recognition.start(); } catch (_) { /* storm-monolith handled */ void _; }
    return;
  }

  await startNativeWindowsMicCapture(selectedMicId || (chosen ? chosen.id : 'winmm:0'));
}

export function startWebAudioFallbackFromNative() {
  return startVoiceListeningSession(true);
}

export function toggleVoiceListening() {
  if (isListening) {
    if (recordedPcmChunks.length > 4 && !webSpeechGotResult) {
      finalizeVoiceCaptureAndRecognize();
    } else {
      stopAllVoiceListening(true);
    }
    return;
  }
  trackClientAction('use_voice');
  startVoiceListeningSession();
}

export function speakResponse(text) {
  if (!window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ru-RU';
    utterance.rate = 1.1;
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
  } catch (_) { /* storm-monolith handled */ void _; }
}

function normalizeVoicePhrase(raw) {
  let s = String(raw || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[.,!?;:"«»'()\[\]{}\u2026\u2013\u2014\-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  s = s.replace(/^(?:пожалуйста\s+)?(?:ассистент\s+|шторм\s+|storm\s+)?(?:нажми|нажать|кликни|кликнуть|выбери|выбрать|кнопку|кнопка|скажи|сделай)\s+/i, '');
  s = s.replace(/\s+(?:пожалуйста)$/i, '');
  return s.trim();
}

function getTopVisibleOverlayForVoice() {
  if (typeof window !== 'undefined' && window.__stormTvActions && typeof window.__stormTvActions.getTopmostOpenOverlay === 'function') {
    const ov = window.__stormTvActions.getTopmostOpenOverlay();
    if (ov && ov.id !== 'storm-voice-live-hud') return ov;
  }
  const selector = [
    '#stormCookieBanner:not([hidden])',
    '.storm-ctx-menu:not([hidden])',
    '.storm-dialog-backdrop:not([hidden])',
    '#storm-update-modal.is-open',
    '.storm-cmdk-backdrop.is-open',
    '.storm-cmdk-backdrop.open',
    '.storm-modal-backdrop.is-open',
    '.storm-exit-modal-backdrop.is-open',
    '.filter-sheet-backdrop.is-open',
    '.action-sheet-backdrop.is-open',
    '#hypCmdOverlay.open',
    '#hypHotkeysOverlay.open',
    '#storm-unified-settings-modal.is-open',
    '[role="dialog"]:not([hidden])',
    '[role="alertdialog"]:not([hidden])'
  ].join(', ');
  const list = Array.from(document.querySelectorAll(selector)).filter(el => {
    if (!el || el.hidden || el.id === 'storm-voice-live-hud' || el.getAttribute('aria-hidden') === 'true') return false;
    const cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
    return el.offsetParent !== null || cs.position === 'fixed' || el.getClientRects().length > 0;
  });
  if (list.length === 0) return null;
  const outer = list.filter(el => !list.some(o => o !== el && o.contains(el)));
  const pool = outer.length > 0 ? outer : list;
  let best = pool[0];
  let bestZ = parseInt(window.getComputedStyle(best).zIndex, 10) || 0;
  for (let i = 1; i < pool.length; i++) {
    const z = parseInt(window.getComputedStyle(pool[i]).zIndex, 10) || 0;
    if (z >= bestZ) { best = pool[i]; bestZ = z; }
  }
  return best;
}

function isVoiceClickableVisible(el) {
  if (!el || el.disabled || el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
  if (el.closest && el.closest('#storm-voice-live-hud')) return false;
  const cs = window.getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || cs.pointerEvents === 'none' || cs.opacity === '0') return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function getElementVoiceLabel(el) {
  return String(
    el.getAttribute('data-voice-label') ||
    el.getAttribute('aria-label') ||
    el.textContent ||
    el.getAttribute('title') ||
    ''
  ).replace(/\s+/g, ' ').trim();
}

function levenshteinDist(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = new Array(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[n];
}

function scoreVoiceLabelMatch(phrase, label) {
  const p = normalizeVoicePhrase(phrase);
  const l = normalizeVoicePhrase(label);
  if (!p || !l) return 0;
  if (p === l) return 1.0;
  const pWords = p.split(' ').filter(Boolean);
  const lWords = l.split(' ').filter(Boolean);
  if (pWords.length > 0 && pWords.every(w => lWords.includes(w))) {
    return 0.92;
  }
  if (p.length >= 3 && (l.startsWith(p) || p.startsWith(l))) {
    return 0.86;
  }
  if (p.length >= 4 && l.length >= 4) {
    const dist = levenshteinDist(p, l);
    const maxLen = Math.max(p.length, l.length);
    const sim = 1 - dist / maxLen;
    if (sim >= 0.80) return sim;
  }
  return 0;
}

const VOICE_CLICKABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  '[role="button"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
  '.storm-btn',
  '.storm-tab-btn',
  '.storm-cookie-btn',
  '.storm-cookie-close',
  '.storm-modal-close',
  '.quick-dropdown-trigger',
  '.quick-dropdown-item',
  '.player-dropdown-trigger',
  '.player-dropdown-item',
  '.filter-chip',
  '.series-season-tab',
  '.series-episode-card',
  '.action-sheet-btn',
  '.form-factor-card',
  '.storm-settings-tab',
  '.storm-theme-card'
].join(', ');

export function matchAndClickVisibleControl(phrase, scopeRoot = null) {
  const norm = normalizeVoicePhrase(phrase);
  if (!norm || norm.length < 2) return null;
  const root = scopeRoot || getTopVisibleOverlayForVoice() || document;
  const nodes = root.querySelectorAll(VOICE_CLICKABLE_SELECTOR);
  let bestEl = null;
  let bestScore = 0;
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    if (!isVoiceClickableVisible(el)) continue;
    const candidates = [
      el.getAttribute('data-voice-label') || '',
      el.getAttribute('aria-label') || '',
      el.textContent || '',
      el.getAttribute('title') || ''
    ];
    for (let c = 0; c < candidates.length; c++) {
      const sc = scoreVoiceLabelMatch(norm, candidates[c]);
      if (sc > bestScore) {
        bestScore = sc;
        bestEl = el;
      }
    }
  }
  if (bestEl && bestScore >= 0.80) {
    try { window.focusTvElement?.(bestEl); } catch (_) { void _; }
    bestEl.click();
    const label = getElementVoiceLabel(bestEl) || norm;
    showToast(`Голос: нажато «${label.slice(0, 40)}»`, 'info');
    return { handled: true, action: 'click', target: label, score: bestScore };
  }
  return null;
}

const ACCEPT_WORDS_RE = /^(?:принять|принять все|прими|подтвердить|подтверди|согласен|согласиться|да|ок|окей|ok|okay|применить|сохранить|обновить|обновить сейчас|установить|готово|далее|продолжить|хорошо|разрешить|accept|confirm|yes|apply|save|update|continue|allow|agree)$/i;
const CANCEL_WORDS_RE = /^(?:отмена|отменить|отмени|отклонить|отказаться|нет|не сейчас|позже|пропустить|закрыть|закрой|выход|выйти|назад|вернуть|назад на шаг|только необходимые|cancel|dismiss|decline|close|back|no|later|skip|reject)$/i;

function trySemanticOverlayAction(norm) {
  const topOverlay = getTopVisibleOverlayForVoice();
  const isAccept = ACCEPT_WORDS_RE.test(norm);
  const isCancel = CANCEL_WORDS_RE.test(norm);
  if (!isAccept && !isCancel) return null;

  if (topOverlay) {
    // 1. Exact/fuzzy button label match inside topmost modal/dialog/banner
    const exactMatch = matchAndClickVisibleControl(norm, topOverlay);
    if (exactMatch) {
      return { ...exactMatch, action: isAccept ? 'accept' : 'cancel' };
    }

    if (isAccept) {
      const acceptEl = Array.from(topOverlay.querySelectorAll(
        '#storm-update-download-btn, .storm-cookie-btn.is-primary, [data-action="accept"], [data-confirm], button[type="submit"], .st-btn-primary, .storm-btn-primary, .hyp-btn-primary, button'
      )).find(el => {
        if (!isVoiceClickableVisible(el)) return false;
        if (el.id === 'storm-update-download-btn' || el.matches('.storm-cookie-btn.is-primary, [data-action="accept"], [data-confirm], button[type="submit"], .st-btn-primary, .storm-btn-primary, .hyp-btn-primary')) return true;
        return ACCEPT_WORDS_RE.test(normalizeVoicePhrase(getElementVoiceLabel(el)));
      });
      if (acceptEl) {
        try { window.focusTvElement?.(acceptEl); } catch (_) { void _; }
        acceptEl.click();
        const label = getElementVoiceLabel(acceptEl) || 'Принять';
        showToast(`Голос: «${label.slice(0, 40)}»`, 'success');
        return { handled: true, action: 'accept', target: label };
      }
    }

    if (isCancel) {
      const cancelEl = Array.from(topOverlay.querySelectorAll(
        '#storm-update-later-btn, [data-action="cancel"], [data-cancel], .storm-btn-secondary, .storm-cookie-close, .storm-modal-close, .hyp-close-btn, #filter-sheet-close-btn, button'
      )).find(el => {
        if (!isVoiceClickableVisible(el)) return false;
        if (el.id === 'storm-update-later-btn' || el.matches('[data-action="cancel"], [data-cancel], .storm-cookie-close, .storm-modal-close, .hyp-close-btn, #filter-sheet-close-btn')) return true;
        return CANCEL_WORDS_RE.test(normalizeVoicePhrase(getElementVoiceLabel(el)));
      });
      if (cancelEl) {
        try { window.focusTvElement?.(cancelEl); } catch (_) { void _; }
        cancelEl.click();
        const label = getElementVoiceLabel(cancelEl) || 'Отмена';
        showToast(`Голос: «${label.slice(0, 40)}»`, 'info');
        return { handled: true, action: 'cancel', target: label };
      }
      if (window.__stormTvActions?.closeActiveModalOrBack) {
        window.__stormTvActions.closeActiveModalOrBack();
        showToast('Голос: «Закрыть»', 'info');
        return { handled: true, action: 'cancel', target: 'closeActiveModalOrBack' };
      }
      if (typeof window.closeTopmostStormModalOnEscape === 'function' && window.closeTopmostStormModalOnEscape()) {
        showToast('Голос: «Отмена»', 'info');
        return { handled: true, action: 'cancel', target: 'escape' };
      }
    }
  } else if (isCancel) {
    const searchInput = document.getElementById('global-search-input');
    if (searchInput && searchInput.value) {
      searchInput.value = '';
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      showToast('Голос: поиск очищен', 'info');
      return { handled: true, action: 'cancel', target: 'clear-search' };
    }
    if (window.__stormTvActions?.closeActiveModalOrBack) {
      window.__stormTvActions.closeActiveModalOrBack();
      return { handled: true, action: 'cancel', target: 'back' };
    }
  }

  return null;
}

const RU_NUM_MAP = {
  'один': 1, 'одна': 1, 'одну': 1, 'первый': 1, 'первую': 1, 'первая': 1,
  'два': 2, 'две': 2, 'второй': 2, 'вторую': 2, 'вторая': 2,
  'три': 3, 'третий': 3, 'третью': 3, 'третья': 3,
  'четыре': 4, 'четвертый': 4, 'четвертую': 4,
  'пять': 5, 'пятый': 5, 'пятую': 5,
  'шесть': 6, 'семь': 7, 'восемь': 8, 'девять': 9, 'десять': 10,
  'пятнадцать': 15, 'двадцать': 20, 'тридцать': 30, 'сорок': 40, 'шестьдесят': 60
};

function parseVoiceNumber(norm) {
  const dm = norm.match(/\b(\d+)\b/);
  if (dm) return parseInt(dm[1], 10);
  const words = norm.split(' ');
  for (let i = 0; i < words.length; i++) {
    if (RU_NUM_MAP[words[i]] !== undefined) return RU_NUM_MAP[words[i]];
  }
  return null;
}

function sendPlayerPostMessage(msg) {
  const frames = document.querySelectorAll('#cinema-modal iframe, iframe');
  frames.forEach(f => {
    try { f.contentWindow?.postMessage(msg, '*'); } catch (_) { void _; }
  });
}

function trySingleVoiceCommand(rawText) {
  const norm = normalizeVoicePhrase(rawText);
  if (!norm) return null;

  // Tier 1: Modal / Dialog / Banner accept & cancel actions («Принять», «Отмена», «Позже», «Обновить», «Закрыть»...)
  const overlayRes = trySemanticOverlayAction(norm);
  if (overlayRes) return overlayRes;

  // Tier 3A: Spatial & scroll commands
  if (/^(?:вверх|выше фокус|стрелка вверх)$/i.test(norm)) {
    window.__stormTvActions?.moveFocus?.('up');
    return { handled: true, action: 'focus_up' };
  }
  if (/^(?:вниз|ниже фокус|стрелка вниз)$/i.test(norm)) {
    window.__stormTvActions?.moveFocus?.('down');
    return { handled: true, action: 'focus_down' };
  }
  if (/^(?:влево|налево|стрелка влево)$/i.test(norm)) {
    window.__stormTvActions?.moveFocus?.('left');
    return { handled: true, action: 'focus_left' };
  }
  if (/^(?:вправо|направо|стрелка вправо)$/i.test(norm)) {
    window.__stormTvActions?.moveFocus?.('right');
    return { handled: true, action: 'focus_right' };
  }
  if (/^(?:выбрать|энтер|окей нажми|клик|открыть выбранное)$/i.test(norm)) {
    window.__stormTvActions?.pressFocusedElement?.();
    return { handled: true, action: 'press_focused' };
  }
  if (/^(?:листай вниз|прокрути вниз|ниже|скролл вниз)$/i.test(norm)) {
    const ov = getTopVisibleOverlayForVoice();
    const sc = ov ? (ov.querySelector('.storm-modal-body, .storm-settings-content') || ov) : null;
    if (sc && sc.scrollHeight > sc.clientHeight) sc.scrollBy({ top: 420, behavior: 'smooth' });
    else window.scrollBy({ top: 420, behavior: 'smooth' });
    return { handled: true, action: 'scroll_down' };
  }
  if (/^(?:листай вверх|прокрути вверх|выше|скролл вверх)$/i.test(norm)) {
    const ov = getTopVisibleOverlayForVoice();
    const sc = ov ? (ov.querySelector('.storm-modal-body, .storm-settings-content') || ov) : null;
    if (sc && sc.scrollHeight > sc.clientHeight) sc.scrollBy({ top: -420, behavior: 'smooth' });
    else window.scrollBy({ top: -420, behavior: 'smooth' });
    return { handled: true, action: 'scroll_up' };
  }
  if (/^(?:наверх|в начало|в самый верх)$/i.test(norm)) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return { handled: true, action: 'scroll_top' };
  }

  // Tier 3B: Player commands (play/pause, seek, episode, season, volume, mute, fullscreen, voiceover)
  if (/^(?:пауза|стоп|останови|поставь на паузу|остановить)$/i.test(norm)) {
    const v = document.querySelector('video');
    if (v) v.pause();
    sendPlayerPostMessage({ type: 'STORM_PLAY_PAUSE', action: 'pause' });
    showToast('Голос: Пауза', 'info');
    return { handled: true, action: 'pause' };
  }
  if (/^(?:плей|играть|воспроизвести|сними с паузы|продолжи видео)$/i.test(norm)) {
    const v = document.querySelector('video');
    if (v) v.play().catch(() => {});
    sendPlayerPostMessage({ type: 'STORM_PLAY_PAUSE', action: 'play' });
    showToast('Голос: Воспроизведение', 'info');
    return { handled: true, action: 'play' };
  }
  if (/(?:вперед|перемотай вперед|промотай вперед)/i.test(norm)) {
    const n = parseVoiceNumber(norm) || 15;
    const sec = /минут/i.test(norm) ? n * 60 : n;
    window.__stormTvActions?.handlePlayerTvSeek?.(sec);
    showToast(`Голос: +${sec} сек`, 'info');
    return { handled: true, action: 'seek_forward', sec };
  }
  if (/(?:перемотай назад|промотай назад|назад на )/i.test(norm)) {
    const n = parseVoiceNumber(norm) || 15;
    const sec = /минут/i.test(norm) ? n * 60 : n;
    window.__stormTvActions?.handlePlayerTvSeek?.(-sec);
    showToast(`Голос: -${sec} сек`, 'info');
    return { handled: true, action: 'seek_back', sec };
  }
  if (/^(?:следующая серия|след серия|дальше серия|следующий эпизод)$/i.test(norm)) {
    window.__stormTvActions?.switchAdjacentPlayerEpisode?.(1);
    showToast('Голос: следующая серия', 'info');
    return { handled: true, action: 'next_episode' };
  }
  if (/^(?:предыдущая серия|пред серия|прошлая серия|предыдущий эпизод)$/i.test(norm)) {
    window.__stormTvActions?.switchAdjacentPlayerEpisode?.(-1);
    showToast('Голос: предыдущая серия', 'info');
    return { handled: true, action: 'prev_episode' };
  }
  const seasonCmd = norm.match(/(?:сезон\s+(.+)|(\d+|первый|второй|третий|четвертый|пятый)\s+сезон)/i);
  if (seasonCmd) {
    const num = parseVoiceNumber(seasonCmd[1] || seasonCmd[2] || '');
    if (num) {
      const trig = document.getElementById('quick-season-trigger');
      if (trig) trig.click();
      setTimeout(() => {
        const items = Array.from(document.querySelectorAll('#quick-season-menu .quick-dropdown-item, .series-season-tab'));
        const hit = items.find(el => new RegExp(`\\b${num}\\b`).test(el.textContent || ''));
        if (hit) hit.click();
      }, 60);
      showToast(`Голос: Сезон ${num}`, 'info');
      return { handled: true, action: 'select_season', num };
    }
  }
  const epCmd = norm.match(/(?:серия|эпизод)\s+(.+)|(\d+|первую|вторую|третью|четвертую|пятую)\s+(?:серию|серия|эпизод)/i);
  if (epCmd) {
    const num = parseVoiceNumber(epCmd[1] || epCmd[2] || '');
    if (num) {
      const trig = document.getElementById('quick-episode-trigger');
      if (trig) trig.click();
      setTimeout(() => {
        const items = Array.from(document.querySelectorAll('#quick-episode-menu .quick-dropdown-item, .series-episode-card'));
        const hit = items.find(el => new RegExp(`(?:^|\\D)${num}(?:\\D|$)`).test(el.textContent || ''));
        if (hit) hit.click();
      }, 60);
      showToast(`Голос: Серия ${num}`, 'info');
      return { handled: true, action: 'select_episode', num };
    }
  }
  if (/^(?:громче|прибавь громкость|прибавь звук|сделай громче)$/i.test(norm)) {
    window.__stormTvActions?.handlePlayerTvVolume?.(0.15);
    showToast('Голос: громче', 'info');
    return { handled: true, action: 'vol_up' };
  }
  if (/^(?:тише|убавь громкость|убавь звук|сделай тише)$/i.test(norm)) {
    window.__stormTvActions?.handlePlayerTvVolume?.(-0.15);
    showToast('Голос: тише', 'info');
    return { handled: true, action: 'vol_down' };
  }
  if (/^(?:без звука|выключи звук|мут|заглуши)$/i.test(norm)) {
    const v = document.querySelector('video');
    if (v) v.muted = true;
    sendPlayerPostMessage({ type: 'STORM_SET_MUTE', muted: true });
    showToast('Голос: звук выключен', 'info');
    return { handled: true, action: 'mute' };
  }
  if (/^(?:включи звук|верни звук)$/i.test(norm)) {
    const v = document.querySelector('video');
    if (v) v.muted = false;
    sendPlayerPostMessage({ type: 'STORM_SET_MUTE', muted: false });
    showToast('Голос: звук включен', 'info');
    return { handled: true, action: 'unmute' };
  }
  if (/^(?:полный экран|на весь экран|разверни|разверни экран)$/i.test(norm)) {
    window.__stormTvActions?.toggleFullscreen?.();
    return { handled: true, action: 'fullscreen' };
  }
  const voMatch = norm.match(/^озвучк[ауи]\s+(.+)$/i);
  if (voMatch && voMatch[1]) {
    const voQuery = normalizeVoicePhrase(voMatch[1]);
    const trig = document.getElementById('quick-voiceover-trigger');
    if (trig) trig.click();
    setTimeout(() => {
      const items = Array.from(document.querySelectorAll('#quick-voiceover-menu .quick-dropdown-item'));
      const hit = items.find(el => normalizeVoicePhrase(el.textContent).includes(voQuery));
      if (hit) hit.click();
    }, 80);
    showToast(`Голос: озвучка «${voMatch[1]}»`, 'info');
    return { handled: true, action: 'select_voiceover', query: voQuery };
  }

  // Tier 3C: Mode switches, Modals, Sections & Themes
  if (/^(?:включи\s+|открой\s+)?(?:тв режим|режим тв|телевизор)$/i.test(norm)) {
    if (typeof window.toggleTvMode === 'function') window.toggleTvMode(true);
    else {
      document.body.classList.add('tv-mode');
      window.stormOnTvModeChanged?.(true);
    }
    showToast('Включен режим Smart TV', 'info');
    return { handled: true, action: 'tv_on' };
  }
  if (/^(?:выключи тв режим|обычный режим|режим пк|десктоп)$/i.test(norm)) {
    if (typeof window.toggleTvMode === 'function') window.toggleTvMode(false);
    else {
      document.body.classList.remove('tv-mode');
      window.stormOnTvModeChanged?.(false);
    }
    showToast('Включен стандартный интерфейс', 'info');
    return { handled: true, action: 'tv_off' };
  }

  // Переключение вида каталога голосом (сетка, компактная сетка, списки, таблица)
  if (/^(?:вид\s+|режим\s+вида\s+|покажи\s+|включи\s+)?(?:таблиц[ау]|вид\s+таблиц[ау])$/i.test(norm)) {
    window.applyUnifiedCatalogLayout?.('table', { forceRender: true, userInitiated: true });
    showToast('Вид каталога: Таблица', 'info');
    return { handled: true, action: 'view_table' };
  }
  if (/^(?:вид\s+|покажи\s+|включи\s+)?(?:подробн\S*|детальн\S*)\s+список$/i.test(norm)) {
    window.applyUnifiedCatalogLayout?.('detailed-list', { forceRender: true, userInitiated: true });
    showToast('Вид каталога: Детальный список', 'info');
    return { handled: true, action: 'view_detailed_list' };
  }
  if (/^(?:вид\s+|покажи\s+|включи\s+)?компактн\S*\s+список$/i.test(norm)) {
    window.applyUnifiedCatalogLayout?.('compact-list', { forceRender: true, userInitiated: true });
    showToast('Вид каталога: Компактный список', 'info');
    return { handled: true, action: 'view_compact_list' };
  }
  if (/^(?:вид\s+|покажи\s+|включи\s+)?компактн\S*\s+сетк[ау]$/i.test(norm)) {
    window.applyUnifiedCatalogLayout?.('compact-grid', { forceRender: true, userInitiated: true });
    showToast('Вид каталога: Компактная сетка', 'info');
    return { handled: true, action: 'view_compact_grid' };
  }
  if (/^(?:вид\s+|покажи\s+|включи\s+)?крупн\S*\s+(?:сетк[ау]|карточки)$/i.test(norm)) {
    window.applyUnifiedCatalogLayout?.('grid-1', { forceRender: true, userInitiated: true });
    showToast('Вид каталога: Крупные карточки', 'info');
    return { handled: true, action: 'view_grid_large' };
  }
  if (/^(?:вид\s+|покажи\s+|включи\s+)?(?:обычн\S*\s+)?сетк[ау]$/i.test(norm)) {
    window.applyUnifiedCatalogLayout?.('grid-3', { forceRender: true, userInitiated: true });
    showToast('Вид каталога: Сетка карточек', 'info');
    return { handled: true, action: 'view_grid' };
  }
  if (/^(?:переключи(?:ть)?\s+вид|выбрать\s+вид|смени(?:ть)?\s+вид|вид\s+каталога|вид)$/i.test(norm)) {
    const tvViewBtn = document.getElementById('tv-quick-view-btn') || document.getElementById('storm-mobile-view-btn');
    if (tvViewBtn) tvViewBtn.click();
    else document.getElementById('storm-layout-picker-modal')?.classList.add('is-open');
    return { handled: true, action: 'open_view_picker' };
  }

  if (/^(?:открой\s+|покажи\s+)?настройки$/i.test(norm)) {
    const btn = document.getElementById('desktop-unified-settings-btn');
    if (btn) btn.click();
    else window.StormHyperion?.openSettings?.();
    return { handled: true, action: 'open_settings' };
  }
  if (/^(?:открой\s+|покажи\s+)?(?:профиль|аккаунт)$/i.test(norm)) {
    document.getElementById('header-profile-btn')?.click();
    return { handled: true, action: 'open_profile' };
  }
  if (/^(?:открой\s+|покажи\s+)?(?:календарь|расписание)$/i.test(norm)) {
    document.getElementById('header-calendar-btn')?.click();
    return { handled: true, action: 'open_calendar' };
  }
  if (/^(?:открой\s+|покажи\s+)?(?:кинозал|смотреть вместе|комнаты)$/i.test(norm)) {
    document.getElementById('header-rooms-btn')?.click();
    return { handled: true, action: 'open_rooms' };
  }
  if (/^(?:открой\s+|покажи\s+)?(?:советник|рекомендации)$/i.test(norm)) {
    document.getElementById('header-recommender-btn')?.click();
    return { handled: true, action: 'open_recommender' };
  }
  if (/^(?:открой\s+|покажи\s+)?фильтры$/i.test(norm)) {
    const f = document.getElementById('mobile-filter-sheet-trigger');
    if (f) f.click();
    else window.toggleFiltersCollapsible?.();
    return { handled: true, action: 'open_filters' };
  }
  if (/^(?:открой\s+|покажи\s+)?пульт$/i.test(norm)) {
    document.getElementById('header-remote-btn')?.click();
    return { handled: true, action: 'open_remote' };
  }
  if (/^(?:команды|палитра|палитра команд)$/i.test(norm)) {
    window.StormHyperion?.openCommandPalette?.();
    return { handled: true, action: 'open_cmdk' };
  }
  if (/^(?:обнови страницу|перезагрузи|перезагрузить страницу)$/i.test(norm)) {
    location.reload();
    return { handled: true, action: 'reload' };
  }
  if (/^(?:помощь|что ты умеешь|голосовые команды)$/i.test(norm)) {
    showToast('Команды: Принять, Отмена, Вверх/Вниз/Влево/Вправо, Пауза, Вперед 30 сек, Сезон 2, Серия 5, Настройки, Фильмы, Закладки', 'info');
    return { handled: true, action: 'help' };
  }

  const navMatch = norm.match(/^(?:открой\s+|перейди\s+в\s+|включи\s+раздел\s+|раздел\s+|вкладка\s+)?(новинки|фильмы|сериалы|мультфильмы|мультики|мультсериалы|аниме фильмы|аниме сериалы|аниме|закладки|мои списки|продолжить просмотр|продолжить|история|офлайн|главная|домой)$/i);
  if (navMatch) {
    const target = navMatch[1].toLowerCase();
    const input = document.getElementById('global-search-input');
    if (input) input.value = '';
    const tabMap = {
      'новинки': 'new',
      'фильмы': 'movies',
      'сериалы': 'series',
      'мультсериалы': 'cartoon-series',
      'мультфильмы': 'cartoons',
      'мультики': 'cartoons',
      'аниме фильмы': 'anime-movies',
      'аниме': 'anime-series',
      'аниме сериалы': 'anime-series',
      'закладки': 'bookmarks',
      'мои списки': 'bookmarks',
      'продолжить просмотр': 'continue',
      'продолжить': 'continue',
      'история': 'history',
      'офлайн': 'offline',
      'главная': 'home',
      'домой': 'home'
    };
    const key = tabMap[target];
    if (key) {
      if (onTabSwitchCallback) onTabSwitchCallback(key);
      else window.switchTab?.(key);
      return { handled: true, action: 'switch_tab', tab: key };
    }
  }

  if (/\bтем[ауы]\b/i.test(norm)) {
    const themes = [
      ['киберпанк', 'cyberpunk'], ['матриц', 'elemental'], ['элементал', 'elemental'],
      ['вархаммер', 'warhammer'], ['готик', 'warhammer'], ['ночн', 'night'],
      ['олед', 'night'], ['черн', 'night'], ['светл', 'day'], ['день', 'day'],
      ['аметист', 'midnight'], ['фиолетов', 'midnight'], ['полноч', 'midnight'],
      ['золот', 'fantasy'], ['фэнтези', 'fantasy'], ['темн', 'dark'], ['стандартн', 'dark']
    ];
    for (let i = 0; i < themes.length; i++) {
      if (norm.includes(themes[i][0])) {
        if (onThemeSwitchCallback) onThemeSwitchCallback(themes[i][1]);
        else window.StormHyperion?.setTheme?.(themes[i][1]);
        return { handled: true, action: 'switch_theme', theme: themes[i][1] };
      }
    }
  }

  if (/^(?:включи\s+|выбери\s+)?(?:случайный фильм|случайное видео|случайный релиз|рандом)$/i.test(norm)) {
    if (onRandomMediaCallback) onRandomMediaCallback();
    return { handled: true, action: 'random_media' };
  }

  // Tier 2: Universal visible button / interactive control matcher
  const clicked = matchAndClickVisibleControl(norm);
  if (clicked) return clicked;

  return null;
}

export function executeVoiceInput(input) {
  let alternatives = [];
  if (typeof input === 'string') {
    const s = input.trim();
    if (s) alternatives = [s];
  } else if (Array.isArray(input)) {
    alternatives = input.map(x => String(x || '').trim()).filter(Boolean);
  } else if (input && typeof input === 'object') {
    if (Array.isArray(input.results)) {
      alternatives = input.results.map(x => String(x || '').trim()).filter(Boolean);
    }
    const primary = String(input.text || input.transcript || input.query || '').trim();
    if (primary && !alternatives.includes(primary)) alternatives.unshift(primary);
  }

  if (alternatives.length === 0) return { handled: false, action: 'empty' };

  // Evaluate ALL alternatives across Tiers 1-3 BEFORE falling back to search
  for (let i = 0; i < alternatives.length; i++) {
    const res = trySingleVoiceCommand(alternatives[i]);
    if (res && res.handled) return res;
  }

  // Tier 4: Media search fallback
  const rawPrimary = alternatives[0];
  const cleanQuery = cleanVoiceTranscript(rawPrimary);
  if (cleanQuery) {
    const searchInput = document.getElementById('global-search-input');
    if (searchInput) searchInput.value = cleanQuery;
    showToast(`Голосовой поиск: «${cleanQuery}»`, 'success');
    if (onSearchCallback && cleanQuery !== lastDispatchedQuery) {
      lastDispatchedQuery = cleanQuery;
      onSearchCallback(cleanQuery);
    } else if (!onSearchCallback && searchInput) {
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    }
    return { handled: true, action: 'search', query: cleanQuery };
  }
  return { handled: false, action: 'none' };
}

function isStrictNavigationCommand(rawText) {
  const norm = normalizeVoicePhrase(rawText);
  if (!norm) return false;
  if (ACCEPT_WORDS_RE.test(norm) || CANCEL_WORDS_RE.test(norm)) return true;
  if (/^(?:вверх|вниз|влево|вправо|пауза|стоп|плей|играть|громче|тише|мут|без звука|включи звук|полный экран|настройки|профиль|календарь|кинозал|советник|фильтры|пульт|команды|помощь|выбрать|листай|прокрути|следующая серия|предыдущая серия|сезон\s+|серия\s+|озвучка\s+|переключить\s+вид|выбрать\s+вид|сменить\s+вид|вид\s+каталога|вид\s+)/i.test(norm)) return true;
  if (/^(?:таблиц[ау]|подробн\S*\s+список|детальн\S*\s+список|компактн\S*\s+список|компактн\S*\s+сетк[ау]|крупн\S*\s+(?:сетк[ау]|карточки)|(?:обычн\S*\s+)?сетк[ау]|вид)$/i.test(norm)) return true;
  return /^(?:открой\s+|перейди\s+в\s+|включи\s+|раздел\s+|вкладка\s+)?(новинки|фильмы|сериалы|мультфильмы|мультики|мультсериалы|аниме|аниме фильмы|аниме сериалы|закладки|мои списки|продолжить просмотр|продолжить|история|офлайн|главная|домой|тв режим|режим тв|обычный режим|случайный фильм|рандом)$/i.test(norm);
}

function processVoiceCommand(rawText) {
  return executeVoiceInput(rawText);
}

if (typeof window !== 'undefined') {
  window.StormVoiceControl = {
    execute: executeVoiceInput,
    matchButton: matchAndClickVisibleControl,
    start: () => startVoiceListeningSession(false),
    stop: () => stopAllVoiceListening(true),
    toggle: toggleVoiceListening,
    isListening: () => isListening,
    getCapabilities: () => {
      try {
        const br = window.StormAndroidBridge || window.StormNativeApp || window.StormAndroid || null;
        if (br && typeof br.getVoiceCapabilities === 'function') {
          return JSON.parse(br.getVoiceCapabilities());
        }
      } catch (_) { void _; }
      return {
        hasActivity: Boolean(getAndroidVoiceBridge()),
        hasWebSpeech: Boolean(window.SpeechRecognition || window.webkitSpeechRecognition),
        hasMediaDevices: Boolean(navigator.mediaDevices?.getUserMedia),
        supported: true
      };
    }
  };
}

function updateMicButtonState(active) {
  const btn = document.getElementById('voice-search-btn');
  if (btn) {
    btn.classList.toggle('is-listening', active);
    btn.title = active
      ? 'Голосовой поиск слушает (доступен выбор микрофона)... Нажмите для завершения'
      : 'Голосовой поиск и выбор микрофона';
  }
}
