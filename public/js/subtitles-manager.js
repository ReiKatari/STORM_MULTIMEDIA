/**
 * Модуль продвинутого управления субтитрами, двойными субтитрами (RU + EN)
 * и интерактивным живым словарем (STORM Subtitles Studio 2.0)
 */

import { showToast } from './auth.js?v=2.1.7';
import { stormIcon } from './storm-icons.js?v=2.1.7';

let currentVideo = null;
let parsedCues = [];
let secondaryCues = [];
let primaryCueCursor = { idx: 0 };
let secondaryCueCursor = { idx: 0 };
let subtitleOffsetSec = 0; // Сдвиг тайминга в секундах (например, +0.5 или -1.0)
let overlayElement = null;
let dictPopupElement = null;
let animationFrameId = null;
let iframeFallbackTimerId = null;
let attachedVideoElement = null;
let attachedVideoHandlers = null;
let dualSubtitlesEnabled = localStorage.getItem('storm_dual_subtitles') === 'true';
let liveDictEnabled = localStorage.getItem('storm_live_dict') !== 'false';
let autoPauseOnHover = localStorage.getItem('storm_sub_autopause') !== 'false';
let wasPlayingBeforeHover = false;

const DICT_CLOSE_ICON_SVG = '<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="close" data-storm-pack="sculpted_toy_hd" width="14" height="14" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="var(--ico-rose, #fb7185)" fill-opacity="0.22"/><path d="M7.2 7.2l9.6 9.6M16.8 7.2l-9.6 9.6" stroke="var(--ico-rose, #fb7185)" stroke-width="3" stroke-linecap="round"/><path d="M7.2 7.2l9.6 9.6" stroke="var(--ico-amber, #fbbf24)" stroke-opacity="0.5" stroke-width="1.1" stroke-linecap="round"/></svg>';

let subtitleStyle = {
  fontSize: parseInt(localStorage.getItem('storm_sub_size') || '22', 10),
  color: localStorage.getItem('storm_sub_color') || '#ffffff',
  bgOpacity: parseFloat(localStorage.getItem('storm_sub_bg') || '0.65'),
  bottomOffset: parseInt(localStorage.getItem('storm_sub_bottom') || '45', 10)
};

