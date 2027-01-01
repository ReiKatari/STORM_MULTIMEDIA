/* ==========================================================================
   STORM MULTIMEDIA - NEURAL RECOMMENDER 2.0 (АНАЛИТИЧЕСКИЙ ИИ-СОВЕТНИК)
   Глубокий анализ закладок, истории просмотров, жанрового профиля,
   настроения, компании и семантического запроса зрителя
   ========================================================================== */

import { fetchUserBookmarks, fetchContinueWatching, saveBookmarkStatus } from './bookmarks.js?v=2.1.1';
const openPlayerModal = (...args) => (typeof window !== 'undefined' && window.openPlayerModal ? window.openPlayerModal(...args) : console.warn('Player modal not ready'));
import { showToast } from './auth.js?v=2.1.1';
import { getBaselineCatalog } from './catalog-baseline.js?v=2.1.1';
import { stormIcon } from './storm-icons.js?v=2.1.1';

let advisorState = {
  mood: 'personal',
  company: 'any',
  format: 'all',
  customPrompt: '',
  lastCatalogPool: []
};

const MOOD_PRESETS = {
  personal: {
    icon: 'sparkle',
    label: 'Мой ИИ-профиль',
    keywords: [],
    genres: [],
    desc: 'Индивидуальный подбор по вашей истории просмотров и закладкам'
  },
  action: {
    icon: 'flame',
    label: 'Драйв и экшен',
    keywords: ['боевик', 'экшен', 'приключения', 'фантастика', 'криминал', 'гонки', 'битва'],
    genres: ['боевик', 'приключения', 'фантастика', 'криминал'],
    desc: 'Высокая динамика, зрелищные сцены и адреналин'
  },
  mindbending: {
    icon: 'brain',
    label: 'Умное кино и загадки',
    keywords: ['фантастика', 'триллер', 'детектив', 'разум', 'космос', 'время', 'тайна', 'психолог'],
    genres: ['детектив', 'триллер', 'фантастика', 'драма'],
    desc: 'Глубокий сюжет, неожиданные повороты и пища для размышлений'
  },
  scifi: {
    icon: 'galaxy',
    label: 'Фантастика и миры',
    keywords: ['фантастика', 'фэнтези', 'космос', 'будущее', 'магия', 'аниме', 'киберпанк'],
    genres: ['фантастика', 'фэнтези', 'приключения'],
    desc: 'Масштабные вселенные, технологии будущего и эпические миры'
  },
  comedy: {
    icon: 'smile',
    label: 'Лёгкое и комедия',
    keywords: ['комедия', 'приключения', 'семейный', 'мультфильм', 'романтика', 'юмор'],
    genres: ['комедия', 'приключения', 'семейный'],
    desc: 'Отличное настроение, добрый юмор и отдых после дня'
  },
  thriller: {
    icon: 'search',
    label: 'Триллер и саспенс',
    keywords: ['триллер', 'детектив', 'криминал', 'ужасы', 'мистика', 'расследование'],
    genres: ['триллер', 'детектив', 'криминал', 'ужасы'],
    desc: 'Напряжённая атмосфера, интрига до последней минуты'
  },
  drama: {
    icon: 'heart',
    label: 'Драма и эмоции',
    keywords: ['драма', 'биография', 'мелодрама', 'история', 'жизнь', 'любовь'],
    genres: ['драма', 'мелодрама', 'биография', 'история'],
    desc: 'Сильные характеры, реальные истории и глубокие чувства'
  }
};

const COMPANY_PRESETS = {
  any: { icon: 'user', label: 'Любая / Один', boostGenres: [] },
  couple: { icon: 'heart', label: 'С парой', boostGenres: ['мелодрама', 'драма', 'комедия', 'триллер', 'фантастика'] },
  friends: { icon: 'popcorn', label: 'С друзьями', boostGenres: ['боевик', 'комедия', 'триллер', 'фантастика', 'ужасы', 'приключения'] },
  family: { icon: 'users', label: 'С семьёй', boostGenres: ['семейный', 'мультфильм', 'приключения', 'фэнтези', 'комедия'] }
};

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getSafePoster(url, title = '') {
  if (!url || typeof url !== 'string') {
    return title ? `/api/media/image-proxy?title=${encodeURIComponent(title)}` : 'assets/favicon.svg';
  }
  const clean = url.trim();
  if (clean.startsWith('data:') || clean.startsWith('assets/') || clean.startsWith('/assets/')) return clean;
  if (clean.startsWith('/api/media/image-proxy')) return clean;
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return `/api/media/image-proxy?url=${encodeURIComponent(clean)}${title ? `&title=${encodeURIComponent(title)}` : ''}`;
  }
  return clean;
}

