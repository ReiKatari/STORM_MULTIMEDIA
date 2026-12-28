const _stormCalMemoryCache = new Map();
/* ==========================================================================
   STORM MULTIMEDIA - КАЛЕНДАРЬ РЕЛИЗОВ И РАСПИСАНИЕ СЕРИЙ
   Актуальное расписание выхода эпизодов и премьер
   с переключением недель, фильтрами, реальными обложками и студиями
   ========================================================================== */

import { showToast } from './auth.js?v=1.9.0';
const openPlayerModal = (...args) => (typeof window !== 'undefined' && window.openPlayerModal ? window.openPlayerModal(...args) : console.warn('Player modal not ready'));
import { DEFAULT_CURRENT_WEEK, DEFAULT_NEXT_WEEK } from './release-calendar-data.js?v=1.9.0';

let selectedWeek = 'current'; // 'current' | 'next'
let selectedDay = new Date().getDay(); // 0=ВС, 1=ПН, 2=ВТ...
let activeCategoryFilter = 'all'; // 'all' | 'series' | 'anime' | 'movies'
let activeSourceFilter = 'all'; // 'all' | 'lostfilm' | 'anilibria' | 'shikimori' | 'tmdb' | 'tvmaze'
let currentViewMode = 'list'; // 'list' | 'epg'

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function openLiveTvEpgModal() {
  currentViewMode = 'epg';
  openReleaseCalendarModal();
}

export const POSTER_FALLBACK_SVG = 'assets/favicon.svg';

export function unwrapPosterUrl(url) {
  if (!url) return '';
  if (url.includes('/api/media/image-proxy?')) {
    try {
      const q = url.split('?')[1];
      const params = new URLSearchParams(q);
      const target = params.get('url');
      if (target) return target;
    } catch (_) {}
  }
  return url;
}

const CAL_PROTECTED_TITLES = [
  'кайдзю номер 8', 'кайдзю №8', 'кайдзю № 8', 'kaiju no. 8', 'kaiju no 8',
  'моб психо 100', 'mob psycho 100',
  '86', 'восемьдесят шесть', 'eighty six', 'eighty-six',
  'ранма 1/2', 'ранма ½', 'ranma 1/2', 'ranma ½', '9-1-1',
  'зона 88', 'area 88', 'токио 24-й район', 'гандам 00', 'вавилон 5'
];