function formatSubtitleOffsetLabel(sec) {
  const num = Number(sec) || 0;
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(1)}с`;
}

function postIframePlaybackCommand(action) {
  const norm = action === 'pause' ? 'pause' : 'play';
  const upper = norm.toUpperCase();
  const iframes = document.querySelectorAll('.cinema-player-iframe, #cinema-player-wrapper iframe');
  const wtMsg = { type: 'STORM_WT_CMD', action: norm };
  const directMsg = { type: upper, action: norm, event: norm };
  const wtJson = JSON.stringify(wtMsg);
  const directJson = JSON.stringify(directMsg);
  iframes.forEach(iframe => {
    try {
      if (iframe && iframe.contentWindow) {
        iframe.contentWindow.postMessage(wtMsg, '*');
        iframe.contentWindow.postMessage(wtJson, '*');
        iframe.contentWindow.postMessage(directMsg, '*');
        iframe.contentWindow.postMessage(directJson, '*');
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  });
}

function findActiveCueFast(cues, time, cursorObj) {
  const n = cues ? cues.length : 0;
  if (n === 0) return null;

  let idx = cursorObj && Number.isInteger(cursorObj.idx) ? cursorObj.idx : 0;
  if (idx < 0) idx = 0;
  if (idx >= n) idx = n - 1;

  // O(1) fast path: still inside current cue
  const cur = cues[idx];
  if (time >= cur.start && time <= cur.end) {
    return cur;
  }

  // O(1) sequential forward step (normal playback)
  if (time > cur.end) {
    if (idx + 1 < n) {
      const next = cues[idx + 1];
      if (time < next.start) {
        return null;
      }
      if (time >= next.start && time <= next.end) {
        if (cursorObj) cursorObj.idx = idx + 1;
        return next;
      }
      if (idx + 2 < n) {
        const next2 = cues[idx + 2];
        if (time >= next2.start && time <= next2.end) {
          if (cursorObj) cursorObj.idx = idx + 2;
          return next2;
        }
      }
    } else {
      return null;
    }
  }

  // O(log N) binary search fallback (seek forward/backward)
  let lo = 0;
  let hi = n - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (cues[mid].start <= time) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (best < 0) {
    if (cursorObj) cursorObj.idx = 0;
    return null;
  }

  if (cursorObj) cursorObj.idx = best;
  if (time <= cues[best].end) {
    return cues[best];
  }

  // Check small backward window in case of overlapping multi-speaker cues
  for (let back = best - 1; back >= Math.max(0, best - 4); back--) {
    if (time >= cues[back].start && time <= cues[back].end) {
      if (cursorObj) cursorObj.idx = back;
      return cues[back];
    }
  }
  return null;
}

function ensureDictPopupElement(targetContainer = null) {
  if (dictPopupElement && dictPopupElement.isConnected) return dictPopupElement;
  const container = targetContainer
    || document.querySelector('.player-video-box')
    || document.getElementById('cinema-player-wrapper')
    || document.body;
  if (!container) return null;

  if (!dictPopupElement) {
    dictPopupElement = document.createElement('div');
    dictPopupElement.className = 'storm-sub-dict-popup';
  }
  dictPopupElement.style.cssText = `
    position: absolute;
    bottom: ${subtitleStyle.bottomOffset + 64}px;
    left: 50%;
    transform: translateX(-50%);
    background: var(--hyp-surf, rgba(10, 14, 24, 0.96));
    border: 1px solid var(--accent, #00d2ff);
    border-radius: 12px;
    padding: 12px 16px;
    color: var(--hyp-fg, var(--text-primary));
    z-index: 60;
    min-width: 260px;
    max-width: 420px;
    box-shadow: var(--hyp-shadow, 0 12px 32px rgba(0, 0, 0, 0.45));
    backdrop-filter: blur(12px);
    display: none;
    pointer-events: auto;
    font-size: 13px;
    line-height: 1.45;
  `;
  container.appendChild(dictPopupElement);
  return dictPopupElement;
}

export function initSubtitlesManager(videoElement, playerContainer) {
  detachSubtitleVideoListeners();
  stopSubtitleRenderLoop();

  currentVideo = videoElement;
  parsedCues = [];
  secondaryCues = [];
  primaryCueCursor.idx = 0;
  secondaryCueCursor.idx = 0;
  subtitleOffsetSec = 0;
  lastRenderedPrimaryText = '';
  lastRenderedSecondaryText = '';

  if (overlayElement) {
    overlayElement.remove();
  }
  if (dictPopupElement) {
    dictPopupElement.remove();
    dictPopupElement = null;
  }

  overlayElement = document.createElement('div');
  overlayElement.className = 'storm-custom-subtitles-overlay';
  applyOverlayStyles();
  playerContainer.appendChild(overlayElement);

  ensureDictPopupElement(playerContainer);

  attachSubtitleVideoListeners(currentVideo);
  syncSubtitleScheduler();
}

function applyOverlayStyles() {
  if (!overlayElement) return;
  overlayElement.style.cssText = `
    position: absolute;
    bottom: ${subtitleStyle.bottomOffset}px;
    left: 50%;
    transform: translateX(-50%);
    max-width: 86%;
    text-align: center;
    font-size: ${subtitleStyle.fontSize}px;
    font-weight: 700;
    color: ${subtitleStyle.color};
    background: rgba(0, 0, 0, ${subtitleStyle.bgOpacity});
    padding: 6px 16px;
    border-radius: 8px;
    pointer-events: ${liveDictEnabled ? 'auto' : 'none'};
    z-index: 35;
    text-shadow: 0 2px 4px rgba(0,0,0,0.9);
    display: none;
    line-height: 1.4;
    transition: bottom 0.2s ease;
  `;
}

function tokenizeCueHtml(text, isSecondary = false) {
  if (!liveDictEnabled) return text;
  const clean = String(text || '').replace(/<[^>]+>/g, '');
  return clean.split(/(\s+)/).map(part => {
    if (/^\s+$/.test(part)) return part;
    const rawW = part.replace(/[^\p{L}\p{N}\-']/gu, '');
    if (rawW.length < 2) return part;
    return `<span class="storm-sub-word" data-word="${rawW.replace(/"/g, '&quot;')}" style="cursor:pointer;border-bottom:1px dotted ${isSecondary ? 'rgba(56,189,248,0.6)' : 'rgba(255,255,255,0.4)'};padding:0 1px;border-radius:3px;transition:background 0.15s;">${part}</span>`;
  }).join('');
}