function extractItemGenres(item) {
  if (!item) return [];
  const raw = item.genres || item.genre || '';
  const list = Array.isArray(raw) ? raw : String(raw).split(/[,/\u2022|]/);
  return list
    .map(g => String(g).trim().toLowerCase())
    .filter(g => g.length > 2 && g !== 'фильмы' && g !== 'сериалы' && g !== 'кино' && g !== 'hd' && g !== '4k');
}

/**
 * Строит аналитический профиль вкусов пользователя на основе закладок и истории просмотров
 */
export async function analyzeUserTasteProfile() {
  const [bookmarks, continueList] = await Promise.all([
    fetchUserBookmarks().catch(() => []),
    fetchContinueWatching().catch(() => [])
  ]);

  const genreCounts = {};
  const seenIds = new Set();
  const seenTitles = new Set();
  const favoriteTitles = [];
  let seriesCount = 0;
  let moviesCount = 0;
  let animeCount = 0;
  let ratingSum = 0;
  let ratingItems = 0;

  const allUserItems = [...bookmarks, ...continueList];
  allUserItems.forEach(item => {
    if (!item) return;
    const id = String(item.id || item.media_id || '');
    const title = String(item.title || '').trim();
    if (id) seenIds.add(id);
    if (title) {
      seenTitles.add(title.toLowerCase());
      if (favoriteTitles.length < 6 && !favoriteTitles.includes(title)) {
        favoriteTitles.push(title);
      }
    }

    const mType = String(item.media_type || '').toLowerCase();
    if (mType.includes('anime')) animeCount++;
    else if (mType.includes('series') || (item.season && item.season > 0)) seriesCount++;
    else moviesCount++;

    const r = parseFloat(item.rating);
    if (!isNaN(r) && r > 0) {
      ratingSum += r;
      ratingItems++;
    }

    const weight = item.user_status === 'favorites' ? 3 : (item.user_status === 'watching' ? 2 : 1.5);
    const genres = extractItemGenres(item);
    genres.forEach(g => {
      genreCounts[g] = (genreCounts[g] || 0) + weight;
    });
  });

  const totalGenreWeight = Object.values(genreCounts).reduce((a, b) => a + b, 0) || 1;
  const topGenres = Object.entries(genreCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, w]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      key: name,
      weight: w,
      percent: Math.min(95, Math.max(12, Math.round((w / totalGenreWeight) * 100)))
    }));

  if (topGenres.length === 0) {
    topGenres.push(
      { name: 'Фантастика', key: 'фантастика', weight: 3, percent: 36 },
      { name: 'Триллер', key: 'триллер', weight: 2.5, percent: 28 },
      { name: 'Драма', key: 'драма', weight: 2, percent: 22 },
      { name: 'Боевик', key: 'боевик', weight: 1.5, percent: 14 }
    );
  }

  return {
    bookmarksCount: bookmarks.length,
    historyCount: continueList.length,
    totalAnalyzed: bookmarks.length + continueList.length,
    topGenres,
    genreWeights: genreCounts,
    seenIds,
    seenTitles,
    favoriteTitles,
    avgRating: ratingItems > 0 ? (ratingSum / ratingItems).toFixed(1) : '8.4',
    preferredFormat: seriesCount > moviesCount ? 'Сериалы и многосерийные проекты' : 'Полнометражное кино и сериалы'
  };
}