export function normalizeCalendarSeriesItem(it) {
  if (!it || !it.title) return it;
  const isMovie = it.media_type === 'movie' || it.media_type === 'anime-movie' || it.episode_title === 'Мировая премьера';
  if (isMovie) return it;

  let rawTitle = String(it.title || '').trim();
  const rawOrig = String(it.original_title || '').trim();
  const combined = `${rawTitle} ${rawOrig}`;
  let detectedSeason = parseInt(it.season, 10) || 1;

  if (detectedSeason <= 1) {
    const mExplicit = combined.match(/(?:\[\s*(?:тв|tv)[\s-]*(\d+)|(?:тв|tv)[\s-](\d+)|(\d+)\s*(?:-?[йяе]|ый|ой)?\s*сезон|сезон\s*(\d+)|season\s*(\d+)|(\d+)(?:nd|rd|th)\s*season)/i);
    if (mExplicit) {
      const n = parseInt(mExplicit[1] || mExplicit[2] || mExplicit[3] || mExplicit[4] || mExplicit[5] || mExplicit[6], 10);
      if (n >= 1 && n <= 30) detectedSeason = n;
    } else if (/\bsecond\s+season\b/i.test(combined)) {
      detectedSeason = 2;
    } else if (/\bthird\s+season\b/i.test(combined)) {
      detectedSeason = 3;
    } else if (/\bfourth\s+season\b/i.test(combined)) {
      detectedSeason = 4;
    } else if (/\bfifth\s+season\b/i.test(combined)) {
      detectedSeason = 5;
    } else {
      const mRoman = combined.match(/\b(?:II|III|IV)\b/);
      if (mRoman && /mushoku\s+tensei|реинкарнация\s+безработного/i.test(combined)) {
        const rMap = { II: 2, III: 3, IV: 4 };
        detectedSeason = rMap[mRoman[0]] || detectedSeason;
      }
      const noYear = rawTitle.replace(/\s*[\(\[]\s*(?:19\d\d|20\d\d)\s*[\)\]]/g, '').trim();
      const lowerNoYear = noYear.toLowerCase().replace(/ё/g, 'е');
      if (!CAL_PROTECTED_TITLES.includes(lowerNoYear)) {
        const mSub = noYear.match(/^(.{2,}?)\s+([2-9]|1[0-5])\s*[:.\-\u2013\u2014]\s*(.+)$/);
        const mEnd = noYear.match(/^(.{2,}?)\s+([2-9]|1[0-5])$/);
        const m = mSub || mEnd;
        if (m && !CAL_PROTECTED_TITLES.includes(m[1].trim().toLowerCase().replace(/ё/g, 'е'))) {
          detectedSeason = parseInt(m[2], 10);
        } else {
          const mPart = combined.match(/(?:[:.\-\u2013\u2014/|\s]+)(?:часть|part|cour)\s*([2-9])\b/i);
          if (mPart && detectedSeason <= 1) {
            detectedSeason = parseInt(mPart[1], 10);
          }
        }
      }
    }
  }

  let clean = rawTitle.replace(/\s*[\(\[]\s*(?:19\d\d|20\d\d)\s*[\)\]]/g, '');
  clean = clean.replace(/\s*[\(\[]\s*(?:(?:тв|tv)[\s-]*\d+(?:\s*часть\s*\d+)?|\d+\s*(?:-?[йяе]|ый|ой)?\s*сезон|сезон\s*\d+|season\s*\d+|\d+(?:nd|rd|th)\s*season|(?:second|third|fourth|fifth)\s*season|часть\s*\d+|part\s*\d+|cour\s*\d+)\s*[\)\]]/gi, '');
  for (let pass = 0; pass < 2; pass++) {
    clean = clean.replace(/(?:\s*[:.\-\u2013\u2014/|•]\s*|\s+)(?:(?:тв|tv)[\s-]*\d+|\d+\s*(?:-?[йяе]|ый|ой)?\s*сезон|сезон\s*\d+|season\s*\d+|\d+(?:nd|rd|th)\s+season|(?:second|third|fourth|fifth)\s+season|часть\s*\d+|part\s*(?:\d+|ii|iii|iv)|cour\s*\d+|акт\s*(?:\d+|ii|iii|iv)|act\s*(?:\d+|ii|iii|iv)|продолжение|финал(?:ьный\s*сезон)?|final\s*season)(?:\s*[:.\-\u2013\u2014/|•].*)?$/gi, '');
  }
  clean = clean.replace(/\s*:\s*арка\s+[^:]+$/i, '');
  const lowerClean = clean.toLowerCase().replace(/ё/g, 'е').trim();
  if (!CAL_PROTECTED_TITLES.some(p => lowerClean === p || lowerClean.startsWith(p + ':'))) {
    const mSub = clean.match(/^(.{2,}?)\s+([2-9]|1[0-2])\s*[:.\-\u2013\u2014]\s*(.+)$/i);
    if (mSub && !CAL_PROTECTED_TITLES.includes(mSub[1].trim().toLowerCase().replace(/ё/g, 'е'))) {
      clean = mSub[1].trim();
    }
    const mEnd = clean.match(/^(.{2,}?)\s+([2-9]|1[0-2])$/);
    if (mEnd && !CAL_PROTECTED_TITLES.includes(mEnd[1].trim().toLowerCase().replace(/ё/g, 'е'))) {
      clean = mEnd[1].trim();
    }
  }
  if (/^ао[й]?\s+а(?:си|шито)$/i.test(clean.trim())) {
    clean = 'Аой Ашито';
  }
  clean = clean.replace(/[-\u2013\u2014/|•:.]\s*$/, '').replace(/\s{2,}/g, ' ').trim();

  return {
    ...it,
    title: clean || rawTitle,
    season: detectedSeason
  };
}

export function wrapPosterUrl(url, title = '', orig = '') {
  const origParam = orig ? `&orig=${encodeURIComponent(orig)}` : '';
  if (!url || String(url).includes('missing_original') || String(url).includes('missing_preview') || String(url).includes('favicon.svg')) {
    if (title) return `/api/media/image-proxy?title=${encodeURIComponent(title)}${origParam}&v=2`;
    return POSTER_FALLBACK_SVG;
  }
  if (url.startsWith('data:') || url.startsWith('assets/')) return url;
  const fixedUrl = String(url).replace('shikimori.one/', 'shikimori.io/');

  // Если открыто в офлайн WebView (file:), возвращаем прямой или распакованный URL
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    const unwrapped = unwrapPosterUrl(fixedUrl);
    if (unwrapped.startsWith('http://') || unwrapped.startsWith('https://')) {
      return unwrapped;
    }
    return unwrapPosterUrl(fixedUrl);
  }

  if (fixedUrl.startsWith('/api/media/image-proxy')) {
    let resUrl = fixedUrl;
    if (title && !resUrl.includes('title=')) {
      resUrl += `&title=${encodeURIComponent(title)}`;
    }
    if (orig && !resUrl.includes('orig=')) {
      resUrl += `&orig=${encodeURIComponent(orig)}`;
    }
    if (!resUrl.includes('v=')) {
      resUrl += '&v=2';
    }
    return resUrl;
  }

  return `/api/media/image-proxy?url=${encodeURIComponent(fixedUrl)}${title ? `&title=${encodeURIComponent(title)}` : ''}${origParam}&v=2`;
}