async function showWordTranslationPopup(word, contextSentence) {
  const popup = ensureDictPopupElement();
  if (!popup) return;
  popup.style.display = 'block';
  popup.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
      <strong style="color:var(--accent,#00d2ff);font-size:15px;display:inline-flex;align-items:center;gap:6px;">${stormIcon('book', 15)} ${word}</strong>
      <button type="button" id="storm-dict-close-btn" aria-label="Закрыть" style="background:none;border:none;color:var(--text-muted,#94a3b8);cursor:pointer;display:inline-flex;align-items:center;">${stormIcon('close', 14)}</button>
    </div>
    <div style="color:var(--text-muted,#94a3b8);font-size:12px;display:inline-flex;align-items:center;gap:6px;">${stormIcon('hourglass', 13)} Перевод слова в контексте сцены...</div>
  `;
  const closePopup = () => {
    popup.style.display = 'none';
    if (autoPauseOnHover && wasPlayingBeforeHover) {
      wasPlayingBeforeHover = false;
      if (currentVideo && currentVideo.paused) {
        currentVideo.play().catch(() => {});
      } else if (!currentVideo) {
        postIframePlaybackCommand('play');
      }
    }
  };
  const closeBtn = popup.querySelector('#storm-dict-close-btn');
  if (closeBtn) closeBtn.onclick = closePopup;

  try {
    const res = await fetch(`/api/subtitles/translate-word?word=${encodeURIComponent(word)}&context=${encodeURIComponent(contextSentence || '')}`);
    const data = await res.json();
    if (!data || !data.success) throw new Error('Не удалось перевести');

    popup.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
        <div style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <strong style="color:var(--accent,#00d2ff);font-size:15px;display:inline-flex;align-items:center;gap:6px;">${stormIcon('book', 15)} ${data.word}</strong>
          <span style="font-size:11px;color:var(--text-muted,#94a3b8);">${data.partOfSpeech || ''}</span>
        </div>
        <button type="button" id="storm-dict-close-btn" aria-label="Закрыть" style="background:none;border:none;color:var(--text-muted,#94a3b8);cursor:pointer;display:inline-flex;align-items:center;">${stormIcon('close', 14)}</button>
      </div>
      <div style="font-size:14px;font-weight:700;color:#10b981;margin-bottom:6px;">${data.translation}</div>
      ${data.contextTranslation ? `<div style="font-size:11.5px;color:var(--hyp-fg,var(--text-primary));background:var(--hyp-surf-2,var(--bg-tertiary));border:1px solid var(--hyp-border,var(--border-subtle));padding:6px 8px;border-radius:6px;margin-bottom:6px;display:flex;align-items:flex-start;gap:6px;"><span style="flex-shrink:0;margin-top:1px;">${stormIcon('chat', 13)}</span> <i>${data.contextTranslation}</i></div>` : ''}
      ${data.example ? `<div style="font-size:11px;color:var(--text-muted,#94a3b8);display:flex;align-items:flex-start;gap:5px;"><span style="flex-shrink:0;margin-top:1px;">${stormIcon('lightbulb', 13)}</span> <span>${data.example}</span></div>` : ''}
      <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:8px;">
        <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="storm-dict-speak-btn" style="padding:3px 8px;font-size:11px;display:inline-flex;align-items:center;gap:5px;">${stormIcon('volume', 13)} Произношение</button>
        <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="storm-dict-save-btn" style="padding:3px 8px;font-size:11px;display:inline-flex;align-items:center;gap:5px;">${stormIcon('star', 13)} В словарь</button>
      </div>
    `;
    const cBtn = popup.querySelector('#storm-dict-close-btn');
    if (cBtn) cBtn.onclick = closePopup;

    const speakBtn = popup.querySelector('#storm-dict-speak-btn');
    if (speakBtn && 'speechSynthesis' in window) {
      speakBtn.onclick = () => {
        const u = new SpeechSynthesisUtterance(data.cleanWord || word);
        u.lang = /[а-яё]/i.test(word) ? 'ru-RU' : 'en-US';
        window.speechSynthesis.speak(u);
      };
    }

    const saveBtn = popup.querySelector('#storm-dict-save-btn');
    if (saveBtn) {
      saveBtn.onclick = () => {
        try {
          const saved = JSON.parse(localStorage.getItem('storm_saved_vocab') || '[]');
          saved.unshift({ word: data.word, translation: data.translation, date: new Date().toLocaleDateString('ru-RU') });
          localStorage.setItem('storm_saved_vocab', JSON.stringify(saved.slice(0, 200)));
          showToast(`Слово «${data.word}» сохранено в личный словарь`, 'success');
        } catch (_) { /* storm-monolith handled */ void _; }
      };
    }
  } catch (err) {
    popup.innerHTML = `<div style="color:#f87171;font-size:12px;">Ошибка перевода: ${err.message}</div>`;
  }
}

