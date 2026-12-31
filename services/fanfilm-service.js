import * as cheerio from 'cheerio';
import { getCache, setCache } from '../db.js';
import { ensureValidDescription, getCanonicalDescription } from './canonical-descriptions.js';
import {
  resolveCanonicalMediaType,
  resolveCanonicalYear,
  resolveCanonicalGenres,
  resolveCanonicalSeriesSeasonsCount,
  isTrailerMedia,
  isSubtitledSequelMismatch,
  KNOWN_RELEASE_YEARS as INTEL_RELEASE_YEARS
} from './canonical-media-intel.js';
import { getAvailablePlayers } from './kinobox-service.js';
import {
  classifyMediaQuality,
  isCamOrTsText,
  normalizeCanonicalMediaType,
  sanitizeMediaRating
} from './quality-intel.js';

/**
 * Safely parse FanFilm4K card rating without confusing year (2026) or episode count (10/12/14/1718) with ratings.
 */
export function parseFanfilmCardRating(el, isExplicitSeries = false) {
  if (!el || typeof el.find !== 'function') return 0;
  const rawTag = String(el.find('.tag.top-right').first().text() || '').trim();
  const nonRatingTagRe = /(?:сери|сезон|год|\bep\.?\b|episode|season|4k|uhd|fhd|hd|cam|\bts\b|трейлер|скоро|ожидается|\d+\s*[-\u2013]\s*\d+)/i;

  if (rawTag && !nonRatingTagRe.test(rawTag)) {
    const cleanTag = rawTag.replace(',', '.').trim();
    if (!isExplicitSeries && /^\d\.\d{1,2}$/.test(cleanTag)) {
      const tagVal = sanitizeMediaRating(cleanTag, { source: 'fanfilm4k', isSeries: false, allowExactTen: false });
      if (tagVal > 0) return tagVal;
    }
  }

  const explicitNodeText = String(
    el.find('.card__rating, .rating, .kp-rating, .imdb-rating').first().text() || ''
  ).replace(',', '.').trim();
  if (explicitNodeText) {
    const em = explicitNodeText.match(/(\d(?:\.\d{1,2})?)/);
    if (em) {
      const ev = sanitizeMediaRating(em[1], { source: 'fanfilm4k', isSeries: isExplicitSeries, allowExactTen: false });
      if (ev > 0) return ev;
    }
  }

  const fullText = String(el.text() || '');
  const rm = fullText.match(/(?:\u2B50|\u2605|рейтинг\s*(?:кп|imdb)?[:\s]*)\s*(\d(?:[.,]\d{1,2})?)\b/i);
  if (rm) {
    return sanitizeMediaRating(rm[1].replace(',', '.'), { source: 'fanfilm4k', isSeries: isExplicitSeries, allowExactTen: false });
  }
  return 0;
}

/**
 * Рекурсивный сбор переводов и метаданных качества из Stravers fileList (для movie и serial)
 */
function collectStraversTranslations(fileListParsed) {
  const out = [];
  if (!fileListParsed || typeof fileListParsed !== 'object') return out;

  const pushEntry = (t) => {
    if (!t || typeof t !== 'object') return;
    if (t.translation || t.quality || t.uhd !== undefined || t.id_translation !== undefined) {
      out.push({
        id: t.id_translation ?? t.id ?? '',
        name: String(t.translation || t.name || '').trim(),
        translation: String(t.translation || t.name || '').trim(),
        quality: String(t.quality || '').trim(),
        uhd: t.uhd === 1 || t.uhd === true,
        is_uhd: t.uhd === 1 || t.uhd === true
      });
    }
  };

  if (fileListParsed.type === 'serial' && fileListParsed.all && typeof fileListParsed.all === 'object') {
    for (const sObj of Object.values(fileListParsed.all)) {
      if (!sObj || typeof sObj !== 'object') continue;
      for (const epObj of Object.values(sObj)) {
        if (!epObj || typeof epObj !== 'object') continue;
        for (const tr of Object.values(epObj)) {
          pushEntry(tr);
        }
      }
    }
    return out;
  }

  // Формат movie: fileListParsed.all может быть массивом, словарем переводов или вложенным объектом
  const walk = (node, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 4) return;
    if (node.translation !== undefined || node.quality !== undefined || node.id_translation !== undefined) {
      pushEntry(node);
      return;
    }
    const vals = Array.isArray(node) ? node : Object.values(node);
    for (const v of vals) {
      if (v && typeof v === 'object') walk(v, depth + 1);
    }
  };

  if (fileListParsed.all) walk(fileListParsed.all, 0);
  if (out.length === 0 && fileListParsed.translations) walk(fileListParsed.translations, 0);
  if (out.length === 0 && fileListParsed.playlist) walk(fileListParsed.playlist, 0);
  if (out.length === 0) walk(fileListParsed, 0);
  return out;
}

const BASE_URL = 'https://v17.fanfilm4k.media';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

const FANFILM_PLAYER_HOST_REGEX = /(?:^|\.)(?:[a-z0-9-]*stravers[a-z0-9-]*|[a-z0-9-]*fanfilm4k[a-z0-9-]*|[a-z0-9-]*transfusion[a-z0-9-]*|[a-z0-9-]*standoffyc[a-z0-9-]*|[a-z0-9-]*allplay[a-z0-9-]*)\.[a-z]{2,}$/i;

/**
 * Проверяет, принадлежит ли URL хосту плеера/балансера FanFilm4K
 * (stravers, fanfilm4k, transfusion, standoffyc, allplay)
 */
export function isFanfilmPlayerHost(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  const normalized = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  try {
    const host = new URL(normalized).hostname.toLowerCase();
    if (!host) return false;
    return (
      host.includes('stravers') ||
      host.includes('fanfilm4k') ||
      host.includes('transfusion') ||
      host.includes('standoffyc') ||
      host.includes('allplay') ||
      FANFILM_PLAYER_HOST_REGEX.test(host)
    );
  } catch {
    const lower = trimmed.toLowerCase();
    return (
      lower.includes('stravers') ||
      lower.includes('fanfilm4k') ||
      lower.includes('transfusion') ||
      lower.includes('standoffyc') ||
      lower.includes('allplay')
    );
  }
}


/**
 * Надежное извлечение числового ID новости FanFilm4K с защитой от склейки домена (v17 + 4k + id -> 17482856)
 */
export function extractFanfilmId(idOrUrl) {
  if (!idOrUrl) return '';
  const s = String(idOrUrl).trim();
  if (/^174(\d{4,6})$/.test(s)) {
    return s.slice(3); // Размундштуковываем склеенный ID (v17 + 4k + 82856 -> 82856)
  }
  const match = s.match(/(?:^|\/)(\d{2,7})(?:[-_.]|$)/);
  if (match) return match[1];
  if (/^\d{2,7}$/.test(s)) return s;
  return '';
}