/**
 * Динамический расчет дней недели на основе текущей даты пользователя
 * @param {number} weekOffset 0 для текущей недели, 1 для следующей
 */
export function getWeekDays(weekOffset = 0) {
  const now = new Date();
  const day = now.getDay();
  // В JS 0 = Воскресенье. Пересчитываем так, чтобы понедельник был первым днем (offset 0)
  const diffToMonday = (day === 0 ? -6 : 1) - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday + (weekOffset * 7));
  monday.setHours(0, 0, 0, 0);

  const dayNames = [
    { id: 1, name: 'Понедельник', short: 'ПН' },
    { id: 2, name: 'Вторник', short: 'ВТ' },
    { id: 3, name: 'Среда', short: 'СР' },
    { id: 4, name: 'Четверг', short: 'ЧТ' },
    { id: 5, name: 'Пятница', short: 'ПТ' },
    { id: 6, name: 'Суббота', short: 'СБ' },
    { id: 0, name: 'Воскресенье', short: 'ВС' }
  ];

  return dayNames.map((d, i) => {
    const curDate = new Date(monday);
    curDate.setDate(monday.getDate() + i);
    const dateFormatted = `${String(curDate.getDate()).padStart(2, '0')}.${String(curDate.getMonth() + 1).padStart(2, '0')}`;
    const fullDate = `${String(curDate.getDate()).padStart(2, '0')}.${String(curDate.getMonth() + 1).padStart(2, '0')}.${curDate.getFullYear()}`;
    return {
      ...d,
      date: dateFormatted,
      fullDate,
      timestamp: curDate.getTime()
    };
  });
}