let lastRenderedPrimaryText = '';
let lastRenderedSecondaryText = '';

function hasLoadedSubtitleCues() {
  return parsedCues.length > 0 || (dualSubtitlesEnabled && secondaryCues.length > 0);
}

function stopSubtitleRenderLoop() {
  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
  if (iframeFallbackTimerId) {
    clearInterval(iframeFallbackTimerId);
    iframeFallbackTimerId = null;
  }
}

function detachSubtitleVideoListeners() {
  if (attachedVideoElement && attachedVideoHandlers) {
    attachedVideoElement.removeEventListener('timeupdate', attachedVideoHandlers.onTimeUpdate);
    attachedVideoElement.removeEventListener('seeked', attachedVideoHandlers.onSeeked);
    attachedVideoElement.removeEventListener('play', attachedVideoHandlers.onPlay);
    attachedVideoElement.removeEventListener('playing', attachedVideoHandlers.onPlay);
    attachedVideoElement.removeEventListener('pause', attachedVideoHandlers.onPause);
    attachedVideoElement.removeEventListener('ended', attachedVideoHandlers.onPause);
  }
  attachedVideoElement = null;
  attachedVideoHandlers = null;
}

function attachSubtitleVideoListeners(videoEl) {
  detachSubtitleVideoListeners();
  if (!videoEl || typeof videoEl.addEventListener !== 'function') return;

  const onTimeUpdate = () => {
    if (!hasLoadedSubtitleCues()) return;
    renderSubtitleCueAtCurrentTime();
  };
  const onSeeked = () => {
    if (!hasLoadedSubtitleCues()) return;
    renderSubtitleCueAtCurrentTime();
  };
  const onPlay = () => {
    if (!hasLoadedSubtitleCues()) return;
    renderSubtitleCueAtCurrentTime();
  };
  const onPause = () => {
    stopSubtitleRenderLoop();
    if (hasLoadedSubtitleCues()) {
      renderSubtitleCueAtCurrentTime();
    }
  };

  videoEl.addEventListener('timeupdate', onTimeUpdate);
  videoEl.addEventListener('seeked', onSeeked);
  videoEl.addEventListener('play', onPlay);
  videoEl.addEventListener('playing', onPlay);
  videoEl.addEventListener('pause', onPause);
  videoEl.addEventListener('ended', onPause);

  attachedVideoElement = videoEl;
  attachedVideoHandlers = { onTimeUpdate, onSeeked, onPlay, onPause };
}