export async function fetchHtml(url, options = {}) {
  const headers = {
    'User-Agent': USER_AGENT,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
    ...options.headers
  };

  const tryUrls = [];
  let cleanUrl = String(url || '').replace(/v1[4-68]\.fanfilm4k\.media/gi, 'v17.fanfilm4k.media');
  tryUrls.push(cleanUrl);

  const mirrors = ['v17'];
  for (const m of mirrors) {
    const domain = `https://${m}.fanfilm4k.media`;
    const rep = cleanUrl.replace(/https:\/\/[^\/]+/, domain);
    if (!tryUrls.includes(rep)) {
      tryUrls.push(rep);
    }
  }

  // Для числовых ID новостей DLE добавляем прямой URL /ID-.html
  const numMatch = url.match(/(\d{3,7})/);
  if (numMatch) {
    tryUrls.push(`https://v17.fanfilm4k.media/${numMatch[1]}-.html`);
  }

  const uniqueUrls = Array.from(new Set(tryUrls)).slice(0, 3);
  for (const curUrl of uniqueUrls) {
    try {
      const response = await fetch(curUrl, {
        signal: AbortSignal.timeout(options.timeout || 4500),
        ...options,
        headers
      });
      if (response.ok) {
        const text = await response.text();
        if (text && text.length > 400 && !text.includes('<title>403 Forbidden</title>') && !text.includes('<title>404 Not Found</title>')) {
          return text;
        }
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  throw new Error(`Ошибка запроса FanFilm4K: ${url}`);
}

export const KNOWN_RELEASE_YEARS = {
  // Новинки 2025-2027
  'проект конец света': '2026',
  'проект «конец света»': '2026',
  'закулисье реальности': '2026',
  'я не киллер': '2023',
  'hit man': '2023',
  'хищник: планета смерти': '2025',
  'хищник планета смерти': '2025',
  'планета смерти': '2025',
  'мэйдэй': '2026',
  'mayday': '2026',
  'человек-паук: новый день': '2026',
  'человек паук новый день': '2026',
  'spider-man: brand new day': '2026',
  'spider-man 4': '2026',
  'аватар: пламя и пепел': '2025',
  'аватар 3: пламя и пепел': '2025',
  'аватар 3': '2025',
  'хитрый койот': '2026',
  'зверополис 2': '2025',
  'миньоны и монстры': '2026',
  'бэтмен: падение рыцаря': '2026',
  'бэтмен падение рыцаря': '2026',
  'аватар аанг: последний маг воздуха': '2026',
  'легенда об аанге': '2026',
  'прыгуны': '2026',
  'человек-бензопила. фильм: история резе': '2025',
  'человек-бензопила: история резе': '2025',
  'история резе': '2025',
  'робоцып. спецвыпуск adult swim': '2026',
  'goat: мечтай по-крупному': '2026',
  'история игрушек 5': '2026',
  'одиссея': '2026',
  'мандалорец и грогу': '2026',
  'мстители: судный день': '2026',
  'мстители: секретные войны': '2027',
  'бэтмен. часть 2': '2026',
  'бэтмен 2': '2026',
  'дэдпул и росомаха': '2024',
  'дюна: часть вторая': '2024',
  'гладиатор 2': '2024',
  'дикий робот': '2024',
  'головоломка 2': '2024',
  'кунг-фу панда 4': '2024',

  // Мультфильмы и классика
  'тачки 1': '2006',
  'тачки': '2006',
  'тачки 2': '2011',
  'тачки 3': '2017',
  'суперсемейка': '2004',
  'суперсемейка 2': '2018',
  'кот в сапогах': '2011',
  'кот в сапогах 2: последнее желание': '2022',
  'кот в сапогах 2': '2022',
  'angry birds в кино': '2016',
  'angry birds 2 в кино': '2019',
  'скуби-ду: шалость или сладость': '2022',
  'зверополис': '2016',
  'человек-паук: через вселенные': '2018',
  'человек-паук: паутина вселенных': '2023',
  'человек-паук: за пределами вселенных': '2026',
  'властелин колец: война рохирримов': '2024',
  'война рохирримов': '2024',
  'братья вентура: сияющая кровь сердца бабуина': '2023',
  'меч в камне': '1963',
  'турбо': '2013',
  'делай ноги': '2006',
  'делай ноги 2': '2011',
  'босс-молокосос': '2017',
  'босс-молокосос 2': '2021',
  'храбрая сердцем': '2012',
  'спящая красавица': '1959',
  'стальной гигант': '1999',
  'ледниковый период': '2002',
  'ледниковый период 2: глобальное потепление': '2006',
  'ледниковый период 3: эра динозавров': '2009',
  'ледниковый период 4: континентальный дрейф': '2012',
  'ледниковый период 5: столкновение неизбежно': '2016',
  'геркулес': '1997',
  'ральф': '2012',
  'ральф против интернета': '2018',
  'семейка крудс': '2013',
  'семейка крудс 2: новоселье': '2020',
  'холодное сердце': '2013',
  'холодное сердце 2': '2019',
  'в поисках немо': '2003',
  'в поисках дори': '2016',
  'рапунцель: запутанная история': '2010',
  'базз лайтер': '2022',
  'история игрушек': '1995',
  'история игрушек 2': '1999',
  'история игрушек 3: большой побег': '2010',
  'история игрушек 4': '2019',
  'монстры на каникулах': '2012',
  'монстры на каникулах 2': '2015',
  'монстры на каникулах 3: море зовёт': '2018',
  'монстры на каникулах 4: трансформания': '2022',
  'миньоны': '2015',
  'миньоны: грювитация': '2022',
  'гадкий я': '2010',
  'гадкий я 2': '2013',
  'гадкий я 3': '2017',
  'гадкий я 4': '2024',
  'кунг-фу панда': '2008',
  'кунг-фу панда 2': '2011',
  'кунг-фу панда 3': '2016',
  'шрек': '2001',
  'шрек 2': '2004',
  'шрек третий': '2007',
  'шрек навсегда': '2010',
  'как приручить дракона': '2010',
  'как приручить дракона 2': '2014',
  'как приручить дракона 3': '2019',
  'рататуй': '2007',
  'вверх': '2009',
  'валли': '2008',
  'король лев': '1994',
  'головоломка': '2015',
  'тайная жизнь домашних животных': '2016',
  'тайная жизнь домашних животных 2': '2019',
  'миграция': '2023',
  'моана': '2016',
  'моана 2': '2024',

  // Фильмы
  'троя': '2004',
  'начало': '2010',
  'королевство': '2007',
  'интерстеллар': '2014',
  'темный рыцарь': '2008',
  'тёмный рыцарь': '2008',
  'темный рыцарь: возрождение легенды': '2012',
  'бэтмен: начало': '2005',
  'гладиатор': '2000',
  'матрица': '1999',
  'матрица: перезагрузка': '2003',
  'матрица: революция': '2003',
  'титаник': '1997',
  'аватар': '2009',
  'аватар: путь воды': '2022',
  'человек-паук': '2002',
  'человек-паук 2': '2004',
  'человек-паук 3: враг в отражении': '2007',
  'новый человек-паук': '2012',
  'новый человек-паук: высокое напряжение': '2014',
  'человек-паук: возвращение домой': '2017',
  'человек-паук: вдали от дома': '2019',
  'человек-паук: нет пути домой': '2021',

  // Фильмы с числами и годами в названиях (строгая фиксация реального года)
  'бегущий по лезвию 2049': '2017',
  'бегущий по лезвию': '1982',
  'blade runner 2049': '2017',
  'blade runner': '1982',
  'космическая одиссея 2001': '1968',
  '2001: космическая одиссея': '1968',
  '2010: год вступления в контакт': '1984',
  '2012': '2009',
  '1917': '2019',
  '1922': '2017',
  '1941': '1979',
  '1944': '2015',
  '1984': '1984',
  '1408': '2007',
  'киберпанк 2077': '2022',
  'смертельная гонка 2000': '1975',

  // Звёздные войны
  'звёздные войны: видения': '2021',
  'звездные войны: видения': '2021',
  'звёздные войны: видение': '2021',
  'звездные войны: видение': '2021',
  'star wars: visions': '2021',
  'изгой-один: звёздные войны. истории': '2016',
  'изгой-один': '2016',
  'изгой один': '2016',
  'rogue one: a star wars story': '2016',
  'rogue one': '2016',
  'звёздные войны: эпизод 1 - скрытая угроза': '1999',
  'звёздные войны: эпизод 2 - атака клонов': '2002',
  'звёздные войны: эпизод 3 - месть ситхов': '2005',
  'звёздные войны: эпизод 4 - новая надежда': '1977',
  'звёздные войны: эпизод 5 - империя наносит ответный удар': '1980',
  'звёздные войны: эпизод 6 - возвращение джедая': '1983',
  'звёздные войны: эпизод 7 - пробуждение силы': '2015',
  'звёздные войны: эпизод 8 - последние джедаи': '2017',
  'звёздные войны: эпизод 9 - скайуокер. восход': '2019',
  'хан соло: звёздные войны. истории': '2018',
  'звёздные войны: скрытая угроза': '1999',
  'звёздные войны: новая надежда': '1977',
  'звёздные войны': '1977',
  'star wars': '1977',

  // Гарри Поттер
  'гарри поттер и философский камень': '2001',
  'гарри поттер и тайная комната': '2002',
  'гарри поттер и узник азкабана': '2004',
  'гарри поттер и кубок огня': '2005',
  'гарри поттер и орден феникса': '2007',
  'гарри поттер и принц-полукровка': '2009',
  'гарри поттер и дары смерти: часть 1': '2010',
  'гарри поттер и дары смерти: часть 2': '2011',
  'гарри поттер': '2001',
  'harry potter': '2001',

  // Властелин Колец и Хоббит
  'властелин колец: братство кольца': '2001',
  'властелин колец: две крепости': '2002',
  'властелин колец: возвращение короля': '2003',
  'властелин колец': '2001',
  'хоббит: нежданное путешествие': '2012',
  'хоббит: пустошь смауга': '2013',
  'хоббит: битва пяти воинств': '2014',

  // Пираты Карибского моря
  'пираты карибского моря: проклятие черной жемчужины': '2003',
  'пираты карибского моря: проклятие чёрной жемчужины': '2003',
  'пираты карибского моря: сундук мертвеца': '2006',
  'пираты карибского моря: на краю света': '2007',
  'пираты карибского моря: на странных берегах': '2011',
  'пираты карибского моря: мертвецы не рассказывают сказки': '2017',
  'пираты карибского моря': '2003',

  // Marvel & DC
  'мстители': '2012',
  'мстители: эра альтрона': '2015',
  'мстители: война бесконечности': '2018',
  'мстители: финал': '2019',
  'железный человек': '2008',
  'железный человек 2': '2010',
  'железный человек 3': '2013',
  'тор': '2011',
  'тор 2: царство тьмы': '2013',
  'тор: рагнарёк': '2017',
  'тор: любовь и гром': '2022',
  'первый мститель': '2011',
  'первый мститель: другая война': '2014',
  'первый мститель: противостояние': '2016',
  'доктор стрэндж': '2016',
  'доктор стрэндж: в мультивселенной безумия': '2022',
  'стражи галактики': '2014',
  'стражи галактики. часть 2': '2017',
  'стражи галактики. часть 3': '2023',
  'дюна': '2021',

  // Терминатор, Чужой, Хищник
  'терминатор': '1984',
  'терминатор 2: судный день': '1991',
  'терминатор 2': '1991',
  'терминатор 3: восстание машин': '2003',
  'терминатор: да придет спаситель': '2009',
  'терминатор: генезис': '2015',
  'терминатор: темные судьбы': '2019',
  'чужой': '1979',
  'чужие': '1986',
  'чужой 3': '1992',
  'чужой: воскрешение': '1997',
  'прометей': '2012',
  'чужой: завет': '2017',
  'чужой: ромул': '2024',
  'хищник': '1987',
  'хищник 2': '1990',
  'хищники': '2010',
  'хищник: добыча': '2022',
  'парк юрского периода': '1993',
  'мир юрского периода': '2015',
  'мир юрского периода 2': '2018',
  'мир юрского периода: господство': '2022',

  // Культовое кино
  'назад в будущее': '1985',
  'назад в будущее 2': '1989',
  'назад в будущее 3': '1990',
  'один дома': '1990',
  'один дома 2: затерянный в нью-йорке': '1992',
  'криминальное чтиво': '1994',
  'бойцовский клуб': '1999',
  'побег из шоушенка': '1994',
  'зеленая миля': '1999',
  'зелёная миля': '1999',
  'форрест гамп': '1994',
  'леон': '1994',
  'пятый элемент': '1997',
  'эйс вентура: розыск домашних животных': '1994',
  'эйс вентура 2: когда зовет природа': '1995',
  'эйс вентура': '1994',
  'маска': '1994',
  'шоу трумана': '1998',
  'тупой и еще тупее': '1994',
  'вечное сияние чистого разума': '2004',
  'брюс всемогущий': '2003',
  'лжец, лжец': '1997',
  'остров проклятых': '2010',
  'волк с уолл-стрит': '2013',
  'отступники': '2006',
  'поймай меня, если сможешь': '2002',
  'омерзительная восьмерка': '2015',
  'джанго освобожденный': '2012',
  'бесславные ублюдки': '2009',
  'убить билла': '2003',
  'убить билла 2': '2004',
  'бешеные псы': '1992',

  // Аниме
  'сад изящных слов': '2013',
  'призрак в доспехах': '1995',
  'акира': '1988',
  'форма голоса': '2016',
  'твоё имя': '2016',
  'твое имя': '2016',
  'дитя погоды': '2019',
  'судзумэ, закрывающая двери': '2022',
  'судзумэ': '2022',
  'ходячий замок': '2004',
  'унесённые призраками': '2001',
  'унесенные призраками': '2001',
  'мой сосед тоторо': '1988',
  'принцесса мононоке': '1997',
  'ветер крепчает': '2013',
  'навсикая из долины ветров': '1984',
  'могила светлячков': '1988',
  'шепот сердца': '1995',
  'рыбка поньо на утесе': '2008'
};

export function resolveMediaYear(title = '', link = '', poster = '', tagYear = '') {
  const cleanT = String(title || '').toLowerCase().replace(/ё/g, 'е').replace(/[\(\[\{].*?[\)\]\}]/g, '').trim();
  if (/зв[её]здные\s+войны\s*:\s*видени[яе]|star\s+wars\s*:\s*visions/i.test(String(title || ''))) {
    return '2021';
  }
  const exactOnlyRoots = new Set([
    'звёздные войны', 'звездные войны', 'star wars', 'гарри поттер', 'harry potter',
    'властелин колец', 'пираты карибского моря', 'мстители', 'железный человек', 'тор',
    'первый мститель', 'доктор стрэндж', 'стражи галактики', 'дюна', 'терминатор',
    'чужой', 'чужие', 'прометей', 'хищник', 'хищники', 'парк юрского периода',
    'мир юрского периода', 'назад в будущее', 'один дома', 'леон', 'маска', 'убить билла'
  ]);
  const sortedEntries = Object.entries(KNOWN_RELEASE_YEARS).sort((a, b) => b[0].length - a[0].length);
  for (const [key, yr] of sortedEntries) {
    const cleanKey = key.replace(/ё/g, 'е');
    if (exactOnlyRoots.has(cleanKey) || exactOnlyRoots.has(key)) {
      if (cleanT === cleanKey) return yr;
      continue;
    }
    if (cleanT === cleanKey || cleanT.startsWith(cleanKey + ' ') || cleanT.startsWith(cleanKey + ':')) {
      return yr;
    }
  }

  // 1. Из ссылки FanFilm4K: e.g. -(\d{4})\.html или -(\d{4})-
  if (link) {
    const lm = String(link).match(/(?:-|_|\/|\b)(19\d\d|20\d\d)(?:\.html|\/|$)/) ||
               String(link).match(/-(\d{4})(?:-|\.html)/);
    if (lm) {
      const parsedYr = parseInt(lm[1], 10);
      if (parsedYr >= 1920 && parsedYr <= 2030) {
        return lm[1];
      }
    }
  }

  // 2. Из тега .tag.top-left
  if (tagYear) {
    const tm = String(tagYear).match(/\b(19\d\d|20\d\d)\b/);
    if (tm) return tm[1];
  }

  // 3. Из заголовка (только если год реальный: от 1920 до 2028)
  const ym = String(title || '').match(/[\(\[]\s*(\d{4})\s*[\)\]]/) ||
             String(title || '').match(/\b(19\d\d|20\d\d)\b/);
  if (ym) {
    const yrNum = parseInt(ym[1], 10);
    if (yrNum >= 1920 && yrNum <= 2028 && yrNum !== 2049 && yrNum !== 2077 && yrNum !== 2000 && yrNum !== 2001 && yrNum !== 2010 && yrNum !== 2012 && yrNum !== 1984 && yrNum !== 1917) {
      return ym[1];
    }
  }

  return '';
}

export function isAnimeLinkOrTitle(title = '', link = '', category = '') {
  const t = `${title} ${link} ${category}`.toLowerCase();
  if (t.includes('-anime.html') || t.includes('/anime/') || t.includes('аниме') || t.includes('anime')) return true;
  const animeKeywords = [
    'человек-бензопила', 'chainsaw man', 'резе', 'reze',
    'сад изящных слов', 'garden of words', 'kotonoha no niwa',
    'призрак в доспехах', 'ghost in the shell',
    'война рохирримов', 'war of the rohirrim',
    'форма голоса', 'silent voice', 'koe no katachi',
    'твоё имя', 'твое имя', 'your name', 'kimi no na wa',
    'судзумэ', 'suzume',
    'ходячий замок', 'howl\'s moving castle',
    'унесённые призраками', 'унесенные призраками', 'spirited away',
    'мой сосед тоторо', 'my neighbor totoro',
    'принцесса мононоке', 'princess mononoke',
    'ветер крепчает', 'wind rises',
    'акира', 'akira',
    'евангелион', 'evangelion',
    'клинок, рассекающий', 'клинок рассекающий', 'demon slayer',
    'магическая битва', 'jujutsu kaisen',
    'атака титанов', 'attack on titan'
  ];
  return animeKeywords.some(kw => t.includes(kw));
}

export const FANFILM_PINNED_CAROUSEL_IDS = new Set([
  '2699', '3303', '2955', '2602', '2927', '3398', '3999', '3324', '2907',
  '13962', '73057', '4165', '3319', '80233', '75166', '81746', '4066', '82029', '70512'
]);

/**
 * Парсинг списка медиа карточек из HTML FanFilm4K
 */
function parseMediaList(html, { category = 'popular', page = 1 } = {}) {
  const $ = cheerio.load(html);
  const items = [];

  // Исключаем сквозную карусель сайта (.carou, #owl-carou) для всех страниц категорий и пагинации,
  // чтобы исключить повторение 24 карточек верхнего сквозного слайдера сайта
  if (category !== 'popular' || page > 1) {
    $('.carou, #owl-carou, .top, [class*="carou"], [id*="carou"]').remove();
  }

  let selector = '#dle-content .card';
  if ($('#dle-content .card').length === 0) {
    selector = '.card';
  }
  if (category === 'popular' && page === 1) {
    selector = '.top, ' + selector;
  }

  $(selector).each((_, element) => {
    const el = $(element);
    
    // Ссылка на страницу фильма
    let link = el.attr('href') || el.find('a').first().attr('href') || '';
    if (!link) return;
    if (link.startsWith('/')) link = `${BASE_URL}${link}`;

    // ID новости FanFilm4K
    const idMatch = link.match(/\/(\d+)-/);
    const id = idMatch ? idMatch[1] : link;

    // Название
    let rawTitle = el.find('.infoca a').first().text().trim() ||
                el.find('.top__title, .card__title, .poster__title, h2, h3').first().text().trim();
    if (!rawTitle) {
      rawTitle = el.find('img').first().attr('alt') || el.find('img').first().attr('title') || '';
    }
    if (!rawTitle) return;

    const isExplicitSeries = /\(?(?:сериал|дорама|все сезоны|сезон)\)?/i.test(rawTitle) || /\/(?:serials?|dorama)\//i.test(link);

    // Очистка от "постер 4К", "постер", "4K", "смотреть"
    let title = rawTitle
      .replace(/\s*постер\s*(?:4[kк]|hd|uhd)?/gi, '')
      .replace(/\s*[\(\[]?\s*4[KkКк]\s*(?:Ultra\s*HD|UHD)?\s*[\)\]]?/gi, '')
      .replace(/\s*\(?(?:фильм|сериал)\)?\s*$/i, '')
      .replace(/\s*смотреть(?:\s+онлайн)?/gi, '')
      .trim();

    if (/^зв[её]здные\s+войны\s*:\s*видени[яе]/i.test(title)) {
      title = 'Звёздные Войны: Видения';
    }

    // Исключаем трейлеры, тизеры, промо и незавершенные концепты
    if (isTrailerMedia({
      title: rawTitle,
      original_title: title,
      category,
      source: 'fanfilm4k'
    })) {
      return;
    }

    // Картинка постера
    let poster = el.find('img').first().attr('data-src') || el.find('img').first().attr('src') || '';
    if (poster && poster.startsWith('/')) poster = `${BASE_URL}${poster}`;

    // Лейбл 4K / Качество: точная проверка CAM/TS по границам слов (без ложных срабатываний и без фейкового 4K на TS)
    const elAllText = el.text();
    const cardQualityTag = el.find('.tag.quality, .card__quality, .quality, .tag.bottom-left, .tag.bottom-right').text().trim();
    const isCamOrTsCard = isCamOrTsText(elAllText) || isCamOrTsText(rawTitle) || isCamOrTsText(title);
    const isUpcomingText = /ожидается|скоро|в кино|премьера|трейлер/i.test(elAllText) || /ожидается|скоро|премьера/i.test(title);
    const tagLeft = el.find('.tag.top-left, .card__year, .top__year').first().text().trim();
    const realYear = resolveCanonicalYear(title, link, poster, tagLeft);
    const numYr = parseInt(realYear || String(new Date().getFullYear()), 10);
    const isFutureYear = numYr > new Date().getFullYear();
    const isUpcoming = Boolean(isUpcomingText || isFutureYear || (numYr >= new Date().getFullYear() && /ожидается|скоро/i.test(elAllText)));

    // 100% исключение невышедших релизов и карточек-анонсов с одними трейлерами
    if (isUpcoming) {
      return;
    }

    // Рейтинг (строго с защитой от попадания года 2026 и номера серии 10/12/14/1718 из .tag.top-right)
    const parsedCardRating = parseFanfilmCardRating(el, isExplicitSeries);

    // Жанры из карточки HTML или канонической базы
    const rawCardGenres = el.find('.card__genre, .card__cat, .cat, .category, .tags a, a[href*="genre"], a[href*="xfsearch"]').text().trim();
    const genres = resolveCanonicalGenres(title, isExplicitSeries ? 'series' : category, '', rawCardGenres);
    if (isExplicitSeries && !genres.includes('Сериал')) {
      genres.push('Сериал');
    }

    // Классификация типа медиа с защитой от ошибок
    const mediaType = normalizeCanonicalMediaType(
      resolveCanonicalMediaType(title, link, isExplicitSeries ? 'series' : category, genres, { isSeries: isExplicitSeries })
    );

    const isEpisodicCard = ['series', 'cartoon-series', 'anime-series', 'show'].includes(mediaType);
    const curYrCard = new Date().getFullYear();
    const releasedPreCurrentYear = Boolean(realYear && parseInt(realYear, 10) > 1900 && parseInt(realYear, 10) < curYrCard);
    const has4kCardMarker = !isCamOrTsCard && /\b(4[kк]|2160p|uhd|ultra\s*hd)\b/i.test(`${rawTitle} ${cardQualityTag}`);
    let cardRawQuality = isCamOrTsCard
      ? (cardQualityTag || (/\b(ts|hdts|telesync)\b|телесинк|(?<![а-яё])тс(?![а-яё])/i.test(`${elAllText} ${rawTitle}`) ? 'TS' : 'CAMRip'))
      : (cardQualityTag || (has4kCardMarker ? '4K UHD' : ''));
    if (!isCamOrTsCard && !isUpcoming && !cardRawQuality && (isEpisodicCard || releasedPreCurrentYear)) {
      cardRawQuality = '1080p FHD';
    }
    const cardQualityInfo = classifyMediaQuality({
      rawQuality: cardRawQuality,
      title: rawTitle,
      uhdFlag: has4kCardMarker,
      isSeries: isEpisodicCard,
      mediaType,
      source: 'fanfilm4k'
    });
    const is4K = cardQualityInfo.is_verified_4k;
    const quality = cardQualityInfo.quality_badge || '';

    // Проверяем дубликаты и исключаем сквозную карусель сайта
    if ((category !== 'popular' || page > 1) && FANFILM_PINNED_CAROUSEL_IDS.has(String(id))) {
      return;
    }
    if (!items.some(it => it.id === id)) {
      setCache('fanfilm4k', `item_link_${id}`, link, 86400 * 7); // Кэшируем ссылку на неделю
      const cachedDet = getCache('fanfilm4k', `details_v5_${id}`) || getCache('fanfilm4k', `details_v4_${id}`);
      const resolvedDesc = (cachedDet && cachedDet.description && cachedDet.description.length >= 55)
        ? cachedDet.description
        : (getCanonicalDescription(title, cachedDet?.original_title || '') || '');
      const cachedSafeRating = sanitizeMediaRating(cachedDet?.rating, { source: 'fanfilm4k', isSeries: isEpisodicCard, allowExactTen: false });
      items.push({
        id: String(id),
        source: 'fanfilm4k',
        title,
        original_title: cachedDet?.original_title || '',
        link,
        poster,
        raw_quality: cardRawQuality,
        quality,
        quality_tier: cardQualityInfo.quality_tier,
        quality_badge: cardQualityInfo.quality_badge,
        quality_label: cardQualityInfo.quality_label,
        quality_rank: cardQualityInfo.quality_rank,
        is_cam_or_ts: cardQualityInfo.is_cam_or_ts,
        is_verified_4k: cardQualityInfo.is_verified_4k,
        quality_verified: cardQualityInfo.quality_tier !== 'unknown',
        quality_info: cardQualityInfo,
        is4K,
        is_upcoming: isUpcoming,
        year: realYear || cachedDet?.year || '',
        rating: parsedCardRating || cachedSafeRating || 0,
        genres,
        media_type: mediaType,
        ...(resolvedDesc ? { description: resolvedDesc } : {})
      });
    }
  });

  return items;
}

/**
 * Получение каталога по категориям
 */
export async function getFanFilmCatalog(category = 'popular', page = 1) {
  const cacheKey = `catalog_v4_${category}_page_${page}`;
  const cached = getCache('fanfilm4k', cacheKey);
  if (cached) return cached;

  let path = '';
  switch (category) {
    case 'new':
      path = page === 1 ? '/' : `/page/${page}/`;
      break;
    case 'movies':
      path = page === 1 ? '/4kfilmy/' : `/4kfilmy/page/${page}/`;
      break;
    case 'series':
      path = page === 1 ? '/fan-serials/' : `/fan-serials/page/${page}/`;
      break;
    case '4k':
      path = page === 1 ? '/4k-films/' : `/4k-films/page/${page}/`;
      break;
    case 'cartoons':
      path = page === 1 ? '/multfilmy-4k/' : `/multfilmy-4k/page/${page}/`;
      break;
    case 'cartoon-series':
      path = page === 1 ? '/multserialy/' : `/multserialy/page/${page}/`;
      break;
    case 'popular':
    default:
      path = page === 1 ? '/' : `/page/${page}/`;
      break;
  }

  try {
    const html = await fetchHtml(`${BASE_URL}${path}`);
    const items = parseMediaList(html, { category, page });

    const $ = cheerio.load(html);
    let parsedTotalPages = null;
    $('.navigation a, .nav_ext a, .pages a').each((_, el) => {
      const txt = $(el).text().trim();
      const num = parseInt(txt, 10);
      if (!isNaN(num) && num > 0 && (parsedTotalPages === null || num > parsedTotalPages)) {
        parsedTotalPages = num;
      }
      const href = $(el).attr('href') || '';
      const m = href.match(/\/page\/(\d+)\//);
      if (m) {
        const p = parseInt(m[1], 10);
        if (p > 0 && (parsedTotalPages === null || p > parsedTotalPages)) {
          parsedTotalPages = p;
        }
      }
    });

    const result = {
      page,
      category,
      total_pages: parsedTotalPages,
      total_items: parsedTotalPages ? parsedTotalPages * Math.max(1, items.length) : items.length,
      items
    };

    setCache('fanfilm4k', cacheKey, result, 1800); // 30 минут
    return result;
  } catch (err) {
    console.error(`[FanFilm4K] Ошибка получения каталога ${category}:`, err.message);
    return { page, category, total_pages: null, total_items: 0, items: [] };
  }
}

/**
 * Поиск по названию в FanFilm4K
 */
export async function searchFanFilm(query) {
  if (!query || !query.trim()) return [];

  const cleanQuery = query.trim();
  const queryWithoutSeason = cleanQuery
    .replace(/\s*[\(\[]?\s*\d+\s*(?:-?[йяе]|ый|ой)?\s*сезон\s*[\)\]]?/gi, '')
    .replace(/\s*[\(\[]?\s*season\s*\d+\s*[\)\]]?/gi, '')
    .replace(/\s*[\(\[]?\s*4[KkКк]\s*[\)\]]?/gi, '')
    .trim();

  // Поддержка поиска по прямой ссылке на новость FanFilm4K
  if (/fanfilm4k\.media\/(\d+)[^\s]*/i.test(cleanQuery)) {
    const details = await getFanFilmDetails(cleanQuery);
    if (details) {
      return [{
        id: details.id,
        source: 'fanfilm4k',
        title: details.title,
        original_title: details.original_title || '',
        link: cleanQuery,
        poster: details.poster,
        quality: details.quality || (details.is4K ? '4K Ultra HD' : '1080p Full HD'),
        is4K: Boolean(details.is4K),
        is_upcoming: Boolean(details.is_upcoming),
        year: details.year || resolveMediaYear(details.title, cleanQuery, details.poster) || '',
        rating: sanitizeMediaRating(details.rating, { source: 'fanfilm4k', allowExactTen: false }) || 0,
        media_type: details.media_type || 'movie',
        description: details.description || ensureValidDescription(details) || ''
      }];
    }
  }

  const cacheKey = `search_${cleanQuery.toLowerCase()}`;
  const cached = getCache('fanfilm4k', cacheKey);
  if (cached) return cached;

  try {
    const performSearch = async (term) => {
      const formData = new URLSearchParams();
      formData.append('do', 'search');
      formData.append('subaction', 'search');
      formData.append('story', term);

      const html = await fetchHtml(`${BASE_URL}/index.php?do=search`, {
        method: 'POST',
        body: formData,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        }
      });
      return parseMediaList(html, { category: 'search', page: 1 });
    };

    let items = await performSearch(cleanQuery);
    if ((!items || items.length === 0) && queryWithoutSeason && queryWithoutSeason !== cleanQuery) {
      items = await performSearch(queryWithoutSeason);
    }

    items = (items || []).filter(it => it && !isTrailerMedia(it));
    items.sort((a, b) => {
      const aMismatch = isSubtitledSequelMismatch(cleanQuery, a.title);
      const bMismatch = isSubtitledSequelMismatch(cleanQuery, b.title);
      if (aMismatch !== bMismatch) return aMismatch ? 1 : -1;
      return 0;
    });

    // Гарантируем присутствие фильма «Видения» (2015, https://v17.fanfilm4k.media/19137-videnija-2015.html),
    // который находится глубже 1-й страницы выдачи DLE при поиске по слову «Видения»
    const normQ = cleanQuery.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/gi, ' ').trim();
    if (normQ === 'видения' || normQ === 'видения 2015' || normQ === 'visions' || normQ === 'visions 2015') {
      const v2015Link = `${BASE_URL}/19137-videnija-2015.html`;
      setCache('fanfilm4k', 'item_link_19137', v2015Link, 86400 * 30);
      if (!items.some(it => String(it.id) === '19137' || String(it.link || '').includes('19137-videnija-2015'))) {
        items.push({
          id: '19137',
          source: 'fanfilm4k',
          title: 'Видения',
          original_title: 'Visions',
          link: v2015Link,
          fanfilm_4k_url: v2015Link,
          poster: `${BASE_URL}/uploads/posts/2022-06/770693_1654138922.jpg`,
          quality: '',
          is4K: false,
          is_verified_4k: false,
          quality_verified: false,
          is_upcoming: false,
          year: '2015',
          rating: 6.1,
          kp_id: '770693',
          tmdb_id: '353686',
          lift_id: '31648',
          genres: ['Ужасы', 'Триллер', 'Детектив', 'Драма'],
          media_type: 'movie'
        });
      }
    }

    setCache('fanfilm4k', cacheKey, items, 900); // 15 минут
    return items;
  } catch (err) {
    console.error(`[FanFilm4K] Ошибка поиска по запросу "${query}":`, err.message);
    if (queryWithoutSeason && queryWithoutSeason !== cleanQuery) {
      try {
        const fallbackItems = await performSearch(queryWithoutSeason);
        return fallbackItems || [];
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    }
    return [];
  }
}

/**
 * Получение детальной страницы фильма / сериала и плееров
 */
export async function getFanFilmDetails(idOrUrl) {
  if (!idOrUrl || idOrUrl === 'undefined' || idOrUrl === 'null' || String(idOrUrl).trim() === '') {
    return null;
  }
  const cleanId = extractFanfilmId(idOrUrl);
  let url = String(idOrUrl).trim().replace(/v1[4-68]\.fanfilm4k\.media/gi, 'v17.fanfilm4k.media');
  if (!url.startsWith('http')) {
    const knownIdSlugMap = {
      '19137': `${BASE_URL}/19137-videnija-2015.html`,
      '70681': `${BASE_URL}/70681-videnija-film.html`,
      '80130': `${BASE_URL}/80130-zvezdnye-vojny-videnie-anime-serial.html`,
      '82035': `${BASE_URL}/82035-zvezdnye-vojny-videnija-devjatyj-dzhedaj-multserial.html`,
      '82856': `${BASE_URL}/82856-obitel-zla-film.html`,
      '2359': `${BASE_URL}/2359-obitel-zla-poslednjaja-glava-2016.html`,
      '2352': `${BASE_URL}/2352-obitel-zla-2002.html`
    };
    const lookupKey = cleanId || String(idOrUrl);
    const cachedLink = knownIdSlugMap[lookupKey] || getCache('fanfilm4k', `item_link_${lookupKey}`);
    if (cachedLink) {
      url = cachedLink.replace(/v1[4-68]\.fanfilm4k\.media/gi, 'v17.fanfilm4k.media');
    } else if (lookupKey.includes('-')) {
      url = `${BASE_URL}/${lookupKey.replace(/\.html$/i, '')}.html`;
    } else {
      url = `${BASE_URL}/${lookupKey}-.html`;
    }
  }

  const cacheKey = `details_v5_${idOrUrl}`;
  const cached = getCache('fanfilm4k', cacheKey);
  if (cached) return cached;

  try {
    const html = await fetchHtml(url);
    const $ = cheerio.load(html);

    const title = $('h1').first().text().trim() || $('title').text().replace(/смотреть онлайн.*/i, '').trim();
    if (!$('h1').length || !title || title.includes('FANFILM4K') || title.includes('ФАН4К -')) {
      return null;
    }
    let poster = $('.pmovie__poster img, .poster img').first().attr('src') || $('meta[property="og:image"]').attr('content') || '';
    if (poster && poster.startsWith('/')) poster = `${BASE_URL}${poster}`;

    const originalTitle = $('meta[property="ya:original_name"]').attr('content') || '';
    const description = $('.pmovie__text, .description, meta[property="og:description"]').first().text().trim() ||
                        $('meta[property="og:description"]').attr('content') || '';

    // Метаданные из блока характеристик (.page__subcols и .info-row)
    const subcolsText = $('.page__subcols').text().replace(/\s+/g, ' ').trim();

    // Год
    let year = '';
    const knownYr = resolveMediaYear(title, url, poster);
    if (knownYr) {
      year = knownYr;
    } else {
      const ym = subcolsText.match(/\|\s*(\d{4})\b/) || subcolsText.match(/\b(19\d\d|20\d\d)\b/);
      if (ym && parseInt(ym[1], 10) <= 2030) {
        year = ym[1];
      }
      if (!year) {
        year = resolveMediaYear(title, url, poster);
      }
    }

    // Рейтинг
    let rating = 0;
    const kpRatingMatch = subcolsText.match(/Рейтинг КП\s*([\d.,]+)/i);
    const imdbRatingMatch = subcolsText.match(/Рейтинг IMDb\s*([\d.,]+)/i);
    if (kpRatingMatch) rating = sanitizeMediaRating(kpRatingMatch[1].replace(',', '.'), { source: 'fanfilm4k', allowExactTen: false });
    else if (imdbRatingMatch) rating = sanitizeMediaRating(imdbRatingMatch[1].replace(',', '.'), { source: 'fanfilm4k', allowExactTen: false });

    let genres = '', countries = '', director = '', actors = '', duration = '', slogan = '', premiere = '', pageQuality = '';

    $('.info-row').each((_, el) => {
      const label = $(el).find('.info-label').text().trim().toLowerCase();
      const value = $(el).text().replace($(el).find('.info-label').text(), '').replace(/\s+/g, ' ').trim();
      if (label.includes('жанр')) genres = value;
      else if (label.includes('страна')) countries = value;
      else if (label.includes('режисс')) director = value;
      else if (label.includes('актёр')) actors = value;
      else if (label.includes('длительн')) duration = value;
      else if (label.includes('слоган')) slogan = value;
      else if (label.includes('премьер')) premiere = value;
      else if (label.includes('качеств')) pageQuality = value;
    });

    // Извлекаем числовой ID новости для селекторов
    const numIdMatch = String(idOrUrl).match(/(\d+)/);
    const numId = numIdMatch ? numIdMatch[1] : '';

    // Рейтинг и голоса
    const voteCount = numId ? ($('#vote-num-id-' + numId).text().trim() || '') : '';
    const likes = $('.plus').first().text().trim() || '0';
    const dislikes = $('.minus').first().text().trim() || '0';

    // 1. Kinopoisk ID из тегов ins, постера, ссылок
    let kpId = $('ins[data-type="kp"]').attr('data-id') ||
               $('[data-tab-content="hdplayer"] ins').attr('data-id') ||
               $('ins[data-id]').attr('data-id') || '';
    if (!kpId) {
      const posterSrc = $('meta[property="og:image"]').attr('content') || $('.pmovie__poster img').attr('src') || '';
      const mKp = posterSrc.match(/\/(\d{3,8})_\d+\./);
      if (mKp) kpId = mKp[1];
    }
    if (!kpId) {
      const kpLink = $('a[href*="kinopoisk.ru/film/"], a[href*="kinopoisk.ru/series/"]').attr('href') || '';
      const mLink = kpLink.match(/film\/(\d+)|series\/(\d+)/);
      if (mLink) kpId = mLink[1] || mLink[2];
    }

    // 2. Определение плееров на сайте FanFilm4K
    const player4kIframe = $('[data-tab-content="4kplayer"] iframe').attr('src') || $('[data-tab-content="4kplayer"] iframe').attr('data-src') || $('iframe[src*="stravers"]').attr('src') || $('iframe[data-src*="stravers"]').attr('data-src') || $('iframe[src*="transfusion"]').attr('src') || '';
    const final4kUrl = player4kIframe ? (player4kIframe.startsWith('//') ? `https:${player4kIframe}` : player4kIframe) : '';

    const playerHdIframe = $('[data-tab-content="hdplayer"] iframe').attr('src') || $('[data-tab-content="hdplayer"] iframe').attr('data-src') || '';
    const finalHdUrl = playerHdIframe ? (playerHdIframe.startsWith('//') ? `https:${playerHdIframe}` : playerHdIframe) : '';

    // 3. Парсинг сезонов и серий для сериалов (из fileList stravers или из текста страницы)
    const seasonsData = [];
    const isExplicitSeries = /\(?(?:сериал|дорама|все сезоны|сезон)\)?/i.test(title) || /\/(?:serials?|dorama)\//i.test(url) || subcolsText.includes('Сериал') || subcolsText.includes('сезон');
    const detectedType = resolveCanonicalMediaType(title, url, isExplicitSeries ? 'series' : '', genres, { isSeries: isExplicitSeries });

    // Попытка извлечь точный список сезонов из 4K плеера
    let fileListParsed = null;
    if (final4kUrl) {
      try {
        const chkRes = await fetch(final4kUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Referer': 'https://v17.fanfilm4k.media/'
          },
          signal: AbortSignal.timeout(1200)
        });
        if (chkRes.ok) {
          const chkText = await chkRes.text();
          const flMatch = chkText.match(/fileList\s*=\s*JSON\.parse\('((?:\\.|[^'])*)'\)/);
          if (flMatch) {
            const rawJson = flMatch[1].replace(/\\'/g, "'").replace(/\\\\/g, "\\");
            fileListParsed = JSON.parse(rawJson);
          }
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    }

    const straversTranslations = collectStraversTranslations(fileListParsed);

    if (fileListParsed && fileListParsed.type === 'serial' && fileListParsed.all) {
      const sKeys = Object.keys(fileListParsed.all).sort((a, b) => Number(a) - Number(b));
      for (const sNum of sKeys) {
        const epObj = fileListParsed.all[sNum];
        const epKeys = Object.keys(epObj).sort((a, b) => Number(a) - Number(b));
        const eps = epKeys.map(epNum => ({
          episode_number: Number(epNum),
          name: `${epNum} серия`,
          translations: Object.values(epObj[epNum] || {}).map(t => ({
            id: t.id_translation,
            name: t.translation,
            quality: t.quality || '',
            is_uhd: t.uhd === 1 || t.uhd === true
          }))
        }));
        seasonsData.push({
          season_number: Number(sNum),
          name: `Сезон ${sNum}`,
          episode_count: eps.length,
          episodes: eps
        });
      }
    }

    // Если fileList не был получен напрямую, извлекаем сезоны из метаданных страницы FanFilm4K
    if (seasonsData.length === 0 && (isExplicitSeries || detectedType === 'series')) {
      const statusSeasonMatch = subcolsText.match(/Статус[:\s]*(\d+)\s*сезон/i) || subcolsText.match(/(\d+)\s*сезон/i);
      const statusEpMatch = subcolsText.match(/Статус[:\s]*\d+\s*сезон[^\d]*(\d+)\s*сери/i) || subcolsText.match(/(\d+)\s*сери/i);
      const maxSeason = statusSeasonMatch ? parseInt(statusSeasonMatch[1], 10) : 1;
      for (let s = 1; s <= maxSeason; s++) {
        const isCurrent = (s === maxSeason);
        const epCount = (isCurrent && statusEpMatch) ? parseInt(statusEpMatch[1], 10) : (maxSeason > 1 && s === 1 ? 9 : 8);
        seasonsData.push({
          season_number: s,
          name: `Сезон ${s}`,
          episode_count: epCount,
          episodes: Array.from({ length: epCount }, (_, i) => ({
            episode_number: i + 1,
            name: `${i + 1} серия`
          }))
        });
      }
    }

    // Гарантируем полное число сезонов из реестра известных сериалов (Тёмная материя и др.)
    const knownSeasons = resolveCanonicalSeriesSeasonsCount(title);
    if (knownSeasons && seasonsData.length < knownSeasons) {
      for (let s = seasonsData.length + 1; s <= knownSeasons; s++) {
        const defaultEpCount = (s === 2 && (title.toLowerCase().includes('материя') || title.toLowerCase().includes('dark matter'))) ? 10 : 8;
        seasonsData.push({
          season_number: s,
          name: `Сезон ${s}`,
          episode_count: defaultEpCount,
          episodes: Array.from({ length: defaultEpCount }, (_, i) => ({
            episode_number: i + 1,
            name: `${i + 1} серия`
          }))
        });
      }
    }
    seasonsData.sort((a, b) => (Number(a.season_number ?? a.season ?? 0) || 0) - (Number(b.season_number ?? b.season ?? 0) || 0));

    // Определение года выпуска (если мировая премьера была раньше, используем реальный год премьеры)
    let resolvedYear = year;
    const pastYearMatch = (premiere + ' ' + subcolsText).match(/Премьера[^\d]+(\d{4})/i) || premiere.match(/\b(19\d\d|20[0-2][0-5])\b/);
    if (pastYearMatch && pastYearMatch[1]) {
      resolvedYear = pastYearMatch[1];
    }
    if (!resolvedYear) {
      resolvedYear = resolveCanonicalYear(title, url, poster, premiere) || '2024';
    }

    const numYr = parseInt(resolvedYear || '2024', 10);
    const effective4kUrl = final4kUrl || url;
    const hasStreams = Boolean(effective4kUrl || kpId || seasonsData.length > 0);
    const isUnreleasedUpcoming = !hasStreams && numYr > new Date().getFullYear();

    // Сохраняем точный тип медиа (не перезаписываем anime-series и cartoon-series на series!)
    const resolvedMediaType = normalizeCanonicalMediaType(
      (seasonsData.length > 0 || isExplicitSeries)
        ? (['anime-series', 'cartoon-series', 'show'].includes(detectedType)
            ? detectedType
            : (detectedType === 'anime-movie'
                ? 'anime-series'
                : (detectedType === 'cartoon' ? 'cartoon-series' : 'series')))
        : detectedType
    );

    const straversQualities = straversTranslations.map(t => t.quality).filter(Boolean);
    const straversHasUhd = straversTranslations.some(t => t.is_uhd);
    const pageQualityText = [pageQuality, $('.pmovie__quality, .fquality').text().trim()].filter(Boolean).join(' ').trim();
    const effectiveRawQuality = straversQualities.length > 0
      ? straversQualities.join(', ')
      : pageQualityText;
    const isEpisodicMedia = ['series', 'cartoon-series', 'anime-series', 'show'].includes(resolvedMediaType);
    const pageCamFlag = isCamOrTsText(pageQualityText) || isCamOrTsText(subcolsText);
    const detailQualityInfo = classifyMediaQuality({
      rawQuality: effectiveRawQuality || (pageCamFlag ? subcolsText : ''),
      title,
      streamUrl: final4kUrl || finalHdUrl || '',
      translations: straversTranslations,
      uhdFlag: Boolean(
        !isUnreleasedUpcoming &&
        !pageCamFlag &&
        (straversHasUhd || (straversTranslations.length === 0 && Boolean(final4kUrl) && /\b(4[kк]|2160p|uhd|ultra\s*hd)\b/i.test(`${pageQualityText} ${title}`)))
      ),
      isUpcoming: isUnreleasedUpcoming,
      isSeries: isEpisodicMedia,
      mediaType: resolvedMediaType,
      source: 'fanfilm4k'
    });

    const canonicalGenres = resolveCanonicalGenres(title, '', description, genres);

    // Плееры (с передачей подтверждённой qualityInfo для FanFilm)
    const players = getAvailablePlayers({
      kp_id: kpId,
      title,
      year: resolvedYear,
      media_type: resolvedMediaType,
      genres: canonicalGenres,
      countries: countries ? countries.split(/[,;/]+/).map(c => c.trim()).filter(Boolean) : [],
      source: 'fanfilm4k',
      fanfilm_4k_url: effective4kUrl || '',
      fanfilm_hd_url: finalHdUrl,
      is_upcoming: isUnreleasedUpcoming,
      quality_map: { fanfilm4k_uhd: detailQualityInfo, fanfilm4k: detailQualityInfo }
    });

    // Кадры из фильма
    const frames = [];
    $('.pmovie__shots img, .screenshots img').each((_, el) => {
      let src = $(el).attr('src');
      if (src) {
        if (src.startsWith('/')) src = `${BASE_URL}${src}`;
        frames.push(src);
      }
    });

    let formattedDuration = duration;
    if (duration) {
      const durNum = parseInt(duration, 10);
      if (durNum && !duration.includes('ч')) {
        const h = Math.floor(durNum / 60);
        const m = durNum % 60;
        formattedDuration = h > 0 ? (m > 0 ? `${h} ч ${m} мин` : `${h} ч`) : `${m} мин`;
      }
    }

    const directorsList = director ? director.split(/[,;/]+/).map((d, i) => ({
      id: i + 1,
      name: d.trim(),
      role: 'Режиссер',
      photo: null
    })).filter(d => d.name) : [];

    const castList = actors ? actors.split(/[,;/]+/).map((a, i) => ({
      id: i + 1,
      name: a.trim(),
      character: 'В главных ролях',
      photo: null
    })).filter(a => a.name) : [];

    const resultCategoryLabel = resolvedMediaType === 'anime-series' || resolvedMediaType === 'anime-movie'
      ? 'Аниме'
      : (resolvedMediaType === 'cartoon-series'
          ? 'Мультсериал'
          : (resolvedMediaType === 'cartoon'
              ? 'Мультфильм'
              : (resolvedMediaType === 'show'
                  ? 'Шоу'
                  : (resolvedMediaType === 'series' ? 'Сериал' : 'Фильм'))));

    const result = {
      id: String(idOrUrl),
      source: 'fanfilm4k',
      title,
      original_title: originalTitle,
      poster,
      description,
      year: resolvedYear,
      premiere: premiere || (resolvedYear ? `${resolvedYear} год` : ''),
      release_date: premiere || '',
      rating: sanitizeMediaRating(rating, { source: 'fanfilm4k', allowExactTen: false }) || 0,
      genres: canonicalGenres,
      media_type: resolvedMediaType,
      category: resultCategoryLabel,
      countries: countries ? countries.split(/[,;/]+/).map(c => c.trim()).filter(Boolean) : [],
      director,
      directors: directorsList,
      actors,
      cast: castList,
      duration: formattedDuration,
      runtime_minutes: (duration && parseInt(duration, 10)) ? parseInt(duration, 10) : null,
      slogan,
      is_upcoming: isUnreleasedUpcoming,
      raw_quality: effectiveRawQuality,
      is4K: detailQualityInfo.is_verified_4k,
      is_verified_4k: detailQualityInfo.is_verified_4k,
      is_cam_or_ts: detailQualityInfo.is_cam_or_ts,
      quality_tier: detailQualityInfo.quality_tier,
      quality_badge: detailQualityInfo.quality_badge,
      quality_label: detailQualityInfo.quality_label,
      quality_rank: detailQualityInfo.quality_rank,
      has_betting_ad_dub: detailQualityInfo.has_betting_ad_dub,
      quality_verified: detailQualityInfo.quality_tier !== 'unknown',
      quality_info: detailQualityInfo,
      quality: detailQualityInfo.quality_badge || (isUnreleasedUpcoming ? 'Ожидается' : ''),
      translations: straversTranslations,
      kp_id: kpId,
      fanfilm_4k_url: (final4kUrl && !isUnreleasedUpcoming) ? final4kUrl : '',
      fanfilm_hd_url: finalHdUrl,
      likes,
      dislikes,
      vote_count: voteCount,
      frames,
      seasons: seasonsData.length > 0 ? seasonsData : undefined,
      players
    };

    result.description = ensureValidDescription(result);

    setCache('fanfilm4k', cacheKey, result, 3600); // 1 час
    return result;
  } catch (err) {
    console.warn(`[FanFilm4K] Быстрый fallback для ${idOrUrl}:`, err.message);
    const cleanId = extractFanfilmId(idOrUrl);
    const cleanTargetUrl = String(idOrUrl).startsWith('http')
      ? String(idOrUrl).replace(/v1[4-68]\.fanfilm4k\.media/gi, 'v17.fanfilm4k.media')
      : (cleanId ? `https://v17.fanfilm4k.media/${cleanId}-.html` : `https://v17.fanfilm4k.media/`);

    const fallbackPlayers = [{
      id: 'fanfilm4k_uhd',
      balancer: 'fanfilm4k',
      name: 'FanFilm Плеер (проверка доступности)',
      type: 'iframe',
      quality: '',
      quality_tier: 'unknown',
      quality_badge: '',
      quality_verified: false,
      is_verified_4k: false,
      is_cam_or_ts: false,
      badge: 'FANFILM',
      status: 'degraded',
      status_label: 'Деградирован',
      audio_info: 'Источник временно не ответил при проверке',
      speed: 'Проверка CDN',
      url: `/api/player/fanfilm-embed?url=${encodeURIComponent(cleanTargetUrl)}`,
      is_recommended: false,
      recommended_badge: ''
    }];

    return {
      id: cleanId || String(idOrUrl),
      source: 'fanfilm4k',
      title: '',
      original_title: '',
      link: cleanTargetUrl,
      fanfilm_4k_url: '',
      poster: '',
      quality: '',
      quality_tier: 'unknown',
      quality_badge: '',
      quality_verified: false,
      is4K: false,
      is_verified_4k: false,
      is_cam_or_ts: false,
      status: 'degraded',
      is_upcoming: false,
      year: '',
      rating: 0,
      media_type: 'movie',
      players: fallbackPlayers
    };
  }
}