export async function openReleaseCalendarModal() {
  selectedWeek = 'current';
  selectedDay = new Date().getDay();
  let modal = document.getElementById('release-calendar-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'storm-modal-backdrop';
    modal.id = 'release-calendar-modal';
    modal.innerHTML = `
      <div class="storm-modal release-calendar-modal-dialog">
        <div class="storm-modal-header" style="justify-content: space-between;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 24px;">📅</span>
            <div>
              <h3 style="margin: 0; font-size: 17px;">Календарь релизов и расписание серий</h3>
              <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">Выход новых эпизодов и премьер в оригинале и студийном дубляже</div>
            </div>
          </div>
          <button type="button" class="storm-modal-close" id="calendar-modal-close-btn" title="Закрыть" aria-label="Закрыть"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ico-rose, #fb7185)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18" stroke="var(--ico-orange, #fb923c)"/></svg></button>
        </div>
        <div class="storm-modal-body" id="release-calendar-body" style="padding: 16px 20px 24px;"></div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = modal.querySelector('#calendar-modal-close-btn');
    if (closeBtn) closeBtn.onclick = () => modal.classList.remove('is-open');
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('is-open'); };
  }

  modal.classList.add('is-open');
  renderCalendarContent(document.getElementById('release-calendar-body'));
}

async function renderCalendarContent(container) {
  if (!container) return;

  const currentDayIndex = new Date().getDay();
  selectedDay = currentDayIndex;

  const curWeekDays = getWeekDays(0);
  const nxtWeekDays = getWeekDays(1);

  container.innerHTML = `
    <!-- Переключатель недель, фильтры форматов, источников и режимы -->
    <div style="display: flex; flex-direction: column; gap: 10px; margin-bottom: 16px;">
      <div style="display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center;">
        <div class="cal-week-switcher" style="margin-bottom: 0;">
          <button type="button" class="cal-week-btn ${selectedWeek === 'current' ? 'active' : ''}" data-week="current">
            <span class="cal-week-icon">🗓️</span>
            <span>Текущая неделя (${curWeekDays[0].date} - ${curWeekDays[6].date})</span>
          </button>
          <button type="button" class="cal-week-btn ${selectedWeek === 'next' ? 'active' : ''}" data-week="next">
            <span class="cal-week-icon">⏭️</span>
            <span>Следующая неделя (${nxtWeekDays[0].date} - ${nxtWeekDays[6].date})</span>
          </button>
        </div>

        <!-- Режим отображения: Карточки / Сетка EPG -->
        <div class="cal-view-modes" style="display: flex; gap: 6px;">
          <button type="button" class="storm-btn storm-btn-sm ${currentViewMode === 'list' ? 'storm-btn-primary' : 'storm-btn-secondary'}" id="cal-mode-list-btn" title="Отображение в виде карточек">
            📅 Карточки
          </button>
          <button type="button" class="storm-btn storm-btn-sm ${currentViewMode === 'epg' ? 'storm-btn-primary' : 'storm-btn-secondary'}" id="cal-mode-epg-btn" title="Сетка телепередач и каналов (EPG Guide)">
            📺 Сетка эфира (EPG)
          </button>
        </div>
      </div>

      <!-- Фильтры: Форматы релизов и Студии / Источники (Источник по умолчанию: Все студии) -->
      <div style="display: flex; flex-wrap: wrap; gap: 10px; justify-content: space-between; align-items: center; padding-top: 8px; border-top: 1px solid var(--border-subtle);">
        <!-- Фильтр категорий/форматов -->
        <div class="cal-category-filters" style="display: flex; gap: 6px; flex-wrap: wrap;">
          <button type="button" class="storm-btn storm-btn-sm ${activeCategoryFilter === 'all' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-filter="all">Все форматы</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeCategoryFilter === 'series' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-filter="series">Сериалы</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeCategoryFilter === 'anime' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-filter="anime">Аниме</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeCategoryFilter === 'movies' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-filter="movies">Премьеры</button>
        </div>

        <!-- Фильтр студий и источников (LostFilm, AniLibria, Shikimori, TMDB, TVMaze, AniXart) -->
        <div class="cal-source-filters" style="display: flex; gap: 6px; flex-wrap: wrap;">
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'all' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="all">Все студии</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'lostfilm' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="lostfilm" title="Расписание зарубежных сериалов LostFilm">🎙️ LostFilm</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'anilibria' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="anilibria" title="Расписание аниме от AniLibria">🎙️ AniLibria</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'shikimori' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="shikimori" title="Календарь онгоингов Shikimori">📺 Shikimori</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'tmdb' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="tmdb" title="Мировые кинопремьеры и сериалы TMDB">🎬 TMDB / Кино</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'tvmaze' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="tvmaze" title="Премиальный эфир телеканалов США/UK">🌐 TVMaze</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'anixart' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="anixart" title="Релизы и онгоинги AniXart">⚡ AniXart / Студии</button>
        </div>
      </div>
    </div>

    <!-- Навигационная панель дней выбранной недели -->
    <div class="cal-days-navbar" id="cal-days-navbar"></div>

    <!-- Контейнер карточек эпизодов или EPG сетки -->
    <div id="calendar-day-items-grid" class="cal-items-grid"></div>
  `;

  // Переключение режимов отображения (Карточки / Сетка EPG)
  const modeListBtn = container.querySelector('#cal-mode-list-btn');
  const modeEpgBtn = container.querySelector('#cal-mode-epg-btn');
  if (modeListBtn && modeEpgBtn) {
    modeListBtn.onclick = () => {
      currentViewMode = 'list';
      modeListBtn.className = 'storm-btn storm-btn-sm storm-btn-primary';
      modeEpgBtn.className = 'storm-btn storm-btn-sm storm-btn-secondary';
      loadAndRenderWeek(container);
    };
    modeEpgBtn.onclick = () => {
      currentViewMode = 'epg';
      modeListBtn.className = 'storm-btn storm-btn-sm storm-btn-secondary';
      modeEpgBtn.className = 'storm-btn storm-btn-sm storm-btn-primary';
      loadAndRenderWeek(container);
    };
  }

  // Переключение недель
  const weekBtns = container.querySelectorAll('.cal-week-btn');
  weekBtns.forEach(btn => {
    btn.onclick = () => {
      selectedWeek = btn.dataset.week;
      if (selectedWeek === 'next') {
        selectedDay = 1; // Понедельник для следующей недели
      } else {
        selectedDay = new Date().getDay(); // Сегодня для текущей недели
      }
      weekBtns.forEach(b => b.classList.toggle('active', b.dataset.week === selectedWeek));
      loadAndRenderWeek(container);
    };
  });

  // Фильтрация категорий
  const filterBtns = container.querySelectorAll('.cal-category-filters button');
  filterBtns.forEach(btn => {
    btn.onclick = () => {
      activeCategoryFilter = btn.dataset.filter;
      filterBtns.forEach(b => {
        b.classList.toggle('storm-btn-primary', b.dataset.filter === activeCategoryFilter);
        b.classList.toggle('storm-btn-secondary', b.dataset.filter !== activeCategoryFilter);
      });
      loadAndRenderWeek(container);
    };
  });

  // Фильтрация источников и студий
  const sourceBtns = container.querySelectorAll('.cal-source-filters button');
  sourceBtns.forEach(btn => {
    btn.onclick = () => {
      activeSourceFilter = btn.dataset.source;
      sourceBtns.forEach(b => {
        b.classList.toggle('storm-btn-primary', b.dataset.source === activeSourceFilter);
        b.classList.toggle('storm-btn-secondary', b.dataset.source !== activeSourceFilter);
      });
      loadAndRenderWeek(container);
    };
  });

  await loadAndRenderWeek(container);
}

function areCalendarListsEqual(a, b) {
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (String(a[i].id) !== String(b[i].id)) return false;
    if (a[i].poster !== b[i].poster) return false;
    if (a[i].episode !== b[i].episode) return false;
  }
  return true;
}

function mergeScheduleWithDefaults(liveItems, defaultItems, daysConfig) {
  const dayDateMap = {};
  daysConfig.forEach(d => {
    dayDateMap[d.id] = d.date;
  });

  const combined = [];
  const seen = new Set();

  const pushUnique = (rawIt) => {
    if (!rawIt || !rawIt.title) return;
    const it = normalizeCalendarSeriesItem(rawIt);
    const rawDay = it.day_of_week !== undefined ? it.day_of_week : it.day;
    const dayId = (rawDay !== undefined && !isNaN(parseInt(rawDay, 10))) ? parseInt(rawDay, 10) : 1;
    const cleanTitle = String(it.title).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]/gi, '');
    const key = `${cleanTitle}_d${dayId}`;
    if (!cleanTitle || seen.has(key)) return;
    seen.add(key);
    combined.push({
      ...it,
      day_of_week: dayId,
      release_date: dayDateMap[dayId] || it.release_date || ''
    });
  };

  if (Array.isArray(liveItems)) {
    liveItems.forEach(pushUnique);
  }
  if (Array.isArray(defaultItems)) {
    defaultItems.forEach(pushUnique);
  }

  return combined;
}

async function loadAndRenderWeek(container) {
  const daysConfig = selectedWeek === 'next' ? getWeekDays(1) : getWeekDays(0);
  const defaultItems = selectedWeek === 'next' ? DEFAULT_NEXT_WEEK : DEFAULT_CURRENT_WEEK;
  let scheduleItems = mergeScheduleWithDefaults([], defaultItems, daysConfig);

  // 1. Быстрая загрузка из оперативного кэша сессии (без хранения в localStorage)
  const memCached = _stormCalMemoryCache.get(selectedWeek);
  if (Array.isArray(memCached) && memCached.length > 0) {
    scheduleItems = mergeScheduleWithDefaults(memCached, defaultItems, daysConfig);
  }

  // 2. Мгновенная отрисовка доступных данных без ожидания сети
  if (scheduleItems.length > 0) {
    renderScheduleDaysAndGrid(container, scheduleItems, daysConfig);
  } else {
    const grid = container.querySelector('#calendar-day-items-grid');
    if (grid) {
      grid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 40px 20px; color: var(--text-muted); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;">
          <div class="storm-spinner" style="width: 36px; height: 36px; border-width: 3px;"></div>
          <div style="font-size: 14px; font-weight: 700; color: #ffffff;">Синхронизация расписания онгоингов...</div>
          <div style="font-size: 11.5px; color: var(--text-muted);">Получение актуальных серий из LostFilm, AniLibria, Shikimori, TMDB и AniXart</div>
        </div>
      `;
    }
  }

  // 3. Фоновое обновление с сервера (актуализация эфира и премьер)
  try {
    const res = await fetch(`/api/media/schedule?week=${selectedWeek}`, {
      signal: AbortSignal.timeout(12000)
    });
    if (res.ok) {
      const schedData = await res.json();
      const liveList = Array.isArray(schedData) ? schedData : (schedData.items || schedData.schedule || []);
      if (liveList && liveList.length > 0) {
        const combined = mergeScheduleWithDefaults(liveList, defaultItems, daysConfig);
        _stormCalMemoryCache.set(selectedWeek, combined);
        renderScheduleDaysAndGrid(container, combined, daysConfig);
      }
    }
  } catch (err) {
    console.warn('[Calendar] Сетевая синхронизация:', err.message);
  }
}