function renderSubtitleCueAtCurrentTime() {
  if (!hasLoadedSubtitleCues()) {
    if (overlayElement) overlayElement.style.display = 'none';
    lastRenderedPrimaryText = '';
    lastRenderedSecondaryText = '';
    return;
  }

  if (!overlayElement || !overlayElement.isConnected) {
    const box = document.querySelector('.player-video-box') || document.getElementById('cinema-player-wrapper');
    if (box) {
      overlayElement = document.createElement('div');
      overlayElement.className = 'storm-custom-subtitles-overlay';
      applyOverlayStyles();
      box.appendChild(overlayElement);
    }
  }
  if (!overlayElement) return;

  const rawTime = currentVideo ? currentVideo.currentTime : (Number(window.currentWatchProgressSec) || 0);
  const adjustedTime = rawTime - subtitleOffsetSec;
  const activePrimary = findActiveCueFast(parsedCues, adjustedTime, primaryCueCursor);
  const activeSecondary = dualSubtitlesEnabled
    ? findActiveCueFast(secondaryCues, adjustedTime, secondaryCueCursor)
    : null;

  const pText = activePrimary ? activePrimary.text : '';
  const sText = activeSecondary ? activeSecondary.text : '';

  if (pText || sText) {
    overlayElement.style.display = 'block';
    if (pText !== lastRenderedPrimaryText || sText !== lastRenderedSecondaryText) {
      lastRenderedPrimaryText = pText;
      lastRenderedSecondaryText = sText;
      let html = '';
      if (pText) {
        html += `<div class="storm-sub-line-primary">${tokenizeCueHtml(pText, false)}</div>`;
      }
      if (sText) {
        html += `<div class="storm-sub-line-secondary" style="font-size:${Math.max(13, Math.round(subtitleStyle.fontSize * 0.78))}px;color:#38bdf8;margin-top:4px;font-weight:600;">${tokenizeCueHtml(sText, true)}</div>`;
      }
      overlayElement.innerHTML = html;

      if (liveDictEnabled) {
        overlayElement.querySelectorAll('.storm-sub-word').forEach(span => {
          span.onmouseenter = () => {
            span.style.background = 'rgba(0, 210, 255, 0.28)';
            if (autoPauseOnHover) {
              if (currentVideo) {
                if (!currentVideo.paused) {
                  wasPlayingBeforeHover = true;
                  currentVideo.pause();
                }
              } else if (!wasPlayingBeforeHover) {
                wasPlayingBeforeHover = true;
                postIframePlaybackCommand('pause');
              }
            }
          };
          span.onmouseleave = () => {
            span.style.background = 'transparent';
          };
          span.onclick = (e) => {
            e.stopPropagation();
            const w = span.dataset.word;
            const ctx = (sText || pText || '').replace(/<[^>]+>/g, '');
            showWordTranslationPopup(w, ctx);
          };
        });

        overlayElement.onmouseleave = () => {
          if (autoPauseOnHover && wasPlayingBeforeHover && (!dictPopupElement || dictPopupElement.style.display === 'none')) {
            wasPlayingBeforeHover = false;
            if (currentVideo) {
              if (currentVideo.paused) {
                currentVideo.play().catch(() => {});
              }
            } else {
              postIframePlaybackCommand('play');
            }
          }
        };
      }
    }
  } else {
    overlayElement.style.display = 'none';
    lastRenderedPrimaryText = '';
    lastRenderedSecondaryText = '';
  }
}

function syncSubtitleScheduler() {
  stopSubtitleRenderLoop();

  // Без загруженных субтитров или при паузе видео не запускаем никаких фоновых циклов (P1-202)
  if (parsedCues.length === 0 && secondaryCues.length === 0) {
    if (overlayElement) overlayElement.style.display = 'none';
    lastRenderedPrimaryText = '';
    lastRenderedSecondaryText = '';
    return;
  }

  renderSubtitleCueAtCurrentTime();

  // Для нативного <video> обновления полностью событийные (timeupdate / seeked / play)
  if (currentVideo) {
    if (attachedVideoElement !== currentVideo) {
      attachSubtitleVideoListeners(currentVideo);
    }
    return;
  }

  // Резервный низкочастотный таймер (4 Гц) только для iframe-плееров с активными внешними субтитрами
  iframeFallbackTimerId = setInterval(() => {
    if ((parsedCues.length === 0 && secondaryCues.length === 0) || !document.body.classList.contains('cinema-open')) {
      stopSubtitleRenderLoop();
      return;
    }
    renderSubtitleCueAtCurrentTime();
  }, 250);
}

function startSubtitleRenderLoop() {
  syncSubtitleScheduler();
}

/**
 * Парсинг локальных и внешних файлов .srt, .vtt и .ass
 */
export function loadExternalSubtitleFile(file, isSecondary = false) {
  if (!file) return;
  const reader = new FileReader();
  const ext = file.name.split('.').pop().toLowerCase();

  reader.onload = (e) => {
    const content = e.target.result;
    let cues = [];
    if (ext === 'ass' || ext === 'ssa') {
      cues = parseAssContent(content);
    } else {
      cues = parseSrtOrVtt(content);
    }
    if (isSecondary) {
      secondaryCues = cues;
      secondaryCueCursor.idx = 0;
      dualSubtitlesEnabled = true;
      localStorage.setItem('storm_dual_subtitles', 'true');
      showToast(`Вторая дорожка субтитров загружена (${cues.length} фраз)`, 'success');
    } else {
      parsedCues = cues;
      primaryCueCursor.idx = 0;
      showToast(`Субтитры «${file.name}» загружены (${cues.length} фраз)`, 'success');
    }
    syncSubtitleScheduler();
  };

  reader.readAsText(file, 'utf-8');
}