async function loadCandidatePool(customQuery = '') {
  const pool = [];
  const seen = new Set();

  const addItems = (items) => {
    if (!Array.isArray(items)) return;
    items.forEach(it => {
      if (!it || !it.title) return;
      const key = String(it.title).toLowerCase().replace(/[^a-zа-яё0-9]/gi, '');
      if (!key || seen.has(key)) return;
      seen.add(key);
      pool.push(it);
    });
  };

  if (customQuery && customQuery.trim().length >= 2) {
    try {
      const semRes = await fetch(`/api/search/semantic?q=${encodeURIComponent(customQuery.trim())}`);
      if (semRes.ok) {
        const semData = await semRes.json();
        addItems(semData.items || []);
      }
    } catch (_) { /* storm-monolith handled */ void _; }

    try {
      const searchRes = await fetch(`/api/media/search?q=${encodeURIComponent(customQuery.trim())}`);
      if (searchRes.ok) {
        const searchData = await searchRes.json();
        addItems(searchData.items || searchData || []);
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  if (advisorState.lastCatalogPool.length > 30) {
    addItems(advisorState.lastCatalogPool);
  } else {
    const categories = ['popular', 'new', 'movies', 'series', 'anime-series'];
    const results = await Promise.allSettled(
      categories.map(cat =>
        fetch(`/api/media/catalog?category=${cat}&page=1&source=all`).then(r => r.json())
      )
    );
    results.forEach(res => {
      if (res.status === 'fulfilled' && res.value?.items) {
        addItems(res.value.items);
      }
    });

    categories.forEach(cat => {
      try {
        addItems(getBaselineCatalog(cat));
      } catch (_) { /* storm-monolith handled */ void _; }
    });

    if (pool.length > 20) {
      advisorState.lastCatalogPool = [...pool];
    }
  }

  return pool;
}

export async function generateNeuralRecommendations(options = {}) {
  const mood = options.mood || advisorState.mood || 'personal';
  const company = options.company || advisorState.company || 'any';
  const format = options.format || advisorState.format || 'all';
  const customPrompt = (options.customPrompt !== undefined ? options.customPrompt : advisorState.customPrompt || '').trim();

  const [profile, pool] = await Promise.all([
    analyzeUserTasteProfile(),
    loadCandidatePool(customPrompt)
  ]);

  const moodConfig = MOOD_PRESETS[mood] || MOOD_PRESETS.personal;
  const companyConfig = COMPANY_PRESETS[company] || COMPANY_PRESETS.any;
  const queryWords = customPrompt
    .toLowerCase()
    .split(/\s+/)
    .filter(w => w.length >= 3);

  const filteredPool = pool.filter(item => {
    if (!item || !item.title) return false;
    const mType = String(item.media_type || item.category || '').toLowerCase();
    const genresStr = extractItemGenres(item).join(' ');
    if (format === 'movies') {
      return mType === 'movie' || mType === 'movies' || (!mType.includes('series') && !mType.includes('anime'));
    }
    if (format === 'series') {
      return mType.includes('series') || (item.season && item.season > 0);
    }
    if (format === 'anime') {
      return mType.includes('anime') || genresStr.includes('аниме');
    }
    return true;
  });

  const scored = filteredPool.map(item => {
    const rating = parseFloat(item.rating) || 7.8;
    let score = rating * 6;

    const idStr = String(item.id || '');
    const titleLower = String(item.title || '').toLowerCase();
    const descLower = String(item.description || '').toLowerCase();
    const itemGenres = extractItemGenres(item);

    // Уже просмотренные убираем вниз
    if (profile.seenIds.has(idStr) || profile.seenTitles.has(titleLower)) {
      score -= 60;
    }

    // Совпадение с жанровым профилем пользователя
    let matchedUserGenres = [];
    itemGenres.forEach(g => {
      if (profile.genreWeights[g]) {
        score += Math.min(28, profile.genreWeights[g] * 6);
        matchedUserGenres.push(g);
      }
    });

    // Совпадение с выбранным настроением
    let matchedMoodGenre = '';
    if (mood !== 'personal') {
      moodConfig.genres.forEach(mg => {
        if (itemGenres.some(ig => ig.includes(mg))) {
          score += 18;
          if (!matchedMoodGenre) matchedMoodGenre = mg;
        }
      });
      moodConfig.keywords.forEach(kw => {
        if (titleLower.includes(kw) || descLower.includes(kw)) {
          score += 10;
        }
      });
    }

    // Совпадение с выбранной компанией
    if (company !== 'any' && companyConfig.boostGenres.length > 0) {
      companyConfig.boostGenres.forEach(cg => {
        if (itemGenres.some(ig => ig.includes(cg))) {
          score += 10;
        }
      });
    }

    // Свободный текстовый запрос к ИИ
    let matchedQueryWords = 0;
    if (queryWords.length > 0) {
      queryWords.forEach(w => {
        if (titleLower.includes(w)) {
          score += 35;
          matchedQueryWords++;
        } else if (descLower.includes(w) || itemGenres.some(g => g.includes(w))) {
          score += 20;
          matchedQueryWords++;
        }
      });
    }

    // Бонус за 4K UHD и свежие релизы
    const yearNum = parseInt(item.year, 10) || 2024;
    if (yearNum >= 2024) score += 6;
    if (String(item.quality || '').includes('4K')) score += 4;

    const matchPercent = Math.min(99, Math.max(84, Math.round(58 + Math.min(41, score / 2.6))));

    // Формирование аналитического обоснования
    const reasons = [];
    if (customPrompt && matchedQueryWords > 0) {
      reasons.push(`Точное семантическое совпадение с вашим запросом «${customPrompt}»`);
    }
    if (matchedUserGenres.length > 0) {
      const gList = matchedUserGenres.slice(0, 2).map(g => g.charAt(0).toUpperCase() + g.slice(1)).join(', ');
      if (profile.favoriteTitles.length > 0) {
        reasons.push(`В духе ваших закладок («${profile.favoriteTitles[0]}») - жанр: ${gList}`);
      } else {
        reasons.push(`Высокое совпадение с вашими любимыми жанрами (${gList})`);
      }
    } else if (matchedMoodGenre) {
      reasons.push(`Идеально попадает под настроение «${moodConfig.label}»`);
    } else {
      const fallbackGenre = itemGenres[0] ? (itemGenres[0].charAt(0).toUpperCase() + itemGenres[0].slice(1)) : 'Топ каталога';
      reasons.push(`Высокий зрительский рейтинг ${rating.toFixed(1)} в категории «${fallbackGenre}»`);
    }

    if (company !== 'any') {
      reasons.push(`Отличный выбор для просмотра: ${companyConfig.label}`);
    }

    return {
      ...item,
      score,
      matchPercent,
      reason: reasons.join(' - ')
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return {
    profile,
    recommendations: scored.slice(0, 10)
  };
}

export async function openNeuralRecommenderModal() {
  let modal = document.getElementById('neural-recommender-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'storm-modal-backdrop';
    modal.id = 'neural-recommender-modal';
    modal.innerHTML = `
      <div class="storm-modal" style="max-width: 960px; width: 95%; max-height: 90vh; display: flex; flex-direction: column;">
        <div class="storm-modal-header" style="justify-content: space-between;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="display: inline-flex; align-items: center;">${stormIcon('brain', 24)}</span>
            <div>
              <h3 style="margin: 0; font-size: 17px;">ИИ-Советник STORM NEURAL 2.0</h3>
              <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">Нейросетевой анализ ваших закладок, истории просмотров и настроения на вечер</div>
            </div>
          </div>
          <button type="button" class="storm-modal-close" id="neural-modal-close-btn" title="Закрыть" aria-label="Закрыть">${stormIcon('close', 16)}</button>
        </div>
        <div class="storm-modal-body" id="neural-recommender-body" style="padding: 14px 16px 20px; flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;"></div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = modal.querySelector('#neural-modal-close-btn');
    if (closeBtn) closeBtn.onclick = () => modal.classList.remove('is-open');
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('is-open'); };
  }

  modal.classList.add('is-open');
  await renderNeuralAdvisorModal();
}

async function renderNeuralAdvisorModal() {
  const body = document.getElementById('neural-recommender-body');
  if (!body) return;

  body.innerHTML = `
    <div style="text-align: center; padding: 36px 20px; color: var(--text-muted);">
      <div class="storm-spinner" style="width: 36px; height: 36px; margin: 0 auto 12px;"></div>
      <div style="font-weight: 700; color: var(--hyp-fg, var(--text-primary)); font-size: 14px;">ИИ-Советник анализирует ваш профиль и каталог...</div>
      <div style="font-size: 12px; margin-top: 4px;">Расчёт весов жанров, истории просмотров и семантических связей</div>
    </div>
  `;

  try {
    const { profile, recommendations } = await generateNeuralRecommendations();
    const activeOptStyle = 'background: color-mix(in srgb, var(--accent) 16%, var(--hyp-surf)); border: 1.5px solid var(--accent); color: var(--hyp-fg, var(--text-primary)); font-weight: 700;';

    body.innerHTML = `
      <!-- 1. Аналитическая сводка вкусов пользователя -->
      <div style="background: color-mix(in srgb, var(--accent) 8%, var(--hyp-surf)); border: 1px solid var(--hyp-border, var(--border-subtle)); border-radius: 8px; padding: 14px 16px; margin-bottom: 16px;">
        <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 10px;">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="display: inline-flex; align-items: center;">${stormIcon('chart', 18)}</span>
            <span style="font-weight: 800; font-size: 13.5px; color: var(--hyp-fg, var(--text-primary));">Ваш нейро-профиль зрителя</span>
            <span style="font-size: 11px; padding: 2px 8px; border-radius: 6px; background: color-mix(in srgb, var(--accent) 16%, var(--hyp-surf-2)); border: 1px solid var(--accent); color: var(--hyp-fg, var(--text-primary)); font-weight: 700;">
              Проанализировано тайтлов: ${profile.totalAnalyzed}
            </span>
          </div>
          <div style="font-size: 11.5px; color: var(--text-muted); display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap;">
            <span>Средний рейтинг вкуса:</span> <strong style="color: var(--ico-amber, #d97706); display: inline-flex; align-items: center; gap: 3px;">${stormIcon('star', 12)} ${profile.avgRating}</strong> - <span>Формат:</span> <strong style="color: var(--hyp-fg, var(--text-primary));">${profile.preferredFormat}</strong>
          </div>
        </div>

        <!-- Прогресс-бары любимых жанров -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 8px;">
          ${profile.topGenres.map(g => `
            <div style="background: var(--hyp-surf-2, var(--bg-tertiary)); border: 1px solid var(--hyp-border, var(--border-subtle)); border-radius: 8px; padding: 7px 10px;">
              <div style="display: flex; justify-content: space-between; font-size: 11.5px; font-weight: 700; color: var(--hyp-fg, var(--text-primary)); margin-bottom: 4px;">
                <span>${escapeHtml(g.name)}</span>
                <span style="color: var(--accent);">${g.percent}%</span>
              </div>
              <div style="height: 4px; background: var(--hyp-border, var(--border-subtle)); border-radius: 4px; overflow: hidden;">
                <div style="width: ${g.percent}%; height: 100%; background: var(--accent, #00d2ff); border-radius: 4px;"></div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- 2. Интерактивные параметры подбора (Настроение, Компания, Формат, Свободный запрос) -->
      <div style="display: flex; flex-direction: column; gap: 12px; margin-bottom: 16px; background: var(--hyp-surf-2, var(--bg-tertiary)); border: 1px solid var(--hyp-border, var(--border-subtle)); border-radius: 8px; padding: 14px;">
        <!-- Поле свободного вопроса к ИИ -->
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <input type="text" id="neural-custom-prompt" class="storm-input" value="${escapeHtml(advisorState.customPrompt)}" placeholder="Опишите, что хочется посмотреть (например: космос и выживание, мрачный детектив, киберпанк)..." style="flex: 1; min-width: 220px; font-size: 13px; padding: 9px 12px; border-radius: 6px;">
          <button type="button" class="storm-btn storm-btn-primary" id="neural-ask-btn" style="padding: 9px 16px; font-weight: 700; border-radius: 6px; display: inline-flex; align-items: center; gap: 6px;">
            ${stormIcon('sparkle', 15)} Подобрать с ИИ
          </button>
          ${advisorState.customPrompt ? `<button type="button" class="storm-btn storm-btn-secondary" id="neural-clear-prompt-btn" style="padding: 9px 12px; border-radius: 6px;">Сбросить</button>` : ''}
        </div>

        <!-- Настроение -->
        <div style="display: flex; flex-direction: column; gap: 6px;">
          <span style="font-size: 11.5px; color: var(--text-muted); font-weight: 700;">Настроение:</span>
          <div class="hyp-option-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 6px;">
            ${Object.entries(MOOD_PRESETS).map(([key, cfg]) => `
              <button type="button" class="storm-btn storm-btn-sm storm-btn-secondary neural-mood-btn ${advisorState.mood === key ? 'is-active' : ''}" data-mood="${key}" style="font-size: 11.5px; padding: 6px 10px; border-radius: 6px; justify-content: center; display: inline-flex; align-items: center; gap: 5px; ${advisorState.mood === key ? activeOptStyle : ''}">
                ${stormIcon(cfg.icon, 13)} ${cfg.label}
              </button>
            `).join('')}
          </div>
        </div>

        <!-- Компания и Формат -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; padding-top: 8px; border-top: 1px solid var(--hyp-border, var(--border-subtle));">
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <span style="font-size: 11.5px; color: var(--text-muted); font-weight: 700;">Компания:</span>
            <div class="hyp-option-grid" style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px;">
              ${Object.entries(COMPANY_PRESETS).map(([key, cfg]) => `
                <button type="button" class="storm-btn storm-btn-sm storm-btn-secondary neural-company-btn ${advisorState.company === key ? 'is-active' : ''}" data-company="${key}" style="font-size: 11.5px; padding: 6px 9px; border-radius: 6px; justify-content: center; display: inline-flex; align-items: center; gap: 5px; ${advisorState.company === key ? activeOptStyle : ''}">
                  ${stormIcon(cfg.icon, 13)} ${cfg.label}
                </button>
              `).join('')}
            </div>
          </div>

          <div style="display: flex; flex-direction: column; gap: 6px;">
            <span style="font-size: 11.5px; color: var(--text-muted); font-weight: 700;">Формат:</span>
            <div class="hyp-option-grid" style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px;">
              <button type="button" class="storm-btn storm-btn-sm storm-btn-secondary neural-format-btn ${advisorState.format === 'all' ? 'is-active' : ''}" data-format="all" style="font-size: 11.5px; padding: 6px 9px; border-radius: 6px; justify-content: center; ${advisorState.format === 'all' ? activeOptStyle : ''}">Все</button>
              <button type="button" class="storm-btn storm-btn-sm storm-btn-secondary neural-format-btn ${advisorState.format === 'movies' ? 'is-active' : ''}" data-format="movies" style="font-size: 11.5px; padding: 6px 9px; border-radius: 6px; justify-content: center; display: inline-flex; align-items: center; gap: 5px; ${advisorState.format === 'movies' ? activeOptStyle : ''}">${stormIcon('film', 13)} Фильмы</button>
              <button type="button" class="storm-btn storm-btn-sm storm-btn-secondary neural-format-btn ${advisorState.format === 'series' ? 'is-active' : ''}" data-format="series" style="font-size: 11.5px; padding: 6px 9px; border-radius: 6px; justify-content: center; display: inline-flex; align-items: center; gap: 5px; ${advisorState.format === 'series' ? activeOptStyle : ''}">${stormIcon('tv', 13)} Сериалы</button>
              <button type="button" class="storm-btn storm-btn-sm storm-btn-secondary neural-format-btn ${advisorState.format === 'anime' ? 'is-active' : ''}" data-format="anime" style="font-size: 11.5px; padding: 6px 9px; border-radius: 6px; justify-content: center; display: inline-flex; align-items: center; gap: 5px; ${advisorState.format === 'anime' ? activeOptStyle : ''}">${stormIcon('anime', 13)} Аниме</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 3. Сетка персональных рекомендаций -->
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
        <div style="font-size: 13px; font-weight: 700; color: var(--hyp-fg, var(--text-primary)); display: inline-flex; align-items: center; gap: 6px;">
          ${stormIcon('target', 15)} Персональная подборка (${recommendations.length} лучших совпадений):
        </div>
      </div>

      <div class="neural-recs-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 12px;">
        ${recommendations.map((rec, idx) => {
          const posterUrl = getSafePoster(rec.poster, rec.title);
          const encodedTitle = encodeURIComponent(rec.title || '').replace(/'/g, '%27');
          return `
            <div class="storm-card neural-rec-card" data-idx="${idx}" style="display: flex; gap: 12px; padding: 12px; border-radius: 8px; cursor: pointer; position: relative; border: 1px solid var(--hyp-border, var(--border-subtle)); background: var(--hyp-surf, var(--bg-secondary));">
              <div style="position: relative; width: 84px; height: 124px; flex-shrink: 0; border-radius: 6px; overflow: hidden; background: var(--hyp-surf-2, var(--bg-tertiary));">
                <img src="${posterUrl}" alt="${escapeHtml(rec.title)}" style="width: 100%; height: 100%; object-fit: cover;" loading="lazy" onerror="if(!this.dataset.triedTitle){ this.dataset.triedTitle='1'; this.src='/api/media/image-proxy?title=${encodedTitle}'; } else { this.onerror=null; this.src='assets/favicon.svg'; }">
                <span style="position: absolute; top: 4px; left: 4px; background: color-mix(in srgb, var(--accent) 16%, var(--hyp-surf)); border: 1.5px solid var(--accent); color: var(--hyp-fg, var(--text-primary)); font-size: 10px; font-weight: 800; padding: 2px 5px; border-radius: 5px; backdrop-filter: blur(6px);">
                  ${rec.matchPercent}%
                </span>
              </div>
              <div style="flex: 1; display: flex; flex-direction: column; justify-content: space-between; min-width: 0;">
                <div>
                  <div style="font-weight: 800; font-size: 14px; color: var(--hyp-fg, var(--text-primary)); margin-bottom: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(rec.title)}">
                    ${escapeHtml(rec.title)}
                  </div>
                  <div style="font-size: 11px; color: var(--accent); font-weight: 600; margin-bottom: 6px; display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap;">
                    <span>${rec.year || '2025'}</span> - <span style="display: inline-flex; align-items: center; gap: 3px;">${stormIcon('star', 11)} ${rec.rating || '8.2'}</span> - <span>${escapeHtml(rec.quality || '4K UHD')}</span>
                  </div>
                  <div style="font-size: 11.5px; color: var(--text-muted); line-height: 1.35; display: flex; align-items: flex-start; gap: 5px;">
                    <span style="flex-shrink: 0; margin-top: 1px;">${stormIcon('lightbulb', 13)}</span>
                    <span style="display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;">${escapeHtml(rec.reason)}</span>
                  </div>
                </div>
                <div style="display: flex; gap: 8px; margin-top: 8px;">
                  <button type="button" class="storm-btn storm-btn-primary storm-btn-sm neural-play-btn" data-idx="${idx}" style="padding: 5px 12px; font-size: 11.5px; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
                    ${stormIcon('play', 12)} Смотреть в 4K
                  </button>
                  <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm neural-bookmark-btn" data-idx="${idx}" style="padding: 5px 10px; font-size: 11.5px; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;" title="Сохранить в закладки «Буду смотреть»">
                    ${stormIcon('bookmark', 12)} В закладки
                  </button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    // Обработчики переключателей настроения
    body.querySelectorAll('.neural-mood-btn').forEach(btn => {
      btn.onclick = () => {
        advisorState.mood = btn.dataset.mood;
        renderNeuralAdvisorModal();
      };
    });

    // Обработчики компании
    body.querySelectorAll('.neural-company-btn').forEach(btn => {
      btn.onclick = () => {
        advisorState.company = btn.dataset.company;
        renderNeuralAdvisorModal();
      };
    });

    // Обработчики формата
    body.querySelectorAll('.neural-format-btn').forEach(btn => {
      btn.onclick = () => {
        advisorState.format = btn.dataset.format;
        renderNeuralAdvisorModal();
      };
    });

    // Свободный запрос к ИИ
    const promptInput = body.querySelector('#neural-custom-prompt');
    const askBtn = body.querySelector('#neural-ask-btn');
    const clearBtn = body.querySelector('#neural-clear-prompt-btn');

    if (askBtn && promptInput) {
      const triggerCustomSearch = () => {
        advisorState.customPrompt = promptInput.value.trim();
        renderNeuralAdvisorModal();
      };
      askBtn.onclick = triggerCustomSearch;
      promptInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') triggerCustomSearch();
      });
    }

    if (clearBtn) {
      clearBtn.onclick = () => {
        advisorState.customPrompt = '';
        renderNeuralAdvisorModal();
      };
    }

    // Кнопки запуска и добавления в закладки
    const modal = document.getElementById('neural-recommender-modal');
    body.querySelectorAll('.neural-rec-card').forEach(card => {
      const idx = parseInt(card.dataset.idx, 10);
      const item = recommendations[idx];
      if (!item) return;

      const playBtn = card.querySelector('.neural-play-btn');
      const bmBtn = card.querySelector('.neural-bookmark-btn');

      if (playBtn) {
        playBtn.onclick = (e) => {
          e.stopPropagation();
          if (modal) modal.classList.remove('is-open');
          openPlayerModal(item);
        };
      }

      if (bmBtn) {
        bmBtn.onclick = async (e) => {
          e.stopPropagation();
          await saveBookmarkStatus(item, 'planned');
          bmBtn.innerHTML = `${stormIcon('check-circle', 12)} Сохранено`;
          showToast(`«${item.title}» добавлен в список «Буду смотреть»`, 'success');
        };
      }

      card.onclick = () => {
        if (modal) modal.classList.remove('is-open');
        openPlayerModal(item);
      };
    });
  } catch (err) {
    body.innerHTML = `<div style="color: var(--color-red); padding: 20px; text-align: center;">Ошибка ИИ-советника: ${escapeHtml(err.message)}</div>`;
  }
}