function renderEmptyErrorState(container, daysConfig) {
  renderScheduleDaysAndGrid(container, [], daysConfig);
  const grid = container.querySelector('#calendar-day-items-grid');
  if (grid) {
    grid.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 48px 20px; color: var(--text-muted); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;">
        <div style="font-size: 36px;">📡</div>
        <div style="font-size: 15px; font-weight: 700; color: #ffffff;">Не удалось загрузить расписание</div>
        <div style="font-size: 12px; color: var(--text-muted); max-width: 380px;">Проверьте интернет-соединение или повторите синхронизацию</div>
        <button type="button" class="storm-btn storm-btn-primary" id="cal-retry-sync-btn" style="margin-top: 6px; padding: 8px 18px;">
          🔄 Повторить попытку
        </button>
      </div>
    `;
    const retryBtn = grid.querySelector('#cal-retry-sync-btn');
    if (retryBtn) retryBtn.onclick = () => loadAndRenderWeek(container);
  }
}

function renderScheduleDaysAndGrid(container, allItems, daysConfig) {
  const daysNav = container.querySelector('#cal-days-navbar');
  const grid = container.querySelector('#calendar-day-items-grid');
  if (!daysNav || !grid) return;

  // Применяем фильтр источников и студий (по умолчанию 'all')
  let filteredItems = allItems;
  if (activeSourceFilter !== 'all') {
    filteredItems = filteredItems.filter(it => {
      if (activeSourceFilter === 'lostfilm') return it.source === 'lostfilm' || it.studio?.toLowerCase().includes('lostfilm');
      if (activeSourceFilter === 'anilibria') return it.source === 'anilibria' || it.studio?.toLowerCase().includes('anilibria');
      if (activeSourceFilter === 'shikimori') return it.source === 'shikimori' || it.studio?.toLowerCase().includes('shikimori');
      if (activeSourceFilter === 'tmdb') return it.source === 'tmdb' || it.studio?.toLowerCase().includes('red head sound') || it.studio?.toLowerCase().includes('tvshows');
      if (activeSourceFilter === 'tvmaze') return it.source === 'tvmaze';
      if (activeSourceFilter === 'anixart') return it.source === 'anixart' || it.studio?.toLowerCase().includes('anixart');
      return true;
    });
  }

  // Применяем фильтр категории
  if (activeCategoryFilter === 'series') {
    filteredItems = filteredItems.filter(it => it.media_type === 'series' || (it.episode && it.episode > 0 && !it.genres?.includes('Аниме')));
  } else if (activeCategoryFilter === 'anime') {
    filteredItems = filteredItems.filter(it => it.media_type?.includes('anime') || it.source === 'shikimori' || it.genres?.includes('Аниме') || it.studio?.includes('AniLibria'));
  } else if (activeCategoryFilter === 'movies') {
    filteredItems = filteredItems.filter(it => it.media_type === 'movie' || it.episode_title?.includes('премьера') || it.genres?.includes('Кинопремьера') || it.episode_title?.includes('Мировая премьера'));
  }

  const currentDayIndex = new Date().getDay();

  // Группируем элементы по дням недели
  const dayGroups = {};
  daysConfig.forEach(d => { dayGroups[d.id] = []; });

  filteredItems.forEach(it => {
    const rawDay = it.day_of_week !== undefined ? it.day_of_week : it.day;
    const dayId = (rawDay !== undefined && !isNaN(parseInt(rawDay, 10))) ? parseInt(rawDay, 10) : 1;
    if (dayGroups[dayId]) {
      dayGroups[dayId].push(it);
    }
  });

  // Если в выбранный день нет релизов (или это первый запуск), выбираем день с релизами
  if (!dayGroups[selectedDay] || dayGroups[selectedDay].length === 0) {
    if (dayGroups[currentDayIndex] && dayGroups[currentDayIndex].length > 0) {
      selectedDay = currentDayIndex;
    } else {
      const firstAvailable = daysConfig.find(d => dayGroups[d.id] && dayGroups[d.id].length > 0);
      if (firstAvailable) selectedDay = firstAvailable.id;
    }
  }

  // Рендерим панель дней с датами
  daysNav.innerHTML = daysConfig.map(d => {
    const isToday = selectedWeek === 'current' && d.id === currentDayIndex;
    const isAct = d.id === selectedDay;
    const count = dayGroups[d.id]?.length || 0;
    return `
      <button type="button" class="cal-day-pill ${isAct ? 'active' : ''} ${isToday ? 'is-today' : ''}" data-day="${d.id}">
        <div class="cal-day-pill-content">
          <span class="cal-day-full-name">${d.name} (${d.date})</span>
          <span class="cal-day-short-name">${d.short} ${d.date}</span>
          <span class="cal-day-count-badge">${count}</span>
        </div>
        ${isToday ? '<span class="cal-day-today-tag">Сегодня</span>' : ''}
      </button>
    `;
  }).join('');

  // Обработчики кликов по дням
  daysNav.querySelectorAll('.cal-day-pill').forEach(btn => {
    btn.onclick = () => {
      selectedDay = parseInt(btn.dataset.day, 10);
      daysNav.querySelectorAll('.cal-day-pill').forEach(b => b.classList.toggle('active', parseInt(b.dataset.day, 10) === selectedDay));
      renderActiveDayView(grid, dayGroups[selectedDay], selectedDay, selectedWeek);
    };
  });

  renderActiveDayView(grid, dayGroups[selectedDay], selectedDay, selectedWeek);
}

function renderActiveDayView(grid, items, dayId, week) {
  if (currentViewMode === 'epg') {
    grid.className = 'cal-epg-container';
    renderEpgMatrixGuide(grid, items, dayId, week);
  } else {
    grid.className = 'cal-items-grid';
    renderDayGrid(grid, items, dayId, week);
  }
}

function renderEpgMatrixGuide(grid, items, dayId, week) {
  if (!items || items.length === 0) {
    grid.innerHTML = `
      <div style="text-align: center; padding: 48px 20px; color: var(--text-muted);">
        <div style="font-size: 32px; margin-bottom: 8px;">📺</div>
        <div style="font-size: 14px; font-weight: 600;">В этот день трансляций не запланировано</div>
      </div>
    `;
    return;
  }

  const timeSlots = ['17:00', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00'];
  const studios = ['LostFilm', 'AniLibria', 'Shikimori', 'Red Head Sound', 'TVShows', 'Apple TV+'];

  grid.innerHTML = `
    <div class="epg-matrix-table-wrap">
      <div class="epg-matrix-timeline-header">
        <div class="epg-channel-header-cell">Канал / Студия</div>
        <div class="epg-times-ruler">
          ${timeSlots.map(t => `<div class="epg-time-tick"><span>${t}</span></div>`).join('')}
        </div>
      </div>

      <div class="epg-matrix-channels-body">
        ${studios.map(studio => {
          const studioItems = items.filter(it => (it.studio && it.studio.toLowerCase().includes(studio.toLowerCase())) || (!it.studio && studio === 'LostFilm'));
          return `
            <div class="epg-matrix-row">
              <div class="epg-matrix-channel-info">
                <span class="epg-studio-badge">${escapeHtml(studio)}</span>
              </div>
              <div class="epg-matrix-shows-track">
                ${studioItems.length > 0 ? studioItems.map(it => {
                  const posterUrl = wrapPosterUrl(it.poster, it.title, it.original_title || '');
                  return `
                    <div class="epg-show-card" data-id="${it.id}" title="${escapeHtml(it.title)}: ${it.air_time || '20:00 МСК'}">
                      <img src="${posterUrl}" class="epg-show-thumb" alt="${escapeHtml(it.title)}" onerror="if(!this.dataset.triedDirect && this.src && this.src.includes('/api/media/image-proxy')){ this.dataset.triedDirect='1'; try { const u = new URLSearchParams(this.src.split('?')[1]).get('url'); if(u){ this.src=u; return; } }catch(_){} } this.onerror=null; this.src='${POSTER_FALLBACK_SVG}';">
                      <div class="epg-show-meta">
                        <div class="epg-show-time">${it.air_time || '20:00 МСК'}</div>
                        <div class="epg-show-title">${escapeHtml(it.title)}</div>
                        <div class="epg-show-ep">S${it.season || 1}:E${it.episode || 1}</div>
                      </div>
                    </div>
                  `;
                }).join('') : '<div class="epg-no-shows-slot">Нет эфира в этот день</div>'}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  grid.querySelectorAll('.epg-show-card').forEach(card => {
    card.onclick = () => {
      const itId = card.dataset.id;
      const it = items.find(x => String(x.id) === String(itId));
      if (it) {
        openPlayerModal({
          id: it.id,
          title: it.title,
          original_title: it.original_title || '',
          poster: it.poster,
          year: it.year,
          source: it.source || 'fanfilm4k',
          media_type: it.media_type || 'series'
        }, {
          initialSeason: it.season || 1,
          initialEpisode: it.episode || 1
        });
      }
    };
  });
}

function renderDayGrid(grid, items, dayId, week) {
  if (!items || items.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 48px 20px; color: var(--text-muted);">
        <div style="font-size: 32px; margin-bottom: 8px;">🎬</div>
        <div style="font-size: 14px; font-weight: 600;">В этот день релизов по выбранному фильтру не запланировано</div>
        <div style="font-size: 12px; margin-top: 4px;">Выберите другой день недели или категорию «Все»</div>
      </div>
    `;
    return;
  }

  const currentDayIndex = new Date().getDay();
  grid.innerHTML = items.map(it => {
    const season = it.season || 1;
    const episode = it.episode || 1;
    const is4K = Boolean(it.is4K || it.quality?.includes('4K'));
    const posterUrl = wrapPosterUrl(it.poster, it.title, it.original_title || '');

    let statusText = `📅 ${it.release_date || ''} в ${it.air_time || '20:00 МСК'}`;
    let statusClass = 'upcoming';

    if (week === 'current') {
      if (dayId === currentDayIndex) {
        statusText = `🔴 Сегодня в ${it.air_time || '20:00 МСК'}`;
        statusClass = 'today';
      } else {
        const normDay = dayId === 0 ? 7 : dayId;
        const normCur = currentDayIndex === 0 ? 7 : currentDayIndex;
        if (normDay < normCur) {
          statusText = `✅ Вышла на этой неделе`;
          statusClass = 'released';
        }
      }
    }

    const isMovie = it.media_type === 'movie' || it.episode_title === 'Мировая премьера';
    const epBadge = isMovie ? 'Премьера' : `S${season} • E${episode}`;
    const epLabel = isMovie ? (it.genres || 'Мировая премьера') : `Сезон ${season}, Серия ${episode}${it.episode_title ? ` • «${escapeHtml(it.episode_title)}»` : ''}`;

    return `
      <div class="cal-card storm-card" data-id="${it.id}">
        <!-- Постер с обложкой релиза -->
        <div class="cal-poster-wrap">
          <img src="${posterUrl}" class="cal-poster-img" alt="${escapeHtml(it.title)}" loading="lazy" onerror="if(!this.dataset.triedFallback){ this.dataset.triedFallback='1'; this.src='/api/media/image-proxy?title=' + encodeURIComponent('${escapeHtml(it.title)}') + '&orig=' + encodeURIComponent('${escapeHtml(it.original_title || '')}'); } else { this.onerror=null; this.src='${POSTER_FALLBACK_SVG}'; }">
          <span class="cal-poster-ep-badge">${epBadge}</span>
          ${(statusClass !== 'released' && (typeof window.isUpcomingMediaItem === 'function' ? window.isUpcomingMediaItem(it) : Boolean(it.is_upcoming)))
            ? '<span class="cal-poster-4k-badge" style="background:linear-gradient(135deg,#f59e0b,#d97706);color:#ffffff;">ОЖИДАЕТСЯ</span>'
            : (is4K || statusClass === 'released' ? '<span class="cal-poster-4k-badge">4K UHD</span>' : '')}
        </div>

        <!-- Информация об эпизоде -->
        <div class="cal-info-wrap">
          <div class="cal-header-zone">
            <h4 class="cal-card-title" title="${escapeHtml(it.title)}">${escapeHtml(it.title)}</h4>
            <div class="cal-ep-indicator ${statusClass}">
              <span class="cal-ep-name">${epLabel}</span>
              <span class="cal-time-pill">${statusText}</span>
            </div>
          </div>

          <!-- Метаданные: Студия, Качество, Рейтинг -->
          <div class="cal-meta-badges">
            <span class="cal-meta-badge cal-badge-year">${it.year || '2026'}</span>
            ${it.studio ? `<span class="cal-meta-badge ${it.studio.toLowerCase().includes('lostfilm') ? 'cal-badge-lostfilm' : 'cal-badge-studio'}">🎙️ ${escapeHtml(it.studio)}</span>` : ''}
            ${it.rating ? `<span class="cal-meta-badge cal-badge-rating">★ ${it.rating}</span>` : ''}
            ${it.quality ? `<span class="cal-meta-badge cal-badge-quality">${it.quality}</span>` : ''}
          </div>

          <!-- Кнопка запуска -->
          <div class="cal-actions-row">
            <button type="button" class="storm-btn storm-btn-primary cal-watch-btn" data-id="${it.id}" style="flex: 1; padding: 6px 12px; font-size: 12px;">
              ${isMovie ? '▶ Смотреть фильм' : `▶ Смотреть S${season}:E${episode}`}
            </button>
            <button type="button" class="storm-btn storm-btn-secondary cal-notify-btn" title="Напомнить о выходе" style="padding: 6px 10px;">
              🔔
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // Привязка кликов по карточкам и кнопкам
  grid.querySelectorAll('.cal-card').forEach(card => {
    const itId = card.dataset.id;
    const it = items.find(x => String(x.id) === String(itId));
    if (!it) return;

    const playBtn = card.querySelector('.cal-watch-btn');
    const notifyBtn = card.querySelector('.cal-notify-btn');

    const startWatching = () => {
      openPlayerModal({
        id: it.id,
        title: it.title,
        original_title: it.original_title || '',
        poster: it.poster,
        year: it.year,
        source: it.source || 'fanfilm4k',
        media_type: it.media_type || 'series'
      }, {
        initialSeason: it.season || 1,
        initialEpisode: it.episode || 1
      });
    };

    if (playBtn) playBtn.onclick = (e) => { e.stopPropagation(); startWatching(); };
    if (notifyBtn) notifyBtn.onclick = (e) => {
      e.stopPropagation();
      showToast(`Напоминание для «${it.title}» добавлено`, 'success');
    };
    card.onclick = () => startWatching();
  });
}