export async function loadSubtitleFromUrl(url, label = 'Субтитры', isSecondary = false) {
  if (!url) return;
  try {
    const proxyUrl = url.startsWith('/api/') ? url : `/api/player/lift-subtitle.vtt?url=${encodeURIComponent(url)}`;
    const res = await fetch(proxyUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const cues = parseSrtOrVtt(text);
    if (isSecondary) {
      secondaryCues = cues;
      secondaryCueCursor.idx = 0;
      dualSubtitlesEnabled = true;
      localStorage.setItem('storm_dual_subtitles', 'true');
      showToast(`Вторая дорожка «${label}» подключена (${cues.length} фраз)`, 'success');
    } else {
      parsedCues = cues;
      primaryCueCursor.idx = 0;
      showToast(`Субтитры «${label}» подключены (${cues.length} фраз)`, 'success');
    }
    syncSubtitleScheduler();
  } catch (err) {
    showToast(`Не удалось загрузить субтитры: ${err.message}`, 'warning');
  }
}

function parseSrtOrVtt(text) {
  const cues = [];
  const blocks = text.replace(/\r\n/g, '\n').split('\n\n');

  for (const block of blocks) {
    const lines = block.trim().split('\n');
    if (lines.length < 2) continue;

    let timeLineIdx = lines.findIndex(l => l.includes('-->'));
    if (timeLineIdx === -1) continue;

    const timeParts = lines[timeLineIdx].split('-->');
    const start = parseTimecode(timeParts[0].trim());
    const end = parseTimecode(timeParts[1].trim().split(' ')[0]);
    const cueText = lines.slice(timeLineIdx + 1).join('<br>').replace(/\{.*?\}/g, '');

    if (!isNaN(start) && !isNaN(end)) {
      cues.push({ start, end, text: cueText });
    }
  }
  cues.sort((a, b) => a.start - b.start);
  return cues;
}

function parseAssContent(text) {
  const cues = [];
  const lines = text.replace(/\r\n/g, '\n').split('\n');

  for (const line of lines) {
    if (line.startsWith('Dialogue:')) {
      const parts = line.substring(9).split(',');
      if (parts.length >= 10) {
        const start = parseTimecode(parts[1].trim());
        const end = parseTimecode(parts[2].trim());
        const rawText = parts.slice(9).join(',')
          .replace(/\{.*?\}/g, '')
          .replace(/\\N/gi, '<br>')
          .trim();

        if (!isNaN(start) && !isNaN(end) && rawText) {
          cues.push({ start, end, text: rawText });
        }
      }
    }
  }
  cues.sort((a, b) => a.start - b.start);
  return cues;
}

function parseTimecode(str) {
  const clean = str.replace(',', '.');
  const parts = clean.split(':').map(Number);
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  } else if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return 0;
}

/**
 * Сдвиг синхронизации субтитров (+0.5с / -0.5с)
 */
export function adjustSubtitleOffset(deltaSeconds) {
  subtitleOffsetSec = Math.round((subtitleOffsetSec + deltaSeconds) * 10) / 10;
  const sign = subtitleOffsetSec > 0 ? '+' : '';
  showToast(`Сдвиг субтитров: ${sign}${subtitleOffsetSec} сек.`, 'info');
  renderSubtitleCueAtCurrentTime();
  return subtitleOffsetSec;
}

export function updateSubtitleStyle(newStyle) {
  subtitleStyle = { ...subtitleStyle, ...newStyle };
  if (newStyle.fontSize) localStorage.setItem('storm_sub_size', String(subtitleStyle.fontSize));
  if (newStyle.color) localStorage.setItem('storm_sub_color', subtitleStyle.color);
  if (newStyle.bgOpacity !== undefined) localStorage.setItem('storm_sub_bg', String(subtitleStyle.bgOpacity));
  applyOverlayStyles();
}

export function renderSubtitlesControls(container) {
  if (!container) return;

  const savedVocab = (() => {
    try { return JSON.parse(localStorage.getItem('storm_saved_vocab') || '[]'); } catch { return []; }
  })();

  container.innerHTML = `
    <div class="subtitles-studio-panel" style="background: var(--bg-tertiary); padding: 14px; border-radius: 12px; border: 1px solid var(--border-color); margin-top: 8px; display: flex; flex-direction: column; gap: 12px;">
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
        <span style="font-weight: 800; font-size: 13.5px; display: inline-flex; align-items: center; gap: 6px;">${stormIcon('chat', 15)} Студия субтитров 2.0 (Двойные субтитры RU + EN и Живой словарь)</span>
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <label class="storm-btn storm-btn-primary storm-btn-sm" style="cursor: pointer; margin: 0; display: inline-flex; align-items: center; gap: 6px;">
            ${stormIcon('folder', 14)} Основная дорожка (.srt / .vtt / .ass)
            <input type="file" id="ext-sub-file-input" accept=".srt,.vtt,.ass,.ssa" style="display: none;">
          </label>
          <label class="storm-btn storm-btn-secondary storm-btn-sm" style="cursor: pointer; margin: 0; border-color: rgba(56,189,248,0.45); display: inline-flex; align-items: center; gap: 6px;">
            ${stormIcon('globe', 14)} Вторая дорожка (Dual EN / Оригинал)
            <input type="file" id="ext-sub-secondary-input" accept=".srt,.vtt,.ass,.ssa" style="display: none;">
          </label>
        </div>
      </div>

      <!-- Тумблеры Dual Subtitles и Live Dictionary -->
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 8px; background: var(--hyp-surf-2, var(--bg-tertiary)); padding: 10px 12px; border-radius: 10px; border: 1px solid var(--hyp-border, var(--border-subtle)); color: var(--hyp-fg, var(--text-primary));">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;font-weight:700;color:var(--hyp-fg, var(--text-primary));">
          <input type="checkbox" id="toggle-dual-subs" ${dualSubtitlesEnabled ? 'checked' : ''}>
          <span style="display:inline-flex;align-items:center;gap:5px;">${stormIcon('globe', 14)} Двойные субтитры (RU + EN)</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;font-weight:700;color:var(--hyp-fg, var(--text-primary));">
          <input type="checkbox" id="toggle-live-dict" ${liveDictEnabled ? 'checked' : ''}>
          <span style="display:inline-flex;align-items:center;gap:5px;">${stormIcon('book', 14)} Живой перевод слов по клику</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;font-weight:700;color:var(--hyp-fg, var(--text-primary));">
          <input type="checkbox" id="toggle-sub-autopause" ${autoPauseOnHover ? 'checked' : ''}>
          <span style="display:inline-flex;align-items:center;gap:5px;">${stormIcon('pause', 14)} Авто-пауза при наведении</span>
        </label>
      </div>

      <!-- Сдвиг тайминга и стиль -->
      <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap; justify-content: space-between; color: var(--hyp-fg, var(--text-primary));">
        <div style="display: flex; gap: 6px; align-items: center;">
          <span style="font-size: 12px; color: var(--text-secondary);">Синхронизация:</span>
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="sub-delay-minus">-0.5с</button>
          <span id="sub-offset-val" style="font-size: 12px; font-weight: 800; min-width: 48px; text-align: center; color: var(--hyp-fg, var(--text-primary));">${formatSubtitleOffsetLabel(subtitleOffsetSec)}</span>
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="sub-delay-plus">+0.5с</button>
        </div>

        <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
          <span style="font-size: 12px; color: var(--text-secondary);">Размер:</span>
          <input type="range" id="sub-size-slider" min="16" max="38" value="${subtitleStyle.fontSize}" style="width: 90px;">
          <span style="font-size: 12px; color: var(--text-secondary);">Цвет:</span>
          <input type="color" id="sub-color-picker" value="${subtitleStyle.color}" style="width: 28px; height: 26px; border: none; background: none; cursor: pointer;">
        </div>
      </div>

      ${savedVocab.length > 0 ? `
        <div style="border-top: 1px solid var(--border-subtle); padding-top: 10px;">
          <div style="font-size: 11.5px; font-weight: 800; color: var(--accent); margin-bottom: 6px; display: inline-flex; align-items: center; gap: 5px;">${stormIcon('star', 13)} Сохраненные слова из фильмов (${savedVocab.length}):</div>
          <div style="display: flex; flex-wrap: wrap; gap: 6px; max-height: 90px; overflow-y: auto;">
            ${savedVocab.slice(0, 20).map(v => `
              <span style="font-size: 11px; background: rgba(0,210,255,0.1); border: 1px solid rgba(0,210,255,0.25); padding: 3px 8px; border-radius: 6px;">
                <b>${v.word}</b> - ${v.translation}
              </span>
            `).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;

  const fileInput = container.querySelector('#ext-sub-file-input');
  if (fileInput) {
    fileInput.onchange = (e) => {
      if (e.target.files[0]) loadExternalSubtitleFile(e.target.files[0], false);
    };
  }

  const secInput = container.querySelector('#ext-sub-secondary-input');
  if (secInput) {
    secInput.onchange = (e) => {
      if (e.target.files[0]) loadExternalSubtitleFile(e.target.files[0], true);
    };
  }

  const dualToggle = container.querySelector('#toggle-dual-subs');
  if (dualToggle) {
    dualToggle.onchange = (e) => {
      dualSubtitlesEnabled = e.target.checked;
      localStorage.setItem('storm_dual_subtitles', dualSubtitlesEnabled ? 'true' : 'false');
      lastRenderedPrimaryText = '';
      lastRenderedSecondaryText = '';
      syncSubtitleScheduler();
      showToast(`Двойные субтитры: ${dualSubtitlesEnabled ? 'Включены' : 'Выключены'}`, 'info');
    };
  }

  const dictToggle = container.querySelector('#toggle-live-dict');
  if (dictToggle) {
    dictToggle.onchange = (e) => {
      liveDictEnabled = e.target.checked;
      localStorage.setItem('storm_live_dict', liveDictEnabled ? 'true' : 'false');
      applyOverlayStyles();
      lastRenderedPrimaryText = '';
      renderSubtitleCueAtCurrentTime();
      showToast(`Живой словарь по клику: ${liveDictEnabled ? 'Включен' : 'Выключен'}`, 'info');
    };
  }

  const pauseToggle = container.querySelector('#toggle-sub-autopause');
  if (pauseToggle) {
    pauseToggle.onchange = (e) => {
      autoPauseOnHover = e.target.checked;
      localStorage.setItem('storm_sub_autopause', autoPauseOnHover ? 'true' : 'false');
    };
  }

  const minusBtn = container.querySelector('#sub-delay-minus');
  const plusBtn = container.querySelector('#sub-delay-plus');
  const offsetVal = container.querySelector('#sub-offset-val');

  if (minusBtn && offsetVal) {
    minusBtn.onclick = () => {
      const val = adjustSubtitleOffset(-0.5);
      offsetVal.textContent = formatSubtitleOffsetLabel(val);
    };
  }

  if (plusBtn && offsetVal) {
    plusBtn.onclick = () => {
      const val = adjustSubtitleOffset(0.5);
      offsetVal.textContent = formatSubtitleOffsetLabel(val);
    };
  }

  const sizeSlider = container.querySelector('#sub-size-slider');
  if (sizeSlider) {
    sizeSlider.oninput = (e) => {
      updateSubtitleStyle({ fontSize: parseInt(e.target.value, 10) });
    };
  }

  const colorPicker = container.querySelector('#sub-color-picker');
  if (colorPicker) {
    colorPicker.oninput = (e) => {
      updateSubtitleStyle({ color: e.target.value });
    };
  }
}

export function getActiveSubtitleText() {
  try {
    if (currentVideo && Array.isArray(parsedCues) && parsedCues.length > 0) {
      const t = (currentVideo.currentTime || 0) - subtitleOffsetSec;
      const cue = findActiveCueFast(parsedCues, t, primaryCueCursor);
      if (cue && cue.text) return String(cue.text).replace(/<[^>]+>/g, '').trim();
    }
    if (currentVideo && currentVideo.textTracks) {
      for (let i = 0; i < currentVideo.textTracks.length; i++) {
        const tr = currentVideo.textTracks[i];
        if (tr.mode === 'showing' && tr.activeCues && tr.activeCues.length > 0) {
          const txt = Array.from(tr.activeCues).map(c => c.text || '').join(' ').replace(/<[^>]+>/g, '').trim();
          if (txt) return txt;
        }
      }
    }
    if (typeof lastRenderedPrimaryText === 'string' && lastRenderedPrimaryText.trim()) {
      return lastRenderedPrimaryText.replace(/<[^>]+>/g, '').trim();
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return '';
}
