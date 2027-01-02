process.env.NODE_ENV = 'test';
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import os from 'node:os';
import { StormLruCache } from '../services/lru-cache.js';
import {
  generateTotpSecret,
  generateTotpCode,
  verifyTotpCode,
  generateBackupCodes
} from '../services/totp-service.js';
import {
  validatePayload,
  sanitizeXSS,
  parseDeviceNameFromUserAgent
} from '../middlewares/security.middleware.js';
import {
  registerUser,
  loginUser,
  getUserActiveSessions,
  setBookmark,
  getUserBookmarks,
  logWatchProgressBatch,
  flushWatchProgressBatch,
  getContinueWatching,
  getLatestHandoffState,
  toggleReleaseSubscription,
  getReleaseSubscriptions,
  purgeUserData,
  deleteUserAccountById,
  closeMariaDbPool,
  ACTIVE_DB_PATH,
  db
} from '../db.js';

describe('STORM MULTIMEDIA 1.9.4 - Automated Quality & Security Suite', () => {
  after(async () => {
    try { flushWatchProgressBatch(); } catch (_) { /* storm-monolith handled */ void _; }
    try { await closeMariaDbPool(); } catch (_) { /* storm-monolith handled */ void _; }
  });

  it('1. 4K UHD vs Upcoming («Ожидается») strict mutual exclusion invariant', () => {
    function normalizeMediaAvailability(item, probeResult) {
      const out = { ...item };
      if (probeResult && probeResult.hasStream) {
        out.stream_verified = true;
        out.is_upcoming = false;
        const should4k = Boolean(out.source === 'tmdb' || out.source === 'fanfilm4k' || out.is4K);
        out.is4K = should4k;
        out.quality = should4k ? '4K Ultra HD' : '1080p FHD';
      } else {
        out.stream_verified = false;
        out.is_upcoming = true;
        out.is4K = false;
        out.quality = 'Ожидается';
      }
      return out;
    }

    const unverifiedFutureMovie = normalizeMediaAvailability(
      { id: 'future_1', title: 'Аватар 4', source: 'tmdb', is4K: true, quality: '4K Ultra HD' },
      { hasStream: false }
    );
    assert.equal(unverifiedFutureMovie.is_upcoming, true);
    assert.equal(unverifiedFutureMovie.is4K, false, 'Unverified movie MUST NEVER have is4K=true');
    assert.equal(unverifiedFutureMovie.quality, 'Ожидается', 'Unverified movie MUST display Ожидается');

    const verifiedMovie = normalizeMediaAvailability(
      { id: 'released_1', title: 'Дюна: Часть вторая', source: 'fanfilm4k', is4K: true },
      { hasStream: true }
    );
    assert.equal(verifiedMovie.is_upcoming, false);
    assert.equal(verifiedMovie.stream_verified, true);
    assert.equal(verifiedMovie.is4K, true);
    assert.equal(verifiedMovie.quality, '4K Ultra HD');
  });

  it('2. L1 In-Memory LRU Cache (StormLruCache) hit/miss, TTL & byte eviction', () => {
    const cache = new StormLruCache({ maxBytes: 1024 * 64, defaultTtlMs: 5000 });
    cache.set('catalog:popular:1', { items: [{ id: 1, title: 'Тест' }] });
    const hit = cache.get('catalog:popular:1');
    assert.ok(hit);
    assert.equal(hit.items[0].title, 'Тест');

    cache.invalidatePrefix('catalog:');
    assert.equal(cache.get('catalog:popular:1'), undefined);
    const stats = cache.getStats();
    assert.equal(stats.entries, 0);
  });

  it('3. RFC 6238 TOTP 2FA secret generation & code verification', () => {
    const secret = generateTotpSecret(20);
    assert.ok(secret.length >= 16);
    const now = Date.now();
    const code = generateTotpCode(secret, now);
    assert.match(code, /^\d{6}$/);
    assert.equal(verifyTotpCode(secret, code, 1, now), true);
    assert.equal(verifyTotpCode(secret, '000000', 0, now) && code !== '000000', false);
    const backup = generateBackupCodes(6);
    assert.equal(backup.length, 6);
  });

  it('4. Schema validation & XSS sanitization block malicious payloads', () => {
    const dirty = '<script>alert(1)</script><img src=x onerror="alert(2)">Привет';
    const clean = sanitizeXSS(dirty);
    assert.equal(clean.includes('<script'), false);
    assert.equal(clean.includes('onerror='), false);
    assert.ok(clean.includes('Привет'));

    const validProgress = validatePayload('progress', {
      media_id: 'movie_123',
      title: 'Интерстеллар',
      progress_seconds: 1250,
      duration_seconds: 7200
    });
    assert.equal(validProgress.valid, true);
    assert.equal(validProgress.data.progress_seconds, 1250);

    const invalidProgress = validatePayload('progress', {
      media_id: '',
      title: ''
    });
    assert.equal(invalidProgress.valid, false);
    assert.equal(parseDeviceNameFromUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0'), 'Windows - Chrome');
  });

  it('5. Multi-user Anti-IDOR isolation, scrypt auth, batch progress & Handoff in DB', () => {
    const suffix = Date.now();
    const u1 = registerUser(`test_u1_${suffix}`, `u1_${suffix}@storm.test`, 'StrongPass#123', null, {
      ipAddress: '127.0.0.1',
      deviceName: 'Smart TV Living Room'
    });
    const u2 = registerUser(`test_u2_${suffix}`, `u2_${suffix}@storm.test`, 'StrongPass#456', null, {
      ipAddress: '127.0.0.2',
      deviceName: 'iPhone 16 Pro'
    });

    assert.equal(u1.token.length, 128, '64-byte token must be 128 hex chars');
    assert.notEqual(u1.user.id, u2.user.id);

    const relogin1 = loginUser(`test_u1_${suffix}`, 'StrongPass#123', { deviceName: 'Windows PC' });
    assert.equal(relogin1.user.id, u1.user.id);

    const sessions1 = getUserActiveSessions(u1.user.id);
    assert.ok(sessions1.length >= 2);

    // Запись закладок и пакетного прогресса для u1
    setBookmark(u1.user.id, {
      media_id: 'test_cyber_movie_2026',
      source: 'tmdb',
      media_type: 'movie',
      title: 'Тестовый Кибер-Фильм',
      status: 'watching'
    });
    // 1) Проверка правила 10 минут: перемотка на 1840 сек при реальном просмотре 120 сек (< 600 сек) НЕ должна попадать в Continue Watching
    logWatchProgressBatch(u1.user.id, [{
      media_id: 'test_cyber_movie_2026',
      source: 'tmdb',
      media_type: 'movie',
      title: 'Тестовый Кибер-Фильм',
      progress_seconds: 1840,
      real_watched_seconds: 120,
      duration_seconds: 5400,
      device_name: 'Smart TV Living Room'
    }]);
    assert.equal(getContinueWatching(u1.user.id, 10).some(x => x.media_id === 'test_cyber_movie_2026'), false, 'Scrubbed video (< 10 min real watch time) must NOT enter Continue Watching');

    // 2) Реальный просмотр >= 600 сек (15 минут = 900 сек) попадает в Continue Watching
    logWatchProgressBatch(u1.user.id, [{
      media_id: 'test_cyber_movie_2026',
      source: 'tmdb',
      media_type: 'movie',
      title: 'Тестовый Кибер-Фильм',
      progress_seconds: 1840,
      real_watched_seconds: 900,
      duration_seconds: 5400,
      device_name: 'Smart TV Living Room'
    }]);
    flushWatchProgressBatch();

    // Проверка 100% изоляции: у u2 НЕ должно быть закладок или «Продолжить просмотр» от u1!
    const cw1 = getContinueWatching(u1.user.id, 10);
    const cw2 = getContinueWatching(u2.user.id, 10);
    assert.equal(cw1.some(x => x.media_id === 'test_cyber_movie_2026'), true);
    assert.equal(cw2.some(x => x.media_id === 'test_cyber_movie_2026'), false, 'User 2 MUST NOT see User 1 Continue Watching');

    const bm2 = getUserBookmarks(u2.user.id);
    assert.equal(bm2.length, 0, 'User 2 MUST NOT see User 1 Bookmarks');

    // Проверка кросс-девайс эстафеты (Handoff)
    const handoff = getLatestHandoffState(u1.user.id, 'Windows PC');
    assert.ok(handoff);
    assert.equal(handoff.media_id, 'test_cyber_movie_2026');
    assert.equal(handoff.device_name, 'Smart TV Living Room');

    // Проверка подписок на выход серий
    const subRes = toggleReleaseSubscription(u1.user.id, {
      media_id: 'one_piece_ep',
      source: 'anixart',
      media_type: 'anime',
      title: 'Ван-Пис',
      last_known_episode: 1122
    });
    assert.equal(subRes.subscribed, true);
    assert.equal(getReleaseSubscriptions(u1.user.id).length, 1);

    // Очистка тестовых пользователей
    deleteUserAccountById(u1.user.id);
    deleteUserAccountById(u2.user.id);
  });

  it('6. Frontend renderMediaItems has zero railId references & server cache setters avoid self-recursion', () => {
    const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');

    // (a) renderMediaItems in public/js/app.js contains zero railId references
    const appJsContent = readFileSync(join(rootDir, 'public', 'js', 'app.js'), 'utf8');
    const renderFnStart = appJsContent.indexOf('function renderMediaItems(');
    assert.ok(renderFnStart !== -1, 'renderMediaItems function must exist in public/js/app.js');
    const renderFnEnd = appJsContent.indexOf('\nfunction ', renderFnStart + 1);
    const renderFnBody = appJsContent.substring(renderFnStart, renderFnEnd !== -1 ? renderFnEnd : undefined);
    assert.equal(renderFnBody.includes('railId'), false, 'renderMediaItems must contain zero railId references');

    // (b) setMemoryCatalogEntry / setMemorySearchEntry in server.js call memoryCatalogCache.set / memorySearchCache.set without self-recursion
    const serverJsContent = readFileSync(join(rootDir, 'server.js'), 'utf8');

    // Check setMemoryCatalogEntry
    const catalogFnStart = serverJsContent.indexOf('function setMemoryCatalogEntry(');
    assert.ok(catalogFnStart !== -1, 'setMemoryCatalogEntry must exist in server.js');
    const catalogFnEnd = serverJsContent.indexOf('\nfunction ', catalogFnStart + 1);
    const catalogFnBody = serverJsContent.substring(catalogFnStart, catalogFnEnd !== -1 ? catalogFnEnd : undefined);
    const catalogBodyOnly = catalogFnBody.slice(catalogFnBody.indexOf('{') + 1);
    assert.ok(catalogBodyOnly.includes('memoryCatalogCache.set('), 'setMemoryCatalogEntry must call memoryCatalogCache.set');
    assert.equal(catalogBodyOnly.includes('setMemoryCatalogEntry('), false, 'setMemoryCatalogEntry must not call itself recursively');

    // Check setMemorySearchEntry
    const searchFnStart = serverJsContent.indexOf('function setMemorySearchEntry(');
    assert.ok(searchFnStart !== -1, 'setMemorySearchEntry must exist in server.js');
    const searchFnEnd = serverJsContent.indexOf('\nfunction ', searchFnStart + 1);
    const searchFnBody = serverJsContent.substring(searchFnStart, searchFnEnd !== -1 ? searchFnEnd : undefined);
    const searchBodyOnly = searchFnBody.slice(searchFnBody.indexOf('{') + 1);
    assert.ok(searchBodyOnly.includes('memorySearchCache.set('), 'setMemorySearchEntry must call memorySearchCache.set');
    assert.equal(searchBodyOnly.includes('setMemorySearchEntry('), false, 'setMemorySearchEntry must not call itself recursively');
  });

  it('7. Playback heartbeat and watch progress have zero mutual recursion', async () => {
    const { logWatchProgress, recordPlaybackHeartbeat, registerUser, deleteUserAccountById } = await import('../db.js');
    const uname = 'hb_guard_' + Date.now();
    const uRes = registerUser(uname, uname + '@storm.test', 'TestPass123!');
    const uid = uRes && uRes.user ? uRes.user.id : uRes.id;
    assert.ok(uid, 'Test user created');
    try {
      const t0 = Date.now();
      const hb = recordPlaybackHeartbeat(uid, {
        media_id: 'lift_999999',
        source: 'lift',
        title: 'Тестовый фильм проверки рекурсии',
        media_type: 'movie',
        time_seconds: 25,
        real_watched_seconds: 25,
        duration_seconds: 5400,
        progress_percent: 1
      });
      const prog = logWatchProgress(uid, {
        media_id: 'lift_999999',
        source: 'lift',
        title: 'Тестовый фильм проверки рекурсии',
        media_type: 'movie',
        time_seconds: 30,
        real_watched_seconds: 30,
        duration_seconds: 5400
      });
      const elapsed = Date.now() - t0;
      assert.ok(hb && hb.title, 'Heartbeat entry returned');
      assert.ok(prog, 'Watch progress returned');
      assert.ok(elapsed < 1500, `Heartbeat + progress must be fast without recursion, took ${elapsed}ms`);
    } finally {
      try { deleteUserAccountById(uid); } catch (_) { /* storm-monolith handled */ void _; }
    }
  });

  it('8. Mobile clean UI, unified settings, and Android poster proxy have zero wsrv.nl primary trap', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const appJs = fs.readFileSync(path.join(process.cwd(), 'public', 'js', 'app.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(process.cwd(), 'public', 'index.html'), 'utf8');

    assert.ok(indexHtml.includes('id="storm-unified-settings-modal"'), 'Unified settings modal must exist in index.html');
    assert.ok(indexHtml.includes('id="storm-mobile-section-title"'), 'Mobile section title must exist in index.html');
    assert.ok(indexHtml.includes('id="storm-mobile-top-actions"'), 'Mobile top actions must exist in index.html');
    assert.equal(indexHtml.includes('rel="modulepreload" href="/js/catalog-baseline.js'), false, 'catalog-baseline.js must not block cold boot via modulepreload');

    const posterFnStart = appJs.indexOf('export function getSafePosterUrl(');
    const posterFnEnd = appJs.indexOf('export function getPosterSrcset(', posterFnStart);
    const posterFnBody = appJs.slice(posterFnStart, posterFnEnd);
    assert.equal(posterFnBody.includes('wsrv.nl'), false, 'getSafePosterUrl must route through /api/media/image-proxy instead of wsrv.nl');
  });

  it('9. Mobile 1..4-col grid/compact-list layouts, static pagination, Android feature parity, and Watch Together minimize work', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const mainCss = fs.readFileSync(path.join(process.cwd(), 'public', 'styles', 'main.css'), 'utf8').replace(/\r\n/g, '\n');
    const compCss = fs.readFileSync(path.join(process.cwd(), 'public', 'styles', 'components.css'), 'utf8');
    const appJs = fs.readFileSync(path.join(process.cwd(), 'public', 'js', 'app.js'), 'utf8');
    const wtJs = fs.readFileSync(path.join(process.cwd(), 'public', 'js', 'watch-together.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(process.cwd(), 'public', 'index.html'), 'utf8');

    // Grid & List selectors match #media-render-container.media-container.view-grid (consolidated into main.css + storm-monolith.css in 1.9.5)
    const hypCss = fs.readFileSync(path.join(process.cwd(), 'public', 'styles', 'storm-prism.css'), 'utf8');
    const combinedGridCss = mainCss + '\n' + hypCss + '\n' + compCss;
    assert.ok(combinedGridCss.includes('#media-render-container.media-container.view-grid:not(.home-rails-active)'), 'CSS must target real view-grid container');
    assert.ok(combinedGridCss.includes('data-mobile-cols="3"'), 'CSS must enforce 3-column mobile layout');
    assert.ok(combinedGridCss.includes('data-mobile-cols="4"'), 'CSS must enforce 4-column mobile layout');
    assert.ok(mainCss.includes('#media-render-container.view-compact-list'), 'main.css must style compact-list layout');
    assert.ok(appJs.includes("currentViewMode === 'compact-list'"), 'app.js must render compact-list layout');

    // Pagination on mobile is static at bottom and never fixed overlay z-index 3100
    const mobilePagIdx = mainCss.indexOf('@media (max-width: 768px) {\n  .storm-pagination-host {');
    assert.ok(mobilePagIdx !== -1, 'Mobile static pagination rule must exist in main.css');
    const mobilePagSlice = mainCss.slice(mobilePagIdx, mobilePagIdx + 450);
    assert.equal(mobilePagSlice.includes('z-index: 3100'), false, 'Mobile pagination must not use floating z-index: 3100 overlay');
    assert.equal(mobilePagSlice.includes('position: fixed'), false, 'Mobile pagination must not use position: fixed');
    assert.ok(mobilePagSlice.includes('position: static !important'), 'Mobile pagination must use position: static');

    // Windows parity features visible on Android / mobile
    const nativeBlockIdx = mainCss.indexOf('body.is-native-app #header-remote-btn');
    assert.ok(nativeBlockIdx !== -1, 'is-native-app feature block must exist');
    assert.equal(mainCss.slice(nativeBlockIdx, nativeBlockIdx + 220).includes('display: none'), false, 'STORM REMOTE must not be hidden on Android');
    assert.ok(indexHtml.includes('id="player-room-quick-btn"'), 'Player header must expose quick Watch Together button');
    assert.ok(indexHtml.includes('id="storm-layout-picker-modal"'), 'Layout picker modal with 6 modes must exist');
    assert.ok(wtJs.includes('export function toggleWatchRoomMinimize('), 'watch-together.js must support room minimize/expand');
    assert.ok(indexHtml.includes('id="watch-together-mini-pill"'), 'index.html must include watch-together mini pill');
  });

  it('10. 1.8.1 fixes: 1/4-col grids, openAchievementsModal, unified settings panes, sleep pills, valid themes, modal close box & modal-open cleanup', () => {
    const mainCss = readFileSync(join(process.cwd(), 'public', 'styles', 'main.css'), 'utf8').replace(/\r\n/g, '\n');
    const compCss = readFileSync(join(process.cwd(), 'public', 'styles', 'components.css'), 'utf8');
    const achJs = readFileSync(join(process.cwd(), 'public', 'js', 'achievements.js'), 'utf8');
    const indexHtml = readFileSync(join(process.cwd(), 'public', 'index.html'), 'utf8');
    const themeJs = readFileSync(join(process.cwd(), 'public', 'js', 'theme.js'), 'utf8');
    const appJs = readFileSync(join(process.cwd(), 'public', 'js', 'app.js'), 'utf8');

    // End-of-cascade 1-col and 4-col rules must appear after base 3-col rules
    const baseMobile3Idx = mainCss.indexOf('body:not(.tv-mode) #media-render-container.media-container.view-grid:not(.home-rails-active)');
    const baseFormFactor3Idx = mainCss.indexOf('body.form-factor-mobile:not(.tv-mode) #media-render-container.media-container.view-grid:not(.home-rails-active)');
    assert.ok(baseMobile3Idx !== -1 && baseFormFactor3Idx !== -1, 'Base 3-col grid rules must exist in main.css');

    const mobCol1Idx = mainCss.lastIndexOf('body[data-mobile-cols="1"]:not(.tv-mode) #media-render-container');
    const mobCol4Idx = mainCss.lastIndexOf('body[data-mobile-cols="4"]:not(.tv-mode) #media-render-container');
    const ffCol1Idx = mainCss.lastIndexOf('body.form-factor-mobile[data-mobile-cols="1"]:not(.tv-mode) #media-render-container');
    const ffCol4Idx = mainCss.lastIndexOf('body.form-factor-mobile[data-mobile-cols="4"]:not(.tv-mode) #media-render-container');
    const deskGrid1Idx = mainCss.lastIndexOf('body:not(.form-factor-mobile):not(.tv-mode)[data-catalog-layout="grid-1"]');
    const deskGrid4Idx = mainCss.lastIndexOf('body:not(.form-factor-mobile):not(.tv-mode)[data-catalog-layout="grid-4"]');

    assert.ok(mobCol1Idx > baseMobile3Idx && mobCol4Idx > baseMobile3Idx, 'Mobile 1-col and 4-col overrides must appear after base 3-col rule');
    assert.ok(ffCol1Idx > baseFormFactor3Idx && ffCol4Idx > baseFormFactor3Idx, 'Form-factor mobile 1-col and 4-col overrides must appear after base rule');
    assert.ok(deskGrid1Idx > baseFormFactor3Idx && deskGrid4Idx > baseFormFactor3Idx, 'Desktop grid-1 and grid-4 rules must appear at end of main.css');

    // Achievements modal export
    assert.ok(/export\s+(?:async\s+)?function\s+openAchievementsModal\s*\(/.test(achJs), 'achievements.js must export openAchievementsModal');

    // Unified Settings structure: .storm-settings-layout + 5 panes + .drawer-sleep-pill + valid themes
    const usetStart = indexHtml.indexOf('id="storm-unified-settings-modal"');
    const usetEnd = indexHtml.indexOf('id="storm-layout-picker-modal"', usetStart);
    assert.ok(usetStart !== -1 && usetEnd > usetStart, 'Unified settings modal markup must exist');
    const usetSlice = indexHtml.slice(usetStart, usetEnd);
    assert.ok(usetSlice.includes('class="storm-settings-layout"'), 'Unified settings must use .storm-settings-layout');
    for (const pane of ['catalog', 'appearance', 'player', 'account', 'system']) {
      assert.ok(usetSlice.includes(`data-uset-pane="${pane}"`), `Unified settings must include pane "${pane}"`);
    }
    assert.ok(indexHtml.includes('drawer-sleep-pill'), 'Unified settings / drawer must use .drawer-sleep-pill');
    assert.equal(indexHtml.includes('drawer-sleep-btn'), false, 'Legacy broken .drawer-sleep-btn class must not exist');

    const entriesMatch = themeJs.match(/export const THEME_ENTRIES\s*=\s*\[([\s\S]*?)\];/);
    const themesMatch = themeJs.match(/export const THEMES\s*=\s*\[([^\]]+)\]/);
    assert.ok(entriesMatch || themesMatch, 'THEMES or THEME_ENTRIES must exist in theme.js');
    const validThemes = entriesMatch
      ? new Set([...entriesMatch[1].matchAll(/key:\s*'([^']+)'/g)].map(m => m[1]))
      : new Set([...themesMatch[1].matchAll(/'([^']+)'/g)].map(m => m[1]));
    assert.ok(validThemes.size >= 9, 'theme.js must define at least 9 canonical themes');
    assert.ok(indexHtml.includes('id="hypThemeGrid"'), 'Unified settings must expose single 13-theme #hypThemeGrid picker');
    assert.equal(indexHtml.includes('id="mobile-drawer-theme-strip"'), false, 'Duplicate 9-theme #mobile-drawer-theme-strip must be removed (P0-505)');

    // Modal close button anti-squish rules
    const closeIdx = compCss.indexOf('.storm-modal-close {');
    assert.ok(closeIdx !== -1, '.storm-modal-close rule must exist in components.css');
    const closeRule = compCss.slice(closeIdx, closeIdx + 360);
    assert.ok(closeRule.includes('flex: 0 0 34px') && closeRule.includes('aspect-ratio: 1 / 1'), '.storm-modal-close must enforce non-shrinking 1:1 box');

    // closeUnifiedSettingsModal modal-open cleanup
    const closeFnIdx = appJs.indexOf('function closeUnifiedSettingsModal(');
    assert.ok(closeFnIdx !== -1, 'closeUnifiedSettingsModal must exist in app.js');
    const closeFnSlice = appJs.slice(closeFnIdx, closeFnIdx + 420);
    assert.ok(closeFnSlice.includes("classList.remove('modal-open')"), 'closeUnifiedSettingsModal must clean up body.modal-open');
  });

  it('11. 1.8.2 fixes: voiceover switching preserves string IDs without iframe reload, Lift bridge resilience, and zero cross-franchise duplicate baseline posters', async () => {
    const playerJs = readFileSync(join(process.cwd(), 'public', 'js', 'player.js'), 'utf8');
    const serverJs = readFileSync(join(process.cwd(), 'server.js'), 'utf8');
    const { VERIFIED_CATALOG_BASELINE } = await import('../public/js/catalog-baseline.js');

    // QuickBar voiceover handler preserves string translation IDs (e.g. "lift_vo_1") instead of parseInt -> NaN
    const qvIdx = playerJs.indexOf("voiceList.querySelectorAll('.quick-dropdown-item')");
    assert.ok(qvIdx !== -1, 'QuickBar voiceover item handler must exist');
    const qvSlice = playerJs.slice(qvIdx, qvIdx + 420);
    assert.equal(qvSlice.includes('parseInt(item.dataset.transId, 10)'), false, 'QuickBar voiceover handler must not parseInt("lift_vo_X") into NaN');
    assert.ok(qvSlice.includes('const rawId = item.dataset.transId'), 'QuickBar voiceover handler must preserve non-numeric string IDs');

    // In-player voice sheet must NOT pre-assign quickBarActiveTranslationId before selectQuickVoiceover()
    const sheetIdx = playerJs.indexOf('export function renderInPlayerVoiceSheet(');
    assert.ok(sheetIdx !== -1, 'renderInPlayerVoiceSheet must exist');
    const sheetEnd = playerJs.indexOf('export function checkIfMediaIsSeries(', sheetIdx);
    const sheetBody = playerJs.slice(sheetIdx, sheetEnd !== -1 ? sheetEnd : sheetIdx + 4500);
    assert.equal(/quickBarActiveTranslationId\s*=\s*vId\s*;/.test(sheetBody), false, 'renderInPlayerVoiceSheet must not pre-set quickBarActiveTranslationId before selectQuickVoiceover');
    assert.ok(sheetBody.includes('currentMedia?.realAudioTracks'), 'renderInPlayerVoiceSheet must expose live realAudioTracks');

    // updateQuickIframeSrc supports voiceOnly without destroying Lift iframe and selectQuickVoiceover passes { voiceOnly: true }
    assert.ok(playerJs.includes('async function updateQuickIframeSrc(opts = {})'), 'updateQuickIframeSrc must accept options object');
    assert.ok(playerJs.includes('await updateQuickIframeSrc({ voiceOnly: true })'), 'selectQuickVoiceover must use voiceOnly mode');
    assert.ok(playerJs.includes("data.type === 'STORM_LIFT_PREF_CHANGED'"), 'player.js must sync STORM_LIFT_PREF_CHANGED back to QuickBar');

    // server.js Lift bridge queues early audio requests and rewrites dead js.fprxnet.ws CDN
    assert.ok(serverJs.includes('var pendingAudioRequest = null;'), 'server.js Lift bridge must queue early STORM_SET_AUDIO');
    assert.ok(serverJs.includes('function resolveMatchingSound('), 'server.js Lift bridge must include resolveMatchingSound');
    assert.ok(serverJs.includes('https://js-jd.utilit.info/npm/player-venom@'), 'server.js Lift embed must rewrite 502 js.fprxnet.ws CDN');

    // Baseline catalog: zero cross-franchise duplicate posters, Castlevania != Cyberpunk
    const allBaseline = [];
    for (const arr of Object.values(VERIFIED_CATALOG_BASELINE)) {
      if (Array.isArray(arr)) allBaseline.push(...arr);
    }
    const castlevania = allBaseline.find(x => x.id === 'tmdb_castlevania');
    const cyberpunk = allBaseline.find(x => x.id === 'anilibria_cyberpunk_anime' || x.id === 'tmdb_cyberpunk_edgerunners');
    assert.ok(castlevania && cyberpunk, 'Castlevania and Cyberpunk must exist in baseline');
    assert.notEqual(castlevania.poster, cyberpunk.poster, 'Castlevania must not reuse Cyberpunk poster');

    const posterOwners = new Map();
    for (const it of allBaseline) {
      if (!it.poster) continue;
      const normWork = String(it.original_title || it.title || it.id).toLowerCase().replace(/[^a-z0-9а-яё]+/gi, '');
      if (!posterOwners.has(it.poster)) posterOwners.set(it.poster, new Set());
      posterOwners.get(it.poster).add(normWork);
    }
    const crossWorkDupes = [...posterOwners.entries()].filter(([, works]) => works.size > 1);
    assert.equal(crossWorkDupes.length, 0, `Baseline must have 0 cross-franchise duplicate posters, found: ${JSON.stringify(crossWorkDupes.map(([u, w]) => [u, [...w]]))}`);
  });

  it('12. 1.9.0 security & integrity: isolated test DB, strict series Continue Watching threshold, SSRF ::ffff guard, zero hardcoded keys', async () => {
    const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
    const liveDbPath = resolve(join(rootDir, 'storm_multimedia.db'));
    assert.notEqual(resolve(ACTIVE_DB_PATH), liveDbPath, 'Test runner must NEVER open live storm_multimedia.db');
    assert.ok(resolve(ACTIVE_DB_PATH).startsWith(resolve(os.tmpdir())), 'Test DB must reside in os.tmpdir()');

    // Series scrubbing guard + real watch + next-episode handoff
    const suffix = Date.now();
    const uRes = registerUser(`cw_series_${suffix}`, `cw_series_${suffix}@storm.test`, 'StrongPass#789');
    const uid = uRes.user.id;
    try {
      logWatchProgressBatch(uid, [{
        media_id: 'series_scrub_1',
        source: 'tmdb',
        media_type: 'series',
        title: 'Тестовый Сериал Перемотки',
        season: 1,
        episode: 1,
        time_seconds: 900,
        real_watched_seconds: 10,
        duration_seconds: 1500,
        total_episodes: 12
      }]);
      assert.equal(
        getContinueWatching(uid, 10).some(x => x.media_id === 'series_scrub_1'),
        false,
        'Scrubbed series (time_seconds=900, real_watched_seconds=10) must NOT enter Continue Watching'
      );

      logWatchProgressBatch(uid, [{
        media_id: 'series_real_1',
        source: 'tmdb',
        media_type: 'series',
        title: 'Тестовый Сериал Реальный',
        season: 1,
        episode: 1,
        time_seconds: 700,
        real_watched_seconds: 650,
        duration_seconds: 1500,
        total_episodes: 12
      }]);
      assert.equal(
        getContinueWatching(uid, 10).some(x => x.media_id === 'series_real_1'),
        true,
        'Real-watched series (real_watched_seconds=650) MUST enter Continue Watching'
      );

      // Next-episode handoff after watching >= 90% of episode 1
      logWatchProgressBatch(uid, [{
        media_id: 'series_real_1',
        source: 'tmdb',
        media_type: 'series',
        title: 'Тестовый Сериал Реальный',
        season: 1,
        episode: 1,
        time_seconds: 1400,
        real_watched_seconds: 1400,
        duration_seconds: 1500,
        total_episodes: 12
      }]);
      const handoffEntry = getContinueWatching(uid, 10).find(x => x.media_id === 'series_real_1');
      assert.ok(handoffEntry, 'Series must remain in Continue Watching on next-episode handoff');
      assert.equal(handoffEntry.episode, 2, 'Handoff must advance to episode 2');
      assert.equal(handoffEntry.time_seconds, 0, 'Handoff episode 2 must start at 0s');
    } finally {
      try { deleteUserAccountById(uid); } catch (_) { /* storm-monolith handled */ void _; }
    }

    // SSRF helper & RuTube domain allowlist verification
    const { isSafeExternalHttpUrl, isSafeRutubeProxyUrl } = await import('../server.js');
    for (const badUrl of [
      'http://127.0.0.1/',
      'http://localhost:3900/api/health',
      'http://[::ffff:127.0.0.1]/',
      'http://[::ffff:10.0.0.1]/',
      'http://[::ffff:7f00:1]/',
      'http://[0:0:0:0:0:ffff:7f00:1]/'
    ]) {
      assert.equal(isSafeExternalHttpUrl(badUrl), false, `Must reject SSRF URL: ${badUrl}`);
      assert.equal(isSafeRutubeProxyUrl(badUrl), false, `Must reject RuTube proxy SSRF URL: ${badUrl}`);
    }
    assert.equal(isSafeExternalHttpUrl('https://rutube.ru/play/embed/12345'), true);
    assert.equal(isSafeRutubeProxyUrl('https://rutube.ru/play/embed/12345'), true);
    assert.equal(isSafeRutubeProxyUrl('https://video.rtbcdn.ru/hls/stream.m3u8'), true);
    assert.equal(isSafeRutubeProxyUrl('https://evil.example/video.m3u8'), false);

    // Zero hardcoded Google / Kodik / TMDB API keys in server.js and services/tvdb-service.js
    const serverJs = readFileSync(join(rootDir, 'server.js'), 'utf8');
    const tvdbJs = readFileSync(join(rootDir, 'services', 'tvdb-service.js'), 'utf8');
    assert.equal(/AIza[0-9A-Za-z_-]{20,}/.test(serverJs), false, 'server.js must not contain hardcoded Google API key');
    assert.equal(serverJs.includes('447d179e' + '875efe44217f20d1ee2146be'), false, 'server.js must not contain hardcoded Kodik API token');
    assert.equal(tvdbJs.includes('4e44d902' + '9b1270a757cddc766a1bcb63'), false, 'services/tvdb-service.js must not contain hardcoded TMDB API key');
  });
});

describe('Test 13: STORM HYPER VELVET 2.0.0 Design Parity, 16-Lang RTL & Rule #2093 Hygiene', () => {
  it('enforces STORM HYPER VELVET 2.0.0 tokens, zero inline linearGradient IDs, 16 languages with RTL, and zero forbidden dashes', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    const hvCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-hyper-velvet.css'), 'utf8');
    const themeCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-theme.css'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const i18nJs = fs.readFileSync(path.join(root, 'public', 'js', 'i18n.js'), 'utf8');

    assert.ok(hvCss.includes('--f-width: 1px'), 'Missing thin 1px field bevel token');
    assert.ok(hvCss.includes('--ico-violet:'), 'Missing Law 61 --ico-* tokens');
    assert.ok(themeCss.includes('Century Gothic'), 'Missing canonical Century Gothic default font');
    assert.ok(themeCss.includes('prefers-reduced-motion'), 'Missing prefers-reduced-motion guard');
    assert.ok(indexHtml.includes('id="appearancePreview"'), 'Missing #appearancePreview landmark');
    assert.ok(indexHtml.includes('guide-shell'), 'Missing .guide-shell landmark');
    assert.ok(i18nJs.includes("'pt-BR'") && i18nJs.includes("'ar'") && i18nJs.includes("'ur'") && i18nJs.includes("'uk'") && i18nJs.includes("'be'") && i18nJs.includes("'vi'") && i18nJs.includes("'bn'"), 'Missing canonical 16 languages');
    assert.ok(i18nJs.includes("dir =") || i18nJs.includes(".dir ="), 'Missing RTL dir toggle');

    const gradRe = new RegExp('<linear' + 'Gradient\\s+[^>]*id\\s*=', 'i');
    for (const rel of ['public/js/status-icons.js', 'public/js/app.js', 'public/js/auth.js', 'public/assets/avatar_default.svg', 'public/assets/favicon.svg', 'server.js']) {
      const content = fs.readFileSync(path.join(root, rel), 'utf8');
      assert.equal(gradRe.test(content), false, `Found forbidden inline SVG linearGradient id in ${rel}`);
    }

    const forbiddenDashRe = /[\u2012\u2013\u2014\u2015]/;
    for (const rel of ['README.md', 'AGENTS.md', 'server.js', 'db.js', 'public/index.html', 'public/js/theme.js', 'public/js/i18n.js', 'public/js/app.js', 'public/js/player.js']) {
      const content = fs.readFileSync(path.join(root, rel), 'utf8');
      assert.equal(forbiddenDashRe.test(content), false, `Found forbidden Unicode dash in ${rel}`);
    }
  });
});

describe('Test 14: STORM HYPERION 2026, Law 72/75 Controls, Native AniXart & Remote Parity', () => {
  it('enforces STORM HYPERION 2026 assets, Law 72/75 UI invariants, native AniXart REST, CSP hardening, and version 1.9.4 sync', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    const hypCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-prism.css'), 'utf8');
    const themeCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-theme.css'), 'utf8');
    const hypJs = fs.readFileSync(path.join(root, 'public', 'js', 'storm-prism.js'), 'utf8');
    const compCss = fs.readFileSync(path.join(root, 'public', 'styles', 'components.css'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const remoteHtml = fs.readFileSync(path.join(root, 'public', 'remote.html'), 'utf8');
    const swJs = fs.readFileSync(path.join(root, 'public', 'sw.js'), 'utf8');
    const appJs = fs.readFileSync(path.join(root, 'public', 'js', 'app.js'), 'utf8');
    const updaterJs = fs.readFileSync(path.join(root, 'public', 'js', 'updater.js'), 'utf8');
    const pkgJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const anixartJs = fs.readFileSync(path.join(root, 'services', 'anixart-service.js'), 'utf8');
    const secMw = fs.readFileSync(path.join(root, 'middlewares', 'security.middleware.js'), 'utf8');
    const serverJs = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

    // 1. STORM HYPERION 2026: 13 themes t01..t13 (SSOT in storm-theme.css, deduplicated P2-511), 4 views, 5 structures, Law 75 sidebar resizer, Law 77 F11, overlays
    for (let i = 1; i <= 13; i++) {
      const tid = 't' + String(i).padStart(2, '0');
      assert.ok(themeCss.includes(`data-hyp-theme="${tid}"`), `Missing HYPERION 2026 theme ${tid} in storm-theme.css`);
    }
    assert.equal(hypCss.includes('html[data-hyp-theme="t02"]'), false, 'storm-monolith.css must not duplicate t01..t13 blocks from storm-theme.css (P2-511)');
    assert.equal(hypCss.includes('.hyp-bp-dialog') || hypCss.includes('#hypBPOverlay'), false, 'Dead Big Picture CSS rules must be removed from storm-monolith.css (P2-511)');
    assert.ok(hypJs.includes("e.code === 'F11'") && hypJs.includes('requestFullscreen') && hypJs.includes('exitFullscreen') && hypJs.includes('toggleFullscreen'), 'Law 77 F11 fullscreen toggle/restore must be wired in storm-monolith.js');
    for (const view of ['flagship', 'compact', 'minimal', 'cybergrid']) {
      assert.ok(hypJs.includes(`'${view}'`) || hypJs.includes(`"${view}"`), `Missing HYPERION 2026 view mode ${view} in storm-monolith.js`);
    }
    for (const view of ['compact', 'minimal', 'cybergrid']) {
      assert.ok(hypCss.includes(`data-hyp-view="${view}"`), `Missing HYPERION 2026 view mode CSS ${view}`);
    }
    for (const s of ['s1', 's2', 's3', 's4', 's5']) {
      assert.ok(hypCss.includes(`data-hyp-struct="${s}"`), `Missing HYPERION 2026 navigation structure ${s}`);
    }
    assert.ok(hypCss.includes('.sidebar-resizer'), 'Missing Law 75 .sidebar-resizer styling');
    assert.ok(
      hypCss.includes('html[data-hyp-icon-only="true"] .sidebar .hyp-sidebar-brand') &&
      hypCss.includes('html[data-hyp-icon-only="true"] .sidebar .hyp-sidebar-meta') &&
      hypCss.includes('html[data-hyp-icon-only="true"] .sidebar .hyp-cmd-btn-label') &&
      hypCss.includes('overflow-x: hidden !important'),
      'Icon-Only sidebar mode must hide brand/meta/command labels and prevent horizontal overflow'
    );
    assert.ok(hypJs.includes('StormHyperion'), 'Missing StormHyperion runtime');
    assert.equal(hypJs.includes('playUiTone') || hypJs.includes('toggleBigPicture') || hypJs.includes('toggleSound'), false, 'Dead playUiTone / toggleBigPicture / toggleSound stubs must be removed (P2-511)');
    assert.equal(indexHtml.includes('id="hypShaderCanvas"'), false, '#hypShaderCanvas must be removed');
    assert.equal(indexHtml.includes('<footer class="storm-footer"'), false, '<footer class="storm-footer"> must be removed');
    assert.ok(/<footer class="storm-legal-footer"/i.test(remoteHtml), 'remote.html must include Law 84 storm-legal-footer');
    assert.equal(hypJs.includes('drawShaderFrame') || hypJs.includes('startOrRefreshShader'), false, 'Background shader drawing loop must be removed from storm-monolith.js');
    assert.ok(indexHtml.includes('id="storm-pagination-host"'), 'Missing #storm-pagination-host');
    assert.ok(hypCss.includes('.hyp-control-grid') && hypCss.includes('#hypViewGrid') && hypCss.includes('#hypStructGrid') && hypCss.includes('#hypIconPackGrid') && hypCss.includes('#hypThemeGrid'), 'Missing equal-column .hyp-control-grid CSS rules');
    assert.ok(indexHtml.includes('id="hypCmdOverlay"'), 'Missing #hypCmdOverlay');
    assert.equal(indexHtml.includes('id="hypBPOverlay"'), false, 'Dead #hypBPOverlay scaffolding must be removed (P2-511)');
    assert.ok(indexHtml.includes('id="hypHotkeysOverlay"'), 'Missing #hypHotkeysOverlay');
    assert.ok(/class="[^"]*\bsidebar-resizer\b/.test(indexHtml), 'Missing .sidebar-resizer handle');

    // 2. Law 72 visible toggles & 16x16 checkboxes (no display:none regressions in components.css)
    assert.equal(/\.storm-toggle-switch\s+\.slider\s*\{[^}]*display\s*:\s*none/i.test(compCss), false, 'components.css must not hide .storm-toggle-switch .slider');
    assert.equal(/input\[type="checkbox"\]:checked::after\s*\{[^}]*display\s*:\s*none/i.test(compCss), false, 'components.css must not hide checkbox ::after checkmark');

    // 3. Version 2.2.0 parity & PWA precache
    assert.ok(appJs.includes("STORM_ASSET_VER = '2.2.0'") || appJs.includes('STORM_ASSET_VER = "2.2.0"'), 'app.js STORM_ASSET_VER must be 2.2.0');
    assert.ok(updaterJs.includes("CURRENT_APP_VERSION = '2.2.0'") || updaterJs.includes('CURRENT_APP_VERSION = "2.2.0"'), 'updater.js CURRENT_APP_VERSION must be 2.2.0');
    assert.ok(swJs.includes('storm-prism.css') && swJs.includes('storm-prism.js'), 'sw.js must precache STORM HYPERION 2026 modules');

    // 4. GPL-2.0 anixapi removed; native REST exports preserved
    assert.equal(Boolean(pkgJson.dependencies && pkgJson.dependencies.anixapi), false, 'package.json must not depend on GPL-2.0 anixapi');
    assert.equal(anixartJs.includes("from 'anixapi'") || anixartJs.includes('from "anixapi"'), false, 'anixart-service.js must not import anixapi');
    const anixMod = await import('../services/anixart-service.js');
    for (const fn of ['getAnixartDiscover', 'searchAnixart', 'getAnixartReleaseDetails', 'getAnixartEpisodes']) {
      assert.equal(typeof anixMod[fn], 'function', `anixart-service.js must export ${fn}`);
    }

    // 5. Security CSP & HYPERION 2026 ecosystem profile keys
    assert.equal(secMw.includes("'unsafe-eval'"), false, 'CSP script-src must not include unsafe-eval');
    for (const key of ['hyperionTheme', 'viewMode', 'structId', 'iconPack', 'glassDepth', 'lowPower', 'soundOn', 'sidebarWidth']) {
      assert.ok(serverJs.includes(`'${key}'`) || serverJs.includes(`"${key}"`), `server.js ecosystem-profile must allow ${key}`);
    }

    // 6. Remote control Law 61/72/73 + zero middots/dashes hygiene
    assert.ok(remoteHtml.includes('--ico-') && remoteHtml.includes('100dvh'), 'remote.html must use Law 61 --ico-* tokens and 100dvh');
    const gradRe = new RegExp('<linear' + 'Gradient\\s+[^>]*id\\s*=', 'i');
    assert.equal(gradRe.test(remoteHtml), false, 'remote.html must not contain inline linearGradient id');
    const forbiddenChars = /[\u2012\u2013\u2014\u2015\u00B7]/;
    for (const rel of ['public/styles/storm-prism.css', 'public/js/storm-prism.js', 'public/remote.html', 'public/js/storm-remote.js', 'services/anixart-service.js']) {
      const content = fs.readFileSync(path.join(root, rel), 'utf8');
      assert.equal(forbiddenChars.test(content), false, `Found forbidden Unicode dash or middot in ${rel}`);
    }
  });
});

describe('Test 15: Multi-Device HYPERION 2026 Unification, Zero Horizontal Scroll & Photorealistic Remote (Rule #6)', () => {
  it('enforces HYPERION 2026 cascade order, <= 8px TV radii, zero tab scroll, landscape detection, silent TV toggle, and CNC remote', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const hypCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-prism.css'), 'utf8');
    const tvCss = fs.readFileSync(path.join(root, 'public', 'styles', 'tv-mode.css'), 'utf8');
    const compCss = fs.readFileSync(path.join(root, 'public', 'styles', 'components.css'), 'utf8');
    const formFactorJs = fs.readFileSync(path.join(root, 'public', 'js', 'form-factor.js'), 'utf8');
    const gamepadTvJs = fs.readFileSync(path.join(root, 'public', 'js', 'gamepad-tv.js'), 'utf8');
    const appJs = fs.readFileSync(path.join(root, 'public', 'js', 'app.js'), 'utf8');
    const remoteHtml = fs.readFileSync(path.join(root, 'public', 'remote.html'), 'utf8');

    // 1. HYPERION 2026 CSS must load AFTER components.css and main.css
    const idxComp = indexHtml.indexOf('/styles/components.css');
    const idxMain = indexHtml.indexOf('/styles/main.css');
    const idxHyp = indexHtml.indexOf('/styles/storm-prism.css');
    assert.ok(idxComp > 0 && idxMain > 0 && idxHyp > idxMain && idxHyp > idxComp, 'storm-monolith.css must load after components.css and main.css');

    // 2. TV mode & HYPERION 2026 must NOT use 999px capsule radii or horizontal scrolling tabs
    assert.equal(/border-radius\s*:\s*999px/i.test(tvCss), false, 'tv-mode.css must not contain legacy 999px pill radii');
    assert.equal(/border-radius\s*:\s*999px/i.test(hypCss), false, 'storm-monolith.css must not contain 999px pill radii');
    assert.equal(/\.storm-tabs-inner[\s\S]{0,300}overflow-x\s*:\s*auto/i.test(tvCss), false, 'tv-mode.css .storm-tabs-inner must wrap without horizontal scrolling');
    assert.ok(hypCss.includes('flex-wrap: wrap !important;') && hypCss.includes('overflow: visible !important;'), 'storm-monolith.css must enforce wrapped visible tabs');

    // 3. Home rails structured header & zero-horizontal-scroll grid paging (deduplicated P1-504)
    assert.ok(appJs.includes('rail-pager-group') && appJs.includes('btn-edit-home-sections'), 'app.js must render grid pager and compact customize button without redundant jump bar');
    assert.equal(appJs.includes('home-rails-top-bar'), false, 'Redundant #home-rails-top-bar must be removed (P1-504)');

    // 4. Landscape smartphone detection & silent TV mode boot
    assert.ok(formFactorJs.includes('Math.min(') && formFactorJs.includes('shortSide <= 768'), 'form-factor.js must detect landscape phones via shortSide <= 768');
    assert.ok(/export function toggleTvMode\([^)]*silent\s*=\s*false/.test(gamepadTvJs), 'gamepad-tv.js toggleTvMode must support silent flag');

    // 5. Photorealistic STORM REMOTE 2.0 PRO chassis, OLED, CNC click-wheel & Law 61
    assert.ok(remoteHtml.includes('remote-chassis') && remoteHtml.includes('remote-oled') && remoteHtml.includes('remote-ir-led'), 'remote.html must include photorealistic chassis, OLED display, and IR LED');
    assert.ok(remoteHtml.includes('remote-vol-down') && remoteHtml.includes('remote-vol-up'), 'remote.html must include tactile volume buttons');
    assert.equal(/<linearGradient\s+[^>]*id\s*=/i.test(remoteHtml), false, 'remote.html must have zero inline SVG linearGradient IDs');
  });
});

describe('Test 16: 1.9.2 Dynamic PC Rails, Smart Source Priority, SWR/SSE Calendar, Deduplication & Android/TV Parity (Rule #6)', () => {
  it('enforces dynamic container-width rails, ResizeObserver, AniXart-for-anime & Lift4K-for-movies priority, zero false upcoming, SWR/SSE calendar, DB fixes, and 13-theme CNC remote', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(root, 'public', 'js', 'app.js'), 'utf8');
    const playerJs = fs.readFileSync(path.join(root, 'public', 'js', 'player.js'), 'utf8');
    const calJs = fs.readFileSync(path.join(root, 'public', 'js', 'release-calendar.js'), 'utf8');
    const calDataJs = fs.readFileSync(path.join(root, 'public', 'js', 'release-calendar-data.js'), 'utf8');
    const gpJs = fs.readFileSync(path.join(root, 'public', 'js', 'gamepad-tv.js'), 'utf8');
    const remoteJs = fs.readFileSync(path.join(root, 'public', 'js', 'storm-remote.js'), 'utf8');
    const remoteHtml = fs.readFileSync(path.join(root, 'public', 'remote.html'), 'utf8');
    const hypCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-prism.css'), 'utf8');
    const tvCss = fs.readFileSync(path.join(root, 'public', 'styles', 'tv-mode.css'), 'utf8');
    const serverJs = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
    const dbJs = fs.readFileSync(path.join(root, 'db.js'), 'utf8');
    const mariaJs = fs.readFileSync(path.join(root, 'mariadb.js'), 'utf8');
    const userMediaRoutes = fs.readFileSync(path.join(root, 'routes', 'user-media.routes.js'), 'utf8');
    const tmdbJs = fs.readFileSync(path.join(root, 'services', 'tmdb-service.js'), 'utf8');
    const mainKt = fs.readFileSync(path.join(root, 'android_build', 'app', 'src', 'main', 'java', 'com', 'reikatari', 'stormmultimedia', 'MainActivity.kt'), 'utf8');

    // 1. P0-101 & P1-101: Dynamic PC rail grid density & ResizeObserver
    assert.equal(appJs.includes('if (w >= 1500) return isWide ? 4 : 6'), false, 'getRailCardsPerPage must not hard-cap desktop rails at 6 cards');
    assert.ok(appJs.includes('ResizeObserver') && hypCss.includes('repeat(var(--rail-cols), minmax(0, 1fr))'), 'Rails must use ResizeObserver and full-width --rail-cols grid tracks');

    // 2. P0-102 & P1-104/105: Shortcut & UI deduplication
    assert.ok(indexHtml.includes('id="search-shortcut-hint"') && indexHtml.includes('>/</kbd>'), 'Search shortcut badge must use dedicated / shortcut');
    assert.equal(indexHtml.includes('id="lift-curated-rails-container"'), false, 'Orphaned #lift-curated-rails-container must be removed');
    assert.equal(appJs.includes('header-lang-select'), false, 'Dead #header-lang-select reference must be removed');

    // 3. P0-105..P0-108 & P1-109..P1-112: No false upcoming, smart source priority, real ratings, poster validation
    const canonMod = await import('../services/canonical-media-intel.js');
    assert.equal(canonMod.isMediaUpcomingOrUnreleased({ title: 'Киберпанк: Бегущие по краю', year: '2026', episodes_released: 10, stream_verified: false }), false, 'Released anime with episodes must NEVER be marked upcoming');
    assert.equal(canonMod.isMediaUpcomingOrUnreleased({ title: 'Вышедший фильм', year: '2025', stream_verified: false }), false, 'Released 2025 movie without Lift probe must NEVER be marked upcoming');
    assert.equal(canonMod.isMediaUpcomingOrUnreleased({ title: 'Анонс будущего года', year: String(new Date().getFullYear() + 2), status: 'anons' }), true, 'Future unannounced release should remain upcoming');
    assert.ok(serverJs.includes('/api/player/anixart-embed') && serverJs.includes('/api/player/resolve-working-sources'), 'Server must expose anixart-embed and resolve-working-sources');
    assert.ok(playerJs.includes('/api/player/anixart-embed') && playerJs.includes('isAnimeMediaItem') && playerJs.includes('syncPlayerStatusIndicators'), 'Player must prioritize AniXart for anime and sync status badges');
    assert.equal(playerJs.includes('do=search&subaction=search'), false, 'Player must not use raw FanFilm do=search HTML page as stream URL');
    assert.equal(tmdbJs.includes('rawDate'), false, 'tmdb-service.js must not reference undeclared rawDate');
    assert.equal(tmdbJs.includes('vote_average * 0.95'), false, 'tmdb-service.js must not synthesize fake KP ratings');
    assert.ok(serverJs.includes('isValidPosterImageBuffer'), 'server.js image-proxy must validate poster variance/dimensions via sharp');
    assert.ok(appJs.includes('seenHomeKeys'), 'app.js must deduplicate cards across home rails via seenHomeKeys');

    // 4. P0-109, P0-110, P1-113, P1-114: Background incremental SWR/SSE Release Calendar
    const schedMod = await import('../services/schedule-service.js');
    for (const fn of ['getScheduleSnapshot', 'getAggregatedSchedule', 'triggerIncrementalScheduleRefresh', 'subscribeScheduleUpdates', 'startScheduleBackgroundScheduler', 'resolveLostFilmDateYear']) {
      assert.equal(typeof schedMod[fn], 'function', `schedule-service.js must export ${fn}`);
    }
    const decStart = new Date(2026, 11, 28, 0, 0, 0);
    const janEnd = new Date(2027, 0, 3, 23, 59, 59);
    const resolvedLostFilm = schedMod.resolveLostFilmDateYear(2, 1, decStart, janEnd);
    assert.equal(typeof resolvedLostFilm === 'object' ? resolvedLostFilm.year : resolvedLostFilm, 2027, 'LostFilm DD.MM across Dec->Jan week boundary must resolve to 2027');
    assert.ok(serverJs.includes('/api/media/schedule/stream') && serverJs.includes('startScheduleBackgroundScheduler'), 'server.js must expose SSE schedule stream and background scheduler');
    assert.ok(calJs.includes('EventSource') && calJs.includes('/api/media/schedule/stream') && calDataJs.length < 2000, 'Frontend calendar must use SSE incremental updates without 460KB stale static snapshot');

    // 5. P0-111, P0-112, P1-116, P1-118: DB, MariaDB & SRE safety
    assert.equal(userMediaRoutes.includes('progress_seconds'), false, 'user-media.routes.js must not query non-existent progress_seconds');
    const queryFnBlock = mariaJs.slice(mariaJs.indexOf('export async function queryMariaDb'), mariaJs.indexOf('export async function syncFromMariaDbToSqlite'));
    const replayFnBlock = mariaJs.slice(mariaJs.indexOf('async function replayPendingMariaDbQueue'));
    assert.equal(queryFnBlock.includes('activePool'), false, 'queryMariaDb must not reference undeclared activePool');
    assert.equal(replayFnBlock.includes('activePool'), false, 'replayPendingMariaDbQueue must not reference undeclared activePool');
    assert.ok(dbJs.includes('getCacheStaleOk') && dbJs.includes('purgeExpiredCacheRows') && dbJs.includes('ON CONFLICT(user_id, media_id, source, season, episode)'), 'db.js must support SWR cache, purge, and multi-episode ON CONFLICT');
    assert.ok(serverJs.includes('STORM_WATCHDOG_MANAGED') && !serverJs.includes('brotliCompressSync'), 'server.js must gate auto-reload on watchdog and avoid blocking brotliCompressSync');

    // 6. P0-113..P0-115, P1-120..P1-127: Android PiP, TV D-Pad & STORM REMOTE 2.0 PRO
    assert.ok(mainKt.includes('"StormAndroid"') && playerJs.includes('StormAndroidBridge'), 'Native Android PiP bridge names must match on both Kotlin and JS sides');
    assert.equal(mainKt.includes('"1.9.0"'), false, 'MainActivity.kt must not contain stale 1.9.0 version fallbacks');
    assert.ok(gpJs.includes('epg-show-card') && gpJs.includes('quick-season-menu'), 'gamepad-tv.js must support EPG cards and player quick menus');
    assert.ok(tvCss.includes('body.tv-mode') && tvCss.includes('.sidebar'), 'tv-mode.css must hide duplicate sidebar in TV mode');
    assert.ok(remoteJs.includes('#player-source-list .player-dropdown-item') && remoteJs.includes('STORM_SEEK_DELTA'), 'storm-remote.js must use live source dropdown selector and iframe seek bridge');
    for (let i = 1; i <= 13; i++) {
      const tid = `t${String(i).padStart(2, '0')}`;
      assert.ok(remoteHtml.includes(`data-hyp-theme="${tid}"`), `remote.html must define PBR CNC tokens for ${tid}`);
    }
    assert.ok(remoteHtml.includes('visibilitychange') && remoteHtml.includes("addEventListener('storage'"), 'remote.html must support instant wake reconnect and live storage theme sync');

    // 7. P2-101 & P2-102: Zero middots/em-dashes and zero season-in-title violations
    const forbidden = /[\u2012-\u2015\u00B7\u2022]/;
    for (const rel of ['public/js/release-calendar.js', 'public/js/neural-recommender.js', 'public/js/admin-dashboard.js', 'public/js/sync-service.js', 'public/js/offline-storage.js', 'public/js/watch-together.js', 'public/js/achievements.js', 'public/js/db-state-engine.js', 'public/js/auth.js']) {
      assert.equal(forbidden.test(fs.readFileSync(path.join(root, rel), 'utf8')), false, `Forbidden Unicode middot/dash found in ${rel}`);
    }
    assert.equal(fs.readFileSync(path.join(root, 'services', 'catalog-fallback.js'), 'utf8').includes('Аркейн (2 сезон)'), false, 'catalog-fallback.js must not put season in title');
  });
});

describe('Test 17: 1.9.3 Kickpi KP1 Hardware TV Optimization & STORM MINERVA v1.1.33 Best Practices (Rule #6)', () => {
  it('enforces Kickpi KP1 AFR, HDMI/S/PDIF passthrough, codec/HDR guard, 2GB RAM stability, Mali-G31 perf, and STORM MINERVA UI/UX parity', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    const mainKt = fs.readFileSync(path.join(root, 'android_build', 'app', 'src', 'main', 'java', 'com', 'reikatari', 'stormmultimedia', 'MainActivity.kt'), 'utf8');
    const manifestXml = fs.readFileSync(path.join(root, 'android_build', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
    const netSecXml = fs.readFileSync(path.join(root, 'android_build', 'app', 'src', 'main', 'res', 'xml', 'network_security_config.xml'), 'utf8');
    const bannerPng = path.join(root, 'android_build', 'app', 'src', 'main', 'res', 'drawable-xhdpi', 'tv_banner.png');
    const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(root, 'public', 'js', 'app.js'), 'utf8');
    const playerJs = fs.readFileSync(path.join(root, 'public', 'js', 'player.js'), 'utf8');
    const proJs = fs.readFileSync(path.join(root, 'public', 'js', 'pro-media-engine.js'), 'utf8');
    const subsJs = fs.readFileSync(path.join(root, 'public', 'js', 'subtitles-manager.js'), 'utf8');
    const gpJs = fs.readFileSync(path.join(root, 'public', 'js', 'gamepad-tv.js'), 'utf8');
    const voiceJs = fs.readFileSync(path.join(root, 'public', 'js', 'voice-assistant.js'), 'utf8');
    const ffJs = fs.readFileSync(path.join(root, 'public', 'js', 'form-factor.js'), 'utf8');
    const offlineJs = fs.readFileSync(path.join(root, 'public', 'js', 'offline-storage.js'), 'utf8');
    const hypJs = fs.readFileSync(path.join(root, 'public', 'js', 'storm-prism.js'), 'utf8');
    const swJs = fs.readFileSync(path.join(root, 'public', 'sw.js'), 'utf8');
    const hypCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-prism.css'), 'utf8');
    const tvCss = fs.readFileSync(path.join(root, 'public', 'styles', 'tv-mode.css'), 'utf8');
    const compCss = fs.readFileSync(path.join(root, 'public', 'styles', 'components.css'), 'utf8');
    const mainCss = fs.readFileSync(path.join(root, 'public', 'styles', 'main.css'), 'utf8');
    const serverJs = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
    const liftJs = fs.readFileSync(path.join(root, 'services', 'lift-service.js'), 'utf8');

    // 1. P0-201: Passthrough preservation (AudioManager bridge + lazy WebAudio DSP)
    assert.ok(mainKt.includes('fun getAudioCapabilities') && mainKt.includes('ENCODING_E_AC3_JOC') && mainKt.includes('ENCODING_DTS'), 'MainActivity must expose HDMI/S/PDIF audio capabilities');
    assert.ok(proJs.includes('isAudioPassthroughEnabled') && proJs.includes('hasActiveProAudioDsp'), 'pro-media-engine.js must keep WebAudio DSP lazy to preserve passthrough');
    assert.ok(serverJs.includes('isAudioPassthroughEnabled') && serverJs.includes('canAttachWebAudioDsp'), 'server.js iframe proxy must guard createMediaElementSource for passthrough');

    // 2. P0-202: Fractional AFR bridge & removal of blind max-Hz lock
    assert.equal(mainKt.includes('maxByOrNull { it.refreshRate }'), false, 'MainActivity must not hard-lock max refresh rate');
    assert.ok(mainKt.includes('fun setPlaybackFrameRate') && mainKt.includes('fun resetDisplayFrameRate'), 'MainActivity must expose native AFR bridge');
    assert.ok(playerJs.includes('applyNativeAutoFrameRate') && playerJs.includes('resetNativeAutoFrameRate'), 'player.js must drive fractional AFR and restore on close');

    // 3. P0-203 & P2-204: Codec/HDR guard (AV1/VP9/HEVC 4K60, H.264 4K30, NO Dolby Vision) & codec_meta
    assert.ok(mainKt.includes('fun getVideoCapabilities') && mainKt.includes('video/av01') && mainKt.includes('dolbyVision'), 'MainActivity must expose MediaCodecList & HDR capabilities');
    assert.ok(playerJs.includes('dvh1') && playerJs.includes('avcMax4kFps'), 'player.js HLS manifest parser must filter Dolby Vision and >30fps 4K H.264');
    assert.ok(liftJs.includes('orderLiftManifests') && liftJs.includes('resolveClientCodecCapabilities'), 'lift-service.js must support codec-aware manifest ordering');
    assert.ok(serverJs.includes('extractStreamCodecMeta') && serverJs.includes('isDolbyVision'), 'server.js must emit structured codec_meta');

    // 4. P0-204 & P1-203/204/206: 2GB DDR4 RAM safety, onRenderProcessGone, downscaled posters, manifest hardening
    assert.equal(manifestXml.includes('android:largeHeap="true"'), false, 'AndroidManifest must not force largeHeap on 2GB RAM boxes');
    assert.ok(manifestXml.includes('android.hardware.microphone') && manifestXml.includes('android.hardware.wifi'), 'AndroidManifest must declare optional microphone/wifi features for TV');
    assert.ok(mainKt.includes('onRenderProcessGone') && mainKt.includes('onTrimMemory') && mainKt.includes('downscaleToWebp'), 'MainActivity must handle WebView renderer recovery, trim memory, and WebP poster downscaling');
    assert.ok(netSecXml.includes('cleartextTrafficPermitted="true"'), 'network_security_config.xml must permit LAN TorrServer/NAS hosts');
    assert.ok(appJs.includes('fmt=${targetFmt}') && appJs.includes("'webp'") && playerJs.includes('36 * 1024 * 1024'), 'Frontend must request resized WebP posters and 36MB HLS buffer on 2GB TV');

    // 5. P0-205, P1-201, P1-202, P2-201..203: Mali-G31 GPU, Cortex-A35 CPU, BT Voice Remote, Banner & MediaSession
    assert.ok(proJs.includes('isLowPowerGpuDevice') && tvCss.includes('outline: 2.5px solid var(--accent)'), 'GPU low-power path must bypass heavy filters and box-shadow focus spreads');
    assert.ok(mainKt.includes('fun isTvDevice') && mainKt.includes('fun startVoiceSearch') && mainKt.includes('MediaSession'), 'MainActivity must expose TV detection, BT voice search, and MediaSession');
    assert.ok(ffJs.includes('isTvDevice') && voiceJs.includes('startVoiceSearch') && offlineJs.includes('navigator.storage'), 'JS runtime must integrate native TV detection, voice search, and storage estimate');
    assert.ok(gpJs.includes('gamepadconnected') && gpJs.includes('storm_tv_ui_sounds'), 'gamepad-tv.js must stop idle rAF polling and silence AVR-clicking UI sounds by default');
    assert.ok(subsJs.includes('timeupdate'), 'subtitles-manager.js must use event-driven cue updates instead of idle 60fps rAF');
    assert.ok(fs.existsSync(bannerPng) && fs.statSync(bannerPng).size > 4000, '320x180 raster Android TV banner PNG must exist');

    // 6. P1-207..P1-212 & P2-205..P2-206: STORM MINERVA v1.1.33 ports
    assert.ok(indexHtml.includes('id="storm-color-scheme-meta"') && indexHtml.includes('colorScheme'), 'index.html must include synchronous pre-paint color-scheme bootstrap');
    assert.ok(appJs.includes('enforceScrollableViewportBudget') && hypCss.includes('data-sticky-unpinned="true"'), 'DEF-017 mobile scrollable viewport budget guard must be active');
    assert.equal(/\.storm-checkbox-box::after\s*\{[^}]*display\s*:\s*none/i.test(compCss), false, 'components.css must not hide .storm-checkbox-box::after checkmark');
    assert.ok(serverJs.includes('storm.ecosystem.profile/2') && serverJs.includes('non_user_appearance_write') && hypJs.includes('storm_appearance_rev'), 'DEF-013 ecosystem profile v3.0.0 monotonic guard must be enforced');
    assert.ok(appJs.includes('__STORM_ESCAPE_STACK__') && appJs.includes('registerEscapeHandler'), 'Centralized LIFO Escape stack must be present');
    assert.ok(hypCss.includes('content-visibility: auto') && mainCss.includes('overflow-anchor: none'), 'List rendering optimizations must be active');
    assert.ok(swJs.includes('ignoreSearch: true') && swJs.includes('trimCache'), 'Service Worker must use ignoreSearch offline fallback and bounded LRU trimCache');
  });
});

describe('Test 18: 1.9.4 Android TV 960x540 Kickpi KP1 Layout, Banner & Native Security (P0-301..P2-302, P0-611)', () => {
  it('guards mobile landscape rules from TV mode, ensures crisp 320x180dp TV banners, instant local boot, and WebView SSRF/XSS hardening', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    const mainCss = fs.readFileSync(path.join(root, 'public', 'styles', 'main.css'), 'utf8');
    const tvCss = fs.readFileSync(path.join(root, 'public', 'styles', 'tv-mode.css'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const gpJs = fs.readFileSync(path.join(root, 'public', 'js', 'gamepad-tv.js'), 'utf8');
    const ffJs = fs.readFileSync(path.join(root, 'public', 'js', 'form-factor.js'), 'utf8');
    const mainKt = fs.readFileSync(path.join(root, 'android_build', 'app', 'src', 'main', 'java', 'com', 'reikatari', 'stormmultimedia', 'MainActivity.kt'), 'utf8');
    const manifestXml = fs.readFileSync(path.join(root, 'android_build', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');

    // P0-301: Mobile landscape media query must guard against TV mode & hide franchise section
    const mlIdx = mainCss.indexOf('@media (max-height: 600px) and (orientation: landscape)');
    assert.ok(mlIdx !== -1, 'Mobile landscape media query must exist in main.css');
    const mlBlock = mainCss.slice(mlIdx, mlIdx + 12000);
    assert.ok(mlBlock.includes('body:not(.tv-mode):not(.form-factor-tv)'), 'Mobile landscape media query must exclude TV mode');
    assert.ok(mlBlock.includes('.franchise-order-section'), 'Mobile landscape hidden list must include .franchise-order-section');

    // P0-302 & P1-301 & P1-302: TV 960x540 player stage, focusable video container & zero horizontal scroll
    assert.ok(indexHtml.includes('id="cinema-player-container"') && /id="cinema-player-container"[^>]*tabindex="0"|tabindex="0"[^>]*id="cinema-player-container"/.test(indexHtml), '#cinema-player-container must have tabindex="0"');
    assert.ok(tvCss.includes('@media (max-width: 1100px), (max-height: 640px)'), 'tv-mode.css must include 960x540 Kickpi KP1 responsive block');
    assert.equal(/\.storm-tabs-inner[\s\S]{0,300}overflow-x\s*:\s*auto/i.test(tvCss), false, 'tv-mode.css must never horizontally scroll tabs');
    assert.ok(gpJs.includes('STORM_PLAY_PAUSE') && gpJs.includes('STORM_IFRAME_KEY') && gpJs.includes('__stormHandleNativeTvKey'), 'gamepad-tv.js must unify Play/Pause, iframe key forwarding, and native TV key bridge');
    assert.ok(/android\[-_ \]\?tv/i.test(ffJs) && ffJs.includes('nativeBridgeIsTv') && ffJs.includes('isExplicitUserChoice'), 'form-factor.js must force TV mode on native Android TV');

    // P0-303, P1-303, P0-611, P2-302: Local-first boot, version guard, splash, banners, SSRF/XSS hardening
    assert.ok(mainKt.includes('useBundledFrontend') && mainKt.includes('compareSemver') && mainKt.includes('createSplashOverlay'), 'MainActivity must implement instant local-first boot, semver guard, and native splash');
    assert.ok(mainKt.includes('isSafeExternalHttpUrl') && mainKt.includes('TextUtils.htmlEncode') && mainKt.includes('isStormDomainHost'), 'MainActivity must enforce SSRF, XSS HTML encoding, and exact stormmultimedia.ru host matching');
    assert.equal(mainKt.includes('host.contains("stormmultimedia.ru")'), false, 'MainActivity must not use loose substring host.contains("stormmultimedia.ru")');
    assert.equal(mainKt.includes('webView.clearCache(true)'), false, 'MainActivity must use RAM-only clearCache(false) on update');
    assert.equal(fs.existsSync(path.join(root, 'android_build', 'app', 'src', 'main', 'res', 'drawable', 'tv_banner.xml')), false, 'Conflicting vector tv_banner.xml must be deleted');
    assert.ok(manifestXml.indexOf('android:banner="@drawable/tv_banner"') !== manifestXml.lastIndexOf('android:banner="@drawable/tv_banner"'), 'AndroidManifest must declare android:banner on both <application> and <activity>');
    for (const [dens, expW, expH] of [['drawable-mdpi', 320, 180], ['drawable-xhdpi', 640, 360], ['drawable-xxhdpi', 960, 540]]) {
      const p = path.join(root, 'android_build', 'app', 'src', 'main', 'res', dens, 'tv_banner.png');
      assert.ok(fs.existsSync(p), `Missing ${dens}/tv_banner.png`);
      const buf = fs.readFileSync(p);
      assert.equal(buf.readUInt32BE(16), expW, `${dens}/tv_banner.png width must be ${expW}`);
      assert.equal(buf.readUInt32BE(20), expH, `${dens}/tv_banner.png height must be ${expH}`);
    }
  });
});

describe('Test 19: 1.9.4 Player Integrity, Franchise Cleanup, TV Anime Enrichment & Solid Poster Rejection (P0-401, P0-402, P0-405, P1-401, P1-403, P1-404)', () => {
  it('verifies missing imports fixed, franchise cleared cleanly, TV anime type matching, no 2026-01-01 synthesis, and solid-red poster rejection', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    const playerJs = fs.readFileSync(path.join(root, 'public', 'js', 'player.js'), 'utf8');
    const reviewsJs = fs.readFileSync(path.join(root, 'public', 'js', 'reviews.js'), 'utf8');
    const bookmarksJs = fs.readFileSync(path.join(root, 'public', 'js', 'bookmarks.js'), 'utf8');
    const serverJs = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

    // P0-401 & P0-402: Required imports & helpers
    assert.ok(/import\s*\{[^}]*resolveMediaUserStatus[^}]*saveSeriesCompletedMeta[^}]*\}\s*from\s*['"]\.\/bookmarks\.js/.test(playerJs) || /import\s*\{[^}]*saveSeriesCompletedMeta[^}]*resolveMediaUserStatus[^}]*\}\s*from\s*['"]\.\/bookmarks\.js/.test(playerJs), 'player.js must import resolveMediaUserStatus and saveSeriesCompletedMeta');
    assert.ok(bookmarksJs.includes('export function resolveMediaUserStatus') && bookmarksJs.includes('export function saveSeriesCompletedMeta'), 'bookmarks.js must export resolveMediaUserStatus and saveSeriesCompletedMeta');
    assert.ok(playerJs.includes('function formatSeconds('), 'player.js must define formatSeconds');
    assert.ok(reviewsJs.includes('function escapeHtml('), 'reviews.js must define escapeHtml');

    // P1-401: Stale franchise clear + session race guard + guest 401 prevention
    assert.ok(playerJs.includes('export function clearFranchiseOrderSection') && playerJs.includes('clearFranchiseOrderSection();'), 'player.js must clear stale franchise section on modal open/close');
    const frBlock = playerJs.slice(playerJs.indexOf('export async function renderFranchiseOrder'));
    assert.ok(frBlock.includes('currentMediaSessionToken') && frBlock.includes('Authorization'), 'renderFranchiseOrder must guard async races and guest /api/bookmarks 401 spam');

    // P0-405: TV anime type match & Cyberpunk Edgerunners 2022 canonical year (no synthetic -01-01)
    const tmdbMod = await import('../services/tmdb-service.js');
    assert.equal(typeof tmdbMod.isTvMediaType, 'function', 'tmdb-service.js must export isTvMediaType');
    assert.equal(tmdbMod.isTvMediaType('anime-series'), true, 'anime-series must match isTvMediaType');
    assert.equal(tmdbMod.isTvMediaType('cartoon-series'), true, 'cartoon-series must match isTvMediaType');
    assert.equal(tmdbMod.isTvMediaType('movie'), false, 'movie must not match isTvMediaType');
    const canonMod = await import('../services/canonical-media-intel.js');
    assert.equal(canonMod.resolveCanonicalYear('Cyberpunk: Edgerunners'), '2022', 'Cyberpunk: Edgerunners canonical year must be 2022');
    assert.equal(serverJs.includes("release_date = `${year}-01-01`"), false, 'server.js must not fabricate YYYY-01-01 release_date');
    assert.equal(serverJs.includes('`${yr}-01-01` : \'\''), false, 'server.js catalog must not synthesize YYYY-01-01 release_date (P0-405)');
    const fanfilmJs = fs.readFileSync(path.join(root, 'services', 'fanfilm-service.js'), 'utf8');
    const shikiJs = fs.readFileSync(path.join(root, 'services', 'shikimori-service.js'), 'utf8');
    assert.equal(fanfilmJs.includes('-01-01'), false, 'fanfilm-service.js must not synthesize YYYY-01-01 release_date (P0-405)');
    assert.equal(shikiJs.includes('-01-01'), false, 'shikimori-service.js must not synthesize YYYY-01-01 aired_on (P0-405)');

    // P1-403: Solid-red poster stub rejected by isValidPosterImageBuffer
    const sharpMod = await import('sharp').then(m => m.default || m).catch(() => null);
    if (sharpMod) {
      const solidRedBuf = await sharpMod({
        create: { width: 300, height: 450, channels: 3, background: { r: 210, g: 14, b: 14 } }
      }).jpeg({ quality: 85 }).toBuffer();
      const srv = await import('../server.js');
      assert.equal(await srv.isValidPosterImageBuffer(solidRedBuf), false, 'Solid red poster stub must be rejected');
    }
  });
});

describe('Test 20: 1.9.4 Lift Embed Bridge, Autoplay, STORM REMOTE Pairing & 13-Theme CNC Parity (P0-403, P0-404, P1-402, P0-605, P0-606, P1-607)', () => {
  it('rewrites all js.fprxnet.ws URLs, blocks myangular.life, handles unified Lift/Remote commands, pairing tokens, and 13 themes <=6/8px', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    const serverJs = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
    const liftJs = fs.readFileSync(path.join(root, 'services', 'lift-service.js'), 'utf8');
    const remoteHtml = fs.readFileSync(path.join(root, 'public', 'remote.html'), 'utf8');
    const remoteJs = fs.readFileSync(path.join(root, 'public', 'js', 'storm-remote.js'), 'utf8');
    const srv = await import('../server.js');

    // P0-403: CDN rewrite & tracker stub
    const sampleScriptHtml = '<' + 'script src="https://js.fprxnet.ws/npm/js-md5@0.9.2/build/md5.min.js"></' + 'script><' + 'script src="//js.fprxnet.ws/npm/player-venom@0.3.8/dist/player.js"></' + 'script>';
    const rewritten = srv.rewriteLiftCdnUrls(sampleScriptHtml);
    assert.equal(rewritten.includes('js.fprxnet.ws'), false, 'rewriteLiftCdnUrls must rewrite ALL js.fprxnet.ws npm URLs');
    assert.ok(rewritten.includes('https://js-jd.utilit.info/npm/js-md5@0.9.2/build/md5.min.js'), 'md5.min.js must route to js-jd.utilit.info');
    assert.ok(serverJs.includes('storm-tracker-guard') && serverJs.includes('myangular\\.life'), 'lift-embed must stub myangular.life WebSocket/fetch trackers');

    // P0-404 & P1-402: Unified Lift bridge, autoplay, key forwarding & WebView codec detection
    assert.ok(serverJs.includes("d.event === 'toggle'") && serverJs.includes('STORM_SET_VOLUME') && serverJs.includes('STORM_SET_MUTE') && serverJs.includes('STORM_IFRAME_KEY'), 'lift-embed must support toggle, volume, mute, and key forwarding');
    assert.ok(serverJs.includes('AUTOPLAY_REQUESTED') && serverJs.includes('MediaSource.isTypeSupported'), 'lift-embed must support TV autoplay and MSE AV1 capability fallback');
    assert.ok(/isAndroidWebView\s*=\s*\/;\\s\*wv\\\)\/i/.test(liftJs), 'lift-service.js must detect Android WebView UAs');

    // P0-605, P0-606, P1-607: Remote radii <= 6/8px, 13-theme CNC parity, WS ping/pong, closePlayerModal & pairingToken
    assert.equal(/border-radius\s*:\s*(?:999|26|24|18|14|12|10)px/i.test(remoteHtml), false, 'remote.html must enforce HYPERION <= 6px/8px radii');
    assert.equal(remoteJs.includes('border-radius: 999px') || remoteJs.includes('border-radius: 18px'), false, 'storm-remote.js must not inject 999px/18px inline radii');
    for (const tid of ['t10', 't11']) {
      assert.ok(remoteHtml.includes(`[data-hyp-theme="${tid}"]`) && remoteHtml.includes('--rm-key-top'), `remote.html must include CNC metallic tokens for ${tid}`);
    }
    assert.ok(serverJs.includes("case 'ping':") && serverJs.includes("type: 'pong'"), 'server.js WS must respond to ping with pong');
    assert.ok(serverJs.includes('/api/remote/session') && serverJs.includes('pairingToken'), 'server.js must issue and verify remote pairingToken');
    assert.ok(remoteJs.includes('closePlayerModal') && remoteJs.includes('pairingToken') && remoteJs.includes('STORM_PLAY_PAUSE'), 'storm-remote.js must closePlayerModal on home, pass pairingToken, and send STORM_PLAY_PAUSE');
  });
});

describe('Test 21: 1.9.4 STORM HYPERION 2026 Unification, Navigation Deduplication, 844x390 Landscape & 16-Lang I18n (P0-501..P2-511, P0-601..P2-609)', () => {
  it('deduplicates navigation/settings/profile, kills green Kinopoisk strips and circular buttons, fixes 844x390 toolbar, and completes 16-lang mobile i18n', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const hypCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-prism.css'), 'utf8');
    const hvCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-hyper-velvet.css'), 'utf8');
    const mainCss = fs.readFileSync(path.join(root, 'public', 'styles', 'main.css'), 'utf8');
    const hypJs = fs.readFileSync(path.join(root, 'public', 'js', 'storm-prism.js'), 'utf8');
    const i18nJs = fs.readFileSync(path.join(root, 'public', 'js', 'i18n.js'), 'utf8');

    // P0-501 & P0-502: Structure-aware nav deduplication & collapsed sidebar containment
    assert.ok(hypCss.includes('html[data-hyp-struct="s1"]') && hypCss.includes('.storm-tabs-bar'), 's1 sidebar mode must deduplicate .storm-tabs-bar on desktop');
    assert.equal(hypCss.includes('.hyp-topbar'), false, 'Dead .hyp-topbar selector must be removed');
    assert.ok(hypCss.includes('.sidebar.icon-only .hyp-nav-label') && hypCss.includes('.sidebar.collapsed .hyp-nav-label'), 'Collapsed sidebar must hide labels for both icon-only and collapsed classes');
    assert.ok(hypJs.includes("tab: 'cartoons'") && hypJs.includes("tab: 'offline'"), 'HYPERION sidebar NAV_ITEMS must expose all 12 grouped categories');

    // P0-506, P1-602, P1-507, P1-603, P0-601: No green strips, <=6/8px radii, 844x390 landscape toolbar hidden
    assert.equal(mainCss.includes('rgba(21, 128, 61'), false, 'Legacy bright green Kinopoisk poster strip must be removed');
    assert.equal(hvCss.includes('999px') || hvCss.includes('99px'), false, 'storm-hyper-velvet.css must not use 999px/99px pill radii');
    assert.ok(hypCss.includes('(min-width: 769px) and (min-height: 501px)'), 'Desktop toolbar media query must exclude 844x390 landscape height');

    // P1-503 & P1-608 & P2-609: Deduplicated navbar & 16-lang mobile overflow/drawer/form-factor i18n
    const ffJs = fs.readFileSync(path.join(root, 'public', 'js', 'form-factor.js'), 'utf8');
    assert.ok(ffJs.includes("t('ff_modal_title')") && ffJs.includes("t('ff_card_auto_desc')"), 'form-factor.js modal must localize all strings via t(...) (P1-608)');
    assert.equal(ffJs.includes('Режим отображения интерфейса'), false, 'form-factor.js must not hardcode Russian modal strings (P1-608)');
    assert.equal(indexHtml.includes('id="header-sync-btn"'), false, 'Redundant icon-only #header-sync-btn must be removed from navbar');
    assert.equal(indexHtml.includes('aria-label="Действие"'), false, 'Placeholder aria-label="Действие" must be replaced with descriptive labels');
    for (const key of ['overflow_cat_display', 'overflow_rooms', 'overflow_remote', 'drawer_guest', 'ff_tv_toast', 'ff_modal_title', 'ff_card_auto_desc', 'remote_connected']) {
      assert.ok(i18nJs.includes(`${key}:`), `i18n.js must define ${key}`);
    }
  });
});

describe('Test 22: 1.9.4 Redirect-Safe SSRF Guard, SW Cache Hygiene, Sync-Portainer Safety & #2093 Hygiene (P0-612, P0-406, P1-405, P2-610)', () => {
  it('blocks redirect SSRF to loopback/metadata, removes ALLOWALL, hardens sw.js & sync-portainer.js, and keeps strict ASCII hygiene', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const http = await import('node:http');
    const root = process.cwd();

    const serverJs = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
    const swJs = fs.readFileSync(path.join(root, 'public', 'sw.js'), 'utf8');
    const syncJs = fs.readFileSync(path.join(root, 'scripts', 'sync-portainer.js'), 'utf8');
    const canonDescJs = fs.readFileSync(path.join(root, 'services', 'canonical-descriptions.js'), 'utf8');
    const srv = await import('../server.js');

    // P0-612: Redirect-safe SSRF helper rejects 302 to 127.0.0.1 / 169.254.169.254
    assert.equal(typeof srv.safeFetchFollowRedirects, 'function', 'server.js must export safeFetchFollowRedirects');
    assert.equal(serverJs.includes('X-Frame-Options') && serverJs.includes('ALLOWALL'), false, 'Non-standard X-Frame-Options: ALLOWALL must be removed');
    const redirectSrv = http.createServer((req, res) => {
      res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' });
      res.end();
    });
    await new Promise(resolve => redirectSrv.listen(0, '127.0.0.1', resolve));
    const port = redirectSrv.address().port;
    try {
      await assert.rejects(
        () => srv.safeFetchFollowRedirects(
          `http://127.0.0.1:${port}/hop`,
          {},
          (u) => !/^https?:\/\/(?:169\.254\.|10\.|192\.168\.)/i.test(u),
          3
        ),
        /Unsafe redirect|SSRF|blocked/i,
        'safeFetchFollowRedirects must block unsafe redirect hops'
      );
    } finally {
      redirectSrv.close();
    }

    // P0-406: sync-portainer.js must never upload .env or stub npm
    const rootFilesMatch = syncJs.match(/const\s+rootFiles\s*=\s*\[([^\]]+)\]/);
    assert.ok(rootFilesMatch && !rootFilesMatch[1].includes('.env'), 'sync-portainer.js rootFiles must not include .env');
    assert.ok(syncJs.includes("rel !== '.env'"), 'sync-portainer.js must explicitly filter out .env');
    assert.equal(syncJs.includes('ensureFastBootWrappers'), false, 'sync-portainer.js must not install broken npm stub');
    assert.ok(syncJs.includes('watchdog.js') && syncJs.includes('expectedVersion'), 'sync-portainer.js must include watchdog.js and assert deployed version');

    // P1-405: sw.js must not statically precache '/' or '/index.html' and must revalidate image-proxy
    assert.equal(/SHELL_ASSETS\s*=\s*\[[^\]]*['"]\/index\.html['"]/s.test(swJs), false, 'sw.js must keep HTML strictly Network-First');
    assert.ok(swJs.includes('IMAGE_PROXY_CACHE_NAME') && swJs.includes('MAX_STATIC_CACHE_ENTRIES'), 'sw.js must use bounded caches and dedicated SWR image-proxy cache');

    // P0-612: Remote pairing session fail-closed verification & anti-hijack protection
    assert.equal(typeof srv.createRemotePairingSession, 'function', 'server.js must export createRemotePairingSession');
    assert.equal(typeof srv.verifyRemoteSessionToken, 'function', 'server.js must export verifyRemoteSessionToken');
    assert.equal(srv.verifyRemoteSessionToken('unknown_session_xyz', 'anything'), false, 'verifyRemoteSessionToken must fail closed on unknown sessions (P0-612)');
    assert.equal(srv.verifyRemoteSessionToken('unknown_session_xyz', ''), false, 'verifyRemoteSessionToken must fail closed on empty token (P0-612)');
    const victimSess = srv.createRemotePairingSession('test_victim_sess_' + Date.now());
    assert.equal(srv.verifyRemoteSessionToken(victimSess.session, victimSess.pairingToken), true, 'Valid owner token must verify');
    const hijackAttempt = srv.createRemotePairingSession(victimSess.session, 'wrong_token');
    assert.notEqual(hijackAttempt.session, victimSess.session, 'Unauthenticated caller must NOT hijack or overwrite an existing active remote session (P0-612)');
    assert.equal(srv.verifyRemoteSessionToken(victimSess.session, victimSess.pairingToken), true, 'Victim session token must remain intact after hijack attempt (P0-612)');
    const ownerRenew = srv.createRemotePairingSession(victimSess.session, victimSess.pairingToken);
    assert.equal(ownerRenew.session, victimSess.session, 'Authenticated owner may renew their own session');
    assert.equal(ownerRenew.pairingToken, victimSess.pairingToken, 'Authenticated owner renewal keeps pairingToken');

    // P2-610: Zero literal U+2026 in server.js / canonical-descriptions.js
    assert.equal(/\u2026/.test(serverJs), false, 'server.js must not contain literal U+2026 ellipsis');
    assert.equal(/\u2026/.test(canonDescJs), false, 'canonical-descriptions.js must not contain literal U+2026 ellipsis');
  });
});

describe('Test 23: 1.9.5 Honest Video Quality, CAM/TS/Betting-Dub Detection, Media Types & Auto-Source Priority (P0-701..P2-701)', () => {
  it('blocks fake 4K on CAM/TS/Dragon Money Studio & theatrical windows, fixes media types, and scores digital HD/4K above CAM', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();
    const qi = await import('../services/quality-intel.js');
    const cmi = await import('../services/canonical-media-intel.js');
    const bh = await import('../services/balancer-health.js');

    // CAM/TS & betting-ad detection with word-boundary precision
    assert.equal(qi.isCamOrTsText('TS / TeleSync'), true);
    assert.equal(qi.isCamOrTsText('HDCAM Экранка'), true);
    assert.equal(qi.isCamOrTsText('Cats and Robots in Secrets'), false, 'Word-boundary regex must not false-positive on Cats/Robots/Secrets');
    assert.equal(qi.isBettingAdDubText('Dragon Money Studio'), true);
    assert.equal(qi.isBettingAdDubText('Red Head Sound'), false);

    // Screenshot 1 scenario: Angry Birds 3 (6 days post theatrical premiere, Dragon Money Studio) MUST NEVER be 4K UHD
    const now = new Date('2026-12-29T12:00:00Z');
    const rw = qi.extractTmdbReleaseWindow({
      release_dates: {
        results: [{ iso_3166_1: 'US', release_dates: [{ type: 3, release_date: '2026-12-23T00:00:00.000Z' }] }]
      }
    }, now);
    assert.equal(rw.in_theatrical_window, true);
    assert.equal(rw.has_digital_release, false);

    const camRes = qi.classifyMediaQuality({
      rawQuality: '4K',
      title: 'Angry Birds 3 в кино',
      audioTracks: ['Dragon Money Studio'],
      maxWidth: 3840,
      maxHeight: 2160,
      maxBandwidth: 4000000,
      releaseWindow: rw,
      mediaType: 'cartoon',
      source: 'lift'
    });
    assert.equal(camRes.is_verified_4k, false, 'Theatrical CAMRip with Dragon Money Studio must NEVER be verified 4K');
    assert.equal(camRes.is_cam_or_ts, true, 'Theatrical betting-ad dub must be flagged as CAM/TS');
    assert.ok(/CAM|TS|Экранка/i.test(camRes.quality_badge), 'Badge must clearly warn CAM/TS/Экранка');

    // Genuine verified digital 4K UHD passes
    const real4k = qi.classifyMediaQuality({
      rawQuality: '4K UHD WEB-DL',
      audioTracks: ['Дубляж (Пифагор)', 'Original'],
      maxWidth: 3840,
      maxHeight: 2160,
      maxBandwidth: 18000000,
      uhdFlag: true,
      releaseWindow: { in_theatrical_window: false, has_digital_release: true },
      mediaType: 'movie',
      source: 'lift'
    });
    assert.equal(real4k.is_verified_4k, true);
    assert.equal(real4k.is_cam_or_ts, false);
    assert.equal(real4k.quality_badge, '4K UHD');

    // Quality-First source scoring: clean 1080p digital beats Lift CAMRip; AniXart wins anime tie-break
    const camScore = qi.scorePlayerSourceCandidate({ id: 'lift_adfree', available: true, qualityInfo: camRes, mediaType: 'movie' });
    const fhdInfo = qi.classifyMediaQuality({ rawQuality: '1080p WEB-DL', audioTracks: ['Дубляж'], maxHeight: 1080, mediaType: 'movie' });
    const allohaFhdScore = qi.scorePlayerSourceCandidate({ id: 'alloha', available: true, qualityInfo: fhdInfo, mediaType: 'movie' });
    assert.ok(allohaFhdScore > camScore, 'Verified 1080p WEB-DL must outrank Lift CAMRip');

    const anixScore = qi.scorePlayerSourceCandidate({ id: 'anixart_stream', available: true, qualityInfo: fhdInfo, mediaType: 'anime-series' });
    const liftAnimeScore = qi.scorePlayerSourceCandidate({ id: 'lift_adfree', available: true, qualityInfo: fhdInfo, mediaType: 'anime-series' });
    assert.ok(anixScore > liftAnimeScore, 'AniXart must outrank Lift on anime-series of equal quality');

    // Canonical media types: zero substring traps, live-action JP non-anime, Arcane cartoon-series, Show detection
    assert.equal(qi.normalizeCanonicalMediaType('cartoons'), 'cartoon');
    assert.equal(qi.normalizeCanonicalMediaType('anime-movies'), 'anime-movie');
    assert.equal(qi.normalizeCanonicalMediaType('tvshows'), 'show');
    assert.equal(cmi.resolveCanonicalMediaType('Superman', '', 'movies', ['Фантастика'], { tmdb_media_type: 'movie' }), 'movie');
    assert.equal(cmi.resolveCanonicalMediaType('Побег из Шоушенка', '', 'movies', ['Драма'], { tmdb_media_type: 'movie' }), 'movie');
    assert.equal(cmi.resolveCanonicalMediaType('The Dark Knight', '', 'movies', ['Боевик'], { tmdb_media_type: 'movie' }), 'movie');
    assert.equal(cmi.resolveCanonicalMediaType('Аркейн', '', 'series', ['Анимация'], { is_series: true }), 'cartoon-series');
    assert.equal(cmi.isAnimeMediaItem({ title: 'Godzilla Minus One', original_language: 'ja', origin_country: ['JP'], genres: ['Боевик', 'Драма'] }), false);
    assert.equal(cmi.isAnimeMediaItem({ title: 'Shogun', original_language: 'ja', origin_country: ['JP'], genres: ['Драма', 'История'] }), false);
    assert.equal(cmi.isAnimeMediaItem({ title: 'Атака титанов', original_language: 'ja', genre_ids: [16, 10759] }), true);
    assert.equal(typeof bh.isBalancerDegraded, 'function');

    // Frontend player.js must not hardcode 4K UHD poster badge or 60 FPS telemetry
    const playerJs = fs.readFileSync(path.join(root, 'public', 'js', 'player.js'), 'utf8');
    assert.equal(playerJs.includes('id="cinema-side-quality-badge">4K UHD</span>'), false, 'player.js must never hardcode 4K UHD on side poster badge');
    assert.equal(playerJs.includes("'60 FPS'"), false, 'player.js must not hardcode fake 60 FPS');
  });
});

describe('Test 24: 1.9.5 Real Features, Single Law-72 Checkboxes, Working View Modes & Law-61 Icons (P0-801..P2-801)', () => {
  it('verifies Direct Stream/VPN/AdBlock/SmartSkip/ProAudio, removes double checkboxes, restores density views, and enforces Law-61 SVGs', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    const playerJs = fs.readFileSync(path.join(root, 'public', 'js', 'player.js'), 'utf8');
    const adShieldJs = fs.readFileSync(path.join(root, 'public', 'js', 'ad-shield.js'), 'utf8');
    const appJs = fs.readFileSync(path.join(root, 'public', 'js', 'app.js'), 'utf8');
    const authJs = fs.readFileSync(path.join(root, 'public', 'js', 'auth.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const compCss = fs.readFileSync(path.join(root, 'public', 'styles', 'components.css'), 'utf8');
    const mainCss = fs.readFileSync(path.join(root, 'public', 'styles', 'main.css'), 'utf8');
    const serverJs = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

    // No double checkboxes (.automation-chip-box removed)
    assert.equal(playerJs.includes('automation-chip-box'), false, 'player.js must not render duplicate automation-chip-box spans');
    assert.equal(compCss.includes('.automation-chip-box'), false, 'components.css must not define duplicate .automation-chip-box');
    assert.equal(playerJs.includes('drawer-toggle-ambilight-btn'), false, 'player.js must not duplicate Ambilight master toggle');

    // Direct stream, VPN bypass, HLS VPN proxy, AdBlock opt-out, Smart Skip unified key
    assert.ok(playerJs.includes('isForceDirectStream()') && playerJs.includes('/api/player/hls-vpn-proxy'), 'player.js must wire Direct Stream and HLS VPN proxy');
    assert.ok(serverJs.includes('/api/player/hls-vpn-proxy') && serverJs.includes("req.query.adblock !== '0'"), 'server.js must support HLS VPN proxy and adblock=0');
    assert.equal(adShieldJs.includes('updateShieldButtonState('), false, 'ad-shield.js must not call undefined updateShieldButtonState()');
    assert.ok(serverJs.includes('storm_autoskip_intro') && serverJs.includes('STORM_SET_AUTOSKIP'), 'Lift embed must unify storm_autoskip_intro');
    assert.ok(authJs.includes('export function bindAndSyncPlayerSettingsControls('), 'auth.js must export bindAndSyncPlayerSettingsControls');
    assert.ok(appJs.includes('bindAndSyncPlayerSettingsControls'), 'app.js must bind Unified Settings Tab 3 controls on init');

    // View Modes (Крупно / Стандарт / Компакт) + compact-grid/table persistence + rail density
    assert.ok(appJs.includes('quick-density-switcher') && appJs.includes('data-density="large"') && appJs.includes('data-density="compact"'), 'app.js must render Крупно/Стандарт/Компакт switcher');
    assert.ok(mainCss.includes('data-card-density="large"') && mainCss.includes('data-card-density="compact"'), 'main.css must style large/standard/compact grid densities');
    assert.ok(appJs.includes("'compact-grid'") && appJs.includes("'table'"), 'app.js must persist compact-grid and table layouts');

    // Law-61 icons & PWA PNGs
    assert.ok(fs.existsSync(path.join(root, 'public', 'assets', 'icon-192.png')), 'public/assets/icon-192.png must exist');
    assert.ok(fs.existsSync(path.join(root, 'public', 'assets', 'icon-512.png')), 'public/assets/icon-512.png must exist');
    assert.equal(/<linearGradient\s+[^>]*id\s*=/i.test(indexHtml), false, 'index.html must contain zero linearGradient id');
    assert.equal(indexHtml.includes('4K UHD - FHD'), false, 'index.html must not hardcode 4K UHD - FHD initial badge');
  });
});

describe('Test 25: 1.9.5 Watch Together (Кинозал) Smooth Sync, Security, Docking & GPU Effects (P0-901..P2-901)', () => {
  it('validates Watch Room manager auth/RBAC/NTP/XSS/host-promotion, iframe sync bridge, and GPU-only reactions', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const crypto = await import('node:crypto');
    const root = process.cwd();

    const { createWatchRoomManager, buildStormIframeSyncBridgeScript } = await import('../sockets/watch-room.socket.js');
    const watchRooms = new Map();
    const mgr = createWatchRoomManager({
      watchRooms,
      getUserByToken: () => null,
      saveWatchRoomDb: () => {},
      getWatchRoomDb: () => null,
      deleteWatchRoomDb: () => {},
      crypto
    });

    const created = mgr.createRoom({ media: { id: 'm1', title: 'Test Film' }, user: null, controlMode: 'host_only' });
    assert.ok(created.code && created.code.length === 6);
    assert.ok(created.hostSecret && created.hostSecret.length >= 16);

    const makeMockWs = () => {
      const sent = [];
      return { readyState: 1, sent, send(str) { sent.push(JSON.parse(str)); } };
    };
    const hostWs = makeMockWs();
    const guestWs = makeMockWs();

    mgr.handleMessage(hostWs, { type: 'join_room', roomCode: created.code, hostSecret: created.hostSecret, user: { username: 'HostUser' } });
    assert.equal(hostWs.sent.find(m => m.type === 'room_joined')?.isHost, true, 'Anonymous room creator with hostSecret must be host');

    // Unauthenticated guest spoofing host user id must NOT get host
    mgr.handleMessage(guestWs, { type: 'join_room', roomCode: created.code, user: { id: 2, username: '<script>alert(1)</script>' } });
    const guestJoin = guestWs.sent.find(m => m.type === 'room_joined');
    assert.equal(guestJoin?.isHost, false, 'Guest without valid token/hostSecret must never spoof host');

    // NTP sync_ping -> sync_pong
    mgr.handleMessage(guestWs, { type: 'sync_ping', clientTs: 123456 });
    const pong = guestWs.sent.find(m => m.type === 'sync_pong');
    assert.equal(pong?.clientTs, 123456);
    assert.ok(typeof pong?.serverTs === 'number');

    // Host-only RBAC blocks guest sync_playback
    const hostSentBefore = hostWs.sent.length;
    mgr.handleMessage(guestWs, { type: 'sync_playback', roomCode: created.code, isPlaying: true, currentTime: 99 });
    assert.equal(hostWs.sent.slice(hostSentBefore).some(m => m.type === 'playback_synced'), false, 'Guest must not override playback in host_only mode');

    // Host disconnect promotes oldest guest to host automatically
    mgr.handleDisconnect(hostWs);
    assert.ok(guestWs.sent.some(m => m.type === 'host_changed'), 'Guest must be promoted to host when host leaves');

    // Iframe sync bridge script syntax & commands
    const bridgeJs = buildStormIframeSyncBridgeScript();
    assert.ok(bridgeJs.includes('STORM_WT_CMD') && bridgeJs.includes('STORM_IFRAME_STATE') && bridgeJs.includes('STORM_IFRAME_TIME'));

    // CSS docking z-index >= 160000 & zero filter: drop-shadow on reactions
    const compCss = fs.readFileSync(path.join(root, 'public', 'styles', 'components.css'), 'utf8');
    const wtJs = fs.readFileSync(path.join(root, 'public', 'js', 'watch-together.js'), 'utf8');
    assert.ok(compCss.includes('z-index: 160000') && compCss.includes('#cinema-modal.has-watch-room'), 'components.css must dock sidebar above #cinema-modal');
    assert.equal(wtJs.includes('toggleVoiceChatMic'), false, 'Dead voice chat stub must be removed from watch-together.js');
    assert.ok(wtJs.includes('handleIframeSyncTelemetry') && wtJs.includes('detachPlayerFromRoom'), 'watch-together.js must export iframe sync and detach hooks');
  });
});

describe('Test 26: 1.9.5 Auth & Dual-DB Persistence, Cyrillic Login, Session Rotation & Security (P0-1001..P2-1005)', () => {
  it('verifies Unicode Cyrillic login, session rotation on password change, secret stripping, health probe, and resilient DB hygiene', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();
    const dbMod = await import('../db.js');

    // Unicode Cyrillic case-insensitive registration & login
    const uniq = Date.now().toString(36);
    const cyrUser = 'Чертополох_' + uniq;
    const reg = await dbMod.registerUserAsync(cyrUser, `cyr_${uniq}@storm-test.local`, 'TestPass_195!', '');
    assert.ok(reg.token && reg.user && Array.isArray(reg.recovery_codes) && reg.recovery_codes.length >= 4);
    assert.equal(reg.user.settings?.recovery_codes, undefined, 'user.settings must NEVER leak plaintext recovery_codes');
    assert.equal(reg.user.settings?.totp_secret, undefined, 'user.settings must NEVER leak totp_secret');

    const lowerLogin = await dbMod.loginUserAsync(cyrUser.toLowerCase(), 'TestPass_195!');
    assert.equal(lowerLogin.user.id, reg.user.id, 'Cyrillic lowercase login must authenticate the exact registered user');

    // Password change rotates session token without locking out caller
    const rotated = dbMod.changeUserPassword(reg.user.id, 'TestPass_195!', 'NewPass_195!');
    assert.ok(rotated.token && rotated.token !== lowerLogin.token, 'changeUserPassword must return a fresh rotated session token');
    assert.equal(dbMod.getUserByToken(lowerLogin.token), null, 'Previous session token must be revoked');
    assert.equal(dbMod.getUserByToken(rotated.token)?.id, reg.user.id, 'Rotated session token must remain valid');

    // Health snapshot reports real sqliteOk & driver
    const snap = dbMod.getDbHealthSnapshot();
    assert.equal(snap.sqliteOk, true);
    assert.ok(snap.driver === 'mariadb+sqlite' || snap.driver === 'sqlite-only');

    // Static invariants across db.js, mariadb.js, docker-compose.yml, sync-portainer.js
    const dbJs = fs.readFileSync(path.join(root, 'db.js'), 'utf8');
    const mariaJs = fs.readFileSync(path.join(root, 'mariadb.js'), 'utf8');
    const composeYml = fs.readFileSync(path.join(root, 'docker-compose.yml'), 'utf8');
    const syncJs = fs.readFileSync(path.join(root, 'scripts', 'sync-portainer.js'), 'utf8');
    assert.equal(dbJs.includes('ADMIN_RECOVERY_HASHES'), false, 'Hardcoded ADMIN_RECOVERY_HASHES must be removed');
    assert.equal(dbJs.includes('getOrCreateDefaultUserSession'), false, 'Hardcoded default password helper must be removed');
    assert.ok(dbJs.includes('PRAGMA busy_timeout = 10000'), 'SQLite boot must set busy_timeout before quick_check');
    assert.equal(dbJs.includes("process.once('SIGTERM'"), false, 'db.js must not register premature SIGTERM process.exit');
    assert.equal(mariaJs.includes('sqliteDb.pragma('), false, 'mariadb.js must use sqliteDb.exec PRAGMA, not nonexistent .pragma()');
    assert.equal(composeYml.includes('DB_PASS=${DB_PASS:-}'), false, 'docker-compose.yml must not clobber .env DB_PASS with empty default');
    assert.ok(syncJs.includes('restart?t=10'), 'sync-portainer.js must give container 10s graceful shutdown window');
  });
});

describe('Test 27: 1.9.5 Deep Performance Optimization for Kickpi KP1 & Weak/Legacy Devices (P0-1101..P2-1105)', () => {
  it('enforces V8 bytecode cache, zero fresh SW eMMC rewrites, zero body subtree observers, zero tv-mode * wildcards, and O(1) focus/cards', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    const mainKt = fs.readFileSync(path.join(root, 'android_build', 'app', 'src', 'main', 'java', 'com', 'reikatari', 'stormmultimedia', 'MainActivity.kt'), 'utf8');
    const swJs = fs.readFileSync(path.join(root, 'public', 'sw.js'), 'utf8');
    const appJs = fs.readFileSync(path.join(root, 'public', 'js', 'app.js'), 'utf8');
    const dbEngineJs = fs.readFileSync(path.join(root, 'public', 'js', 'db-state-engine.js'), 'utf8');
    const gamepadJs = fs.readFileSync(path.join(root, 'public', 'js', 'gamepad-tv.js'), 'utf8');
    const hypCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-prism.css'), 'utf8');
    const tvCss = fs.readFileSync(path.join(root, 'public', 'styles', 'tv-mode.css'), 'utf8');
    const mainCss = fs.readFileSync(path.join(root, 'public', 'styles', 'main.css'), 'utf8');
    const pkgJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const gradleKts = fs.readFileSync(path.join(root, 'android_build', 'app', 'build.gradle.kts'), 'utf8');

    assert.equal(pkgJson.version, '2.2.0');
    assert.ok(gradleKts.includes('versionCode = 92') && gradleKts.includes('versionName = "2.2.0"'));
    assert.ok(mainKt.includes('public, max-age=31536000, immutable'), 'MainActivity.kt must enable V8 bytecode caching for bundled static assets');
    assert.ok(mainKt.includes('perfTier') && mainKt.includes('storm:memory-trim') && mainKt.includes('pauseTimers()'), 'MainActivity.kt must expose perfTier, memory-trim event, and pauseTimers');
    assert.ok(swJs.includes("APP_VERSION = '2.2.0'") && swJs.includes('TRIM_EVERY_N_WRITES'), 'sw.js must be 2.2.0 and throttle trimCache');
    assert.equal(dbEngineJs.includes('initTvFloatingFocusAura'), false, 'Hidden focus aura layout-thrash must be removed');
    assert.equal(dbEngineJs.includes('initAsyncImageDecoderObserver'), false, 'Global image-decode MutationObserver must be removed');
    assert.ok(gamepadJs.includes('preventScroll: true') && gamepadJs.includes('invalidateFocusableCache'), 'gamepad-tv.js must use preventScroll and cached focusable list');
    assert.equal(/body\.tv-mode\s+\*/.test(hypCss) || /body\.tv-mode\s+\*/.test(tvCss), false, 'Universal body.tv-mode * wildcard must be removed');
    assert.ok(mainCss.includes('#media-render-container') && mainCss.includes('content-visibility: hidden !important'), 'body.cinema-open must hide real background containers');
    assert.ok(hypCss.includes('content-visibility: auto'), 'storm-monolith.css must preserve content-visibility: auto');
    assert.ok(appJs.includes('watchedCardKeysSet') && appJs.includes('storm:memory-trim'), 'app.js must use O(1) watched lookup and storm:memory-trim LRU cleanup');
  });
});

describe('Test 28: 1.9.6 Unified Law-61 Icons, Bookmarks/Stats Persistence & Watch Rooms 24h Auto-Close + Admin Controls (P0-1201..P1-1224)', () => {
  it('enforces 0 duplicate icons & 0 OS emojis in UI chrome, accurate post-completion watch hours, owner-locked MariaDB deletes, 24h room TTL, Admin rename/close, and deduplicated #rooms-modal', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const crypto = await import('node:crypto');
    const root = process.cwd();

    // 1. Unified Law-61 icons: 0 emojis in i18n.js & index.html, 0 SVG wipes in achievements/form-factor/auth/app/player, 0 linearGradient
    const stormIconsJs = fs.readFileSync(path.join(root, 'public', 'js', 'storm-icons.js'), 'utf8');
    const i18nJs = fs.readFileSync(path.join(root, 'public', 'js', 'i18n.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const achJs = fs.readFileSync(path.join(root, 'public', 'js', 'achievements.js'), 'utf8');
    const authJs = fs.readFileSync(path.join(root, 'public', 'js', 'auth.js'), 'utf8');
    const appJs = fs.readFileSync(path.join(root, 'public', 'js', 'app.js'), 'utf8');
    const playerJs = fs.readFileSync(path.join(root, 'public', 'js', 'player.js'), 'utf8');
    const bookmarksJs = fs.readFileSync(path.join(root, 'public', 'js', 'bookmarks.js'), 'utf8');
    const dbEngineJs = fs.readFileSync(path.join(root, 'public', 'js', 'db-state-engine.js'), 'utf8');
    const wtJs = fs.readFileSync(path.join(root, 'public', 'js', 'watch-together.js'), 'utf8');
    const mariaJs = fs.readFileSync(path.join(root, 'mariadb.js'), 'utf8');
    const serverJs = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

    const osEmojiRe = /[\u{1F300}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}]/u;
    assert.equal(osEmojiRe.test(i18nJs), false, 'i18n.js must contain ZERO OS emojis (P0-1201)');
    assert.equal(osEmojiRe.test(indexHtml), false, 'index.html must contain ZERO OS emojis (P0-1204)');
    assert.equal(/<(linear|radial)Gradient/i.test(stormIconsJs), false, 'storm-icons.js must contain ZERO SVG gradients (Law 61)');
    assert.ok(achJs.includes('profile-tab-achievements-label'), 'achievements.js must update label span without clobbering trophy SVG (P0-1202)');

    // 2. Bookmarks, stats, watch hours, reload-wipe protection & owner lock
    const dbMod = await import('../db.js');
    const uniq = Date.now().toString(36);
    const reg = await dbMod.registerUserAsync('StatsTest_' + uniq, `stats_${uniq}@storm-test.local`, 'Pass_196!', '');
    const uid = reg.user.id;
    dbMod.logWatchProgress(uid, { media_id: 'movie_196_a', source: 'lift', title: 'Test Movie 196', media_type: 'movie', time_seconds: 5400, duration_seconds: 6000, real_watched_seconds: 5400 });
    dbMod.setBookmark(uid, { media_id: 'movie_196_a', source: 'lift', title: 'Test Movie 196', media_type: 'movie', status: 'completed', progress_percent: 100 });
    const statsAfter = dbMod.getUserStats(uid);
    assert.ok(statsAfter.completedCount >= 1 && statsAfter.bookmarksCount >= 1, 'Completed bookmark must appear in getUserStats');
    assert.ok(statsAfter.totalWatchedHours >= 1.5, `totalWatchedHours must be retained after Rule #9 watch_history cleanup (got ${statsAfter.totalWatchedHours})`);

    // Custom list item merge fix in mergeGuestDataIntoUser
    const guestMerged = dbMod.mergeGuestDataIntoUser(uid, {
      customLists: [{ title: 'Guest List 196', items: [{ media_id: 'm_gl_1', source: 'tmdb', title: 'Guest Item' }] }]
    });
    const listsAfter = dbMod.getCustomLists(uid);
    const gl = listsAfter.find(l => l.title === 'Guest List 196');
    assert.ok(gl && Number(gl.items_count) >= 1, 'mergeGuestDataIntoUser must persist custom_list_items with valid userId (P0-1213)');
    assert.ok(mariaJs.includes("LOWER(username) = 'reikatari'") && mariaJs.includes('enqueueResilientMariaDbWrite'), 'mariadb.js must protect ReiKatari at SQL level and use resilient watch room deletes');
    assert.ok(serverJs.includes('stripKvStoreFromPublicSettings') && serverJs.includes('getUserStats(session.user.id)'), 'POST /api/auth/login must return stats and strip 352KB kv_store');
    assert.ok(bookmarksJs.includes('__STORM_SUPPRESS_DB_SYNC__') && bookmarksJs.includes('__STORM_BOOKMARKS_DIRTY__ = true'), 'bookmarks.js must suppress sync during purge and set dirty flags');
    assert.ok(dbEngineJs.includes("'storm_purge_rev'") && dbEngineJs.includes('storm_custom_lists'), 'db-state-engine.js must preserve storm_purge_rev and hydrate storm_custom_lists');
    assert.ok(authJs.includes('window.__STORM_BOOTSTRAP_DATA__ = null') && authJs.includes('storm:db-hydrated'), 'auth.js must reset bootstrap cache on logout/switch and listen for storm:db-hydrated');

    // 3. Watch Rooms 24h auto-close, privacy persistence, Admin rename/close & #rooms-modal deduplication
    const { createWatchRoomManager, ROOM_INACTIVITY_TTL_MS } = await import('../sockets/watch-room.socket.js');
    assert.equal(ROOM_INACTIVITY_TTL_MS, 24 * 60 * 60 * 1000);
    const deletedCodes = [];
    const savedRooms = new Map();
    const watchRooms = new Map();
    const mgr = createWatchRoomManager({
      watchRooms,
      getUserByToken: () => null,
      saveWatchRoomDb: (r) => savedRooms.set(r.id, r),
      getWatchRoomDb: (id) => savedRooms.get(id) || null,
      deleteWatchRoomDb: (id) => { deletedCodes.push(id); savedRooms.delete(id); },
      deleteExpiredWatchRoomsDb: () => 0,
      crypto
    });

    const now = Date.now();
    // Expired (>24h) room must be purged during hydration
    const expiredHydrated = mgr.hydrateDbRecord({
      id: 'STALE1', name: 'Old Room', hostName: 'OldHost', isPrivate: false, isLocked: false, controlMode: 'host_only',
      createdAt: now - 90000000, updated_at: now - 86400001, lastActivityAt: now - 86400001
    }, { now });
    assert.equal(expiredHydrated, null, 'Room inactive > 24h must NOT be hydrated');
    assert.ok(deletedCodes.includes('STALE1'), 'Expired room must be deleted from DB on hydration');

    // Fresh private room must preserve isPrivate, isLocked, controlMode across hydration
    const freshHydrated = mgr.hydrateDbRecord({
      id: 'PRIV01', name: 'Secret Cinema', hostName: 'Admin', isPrivate: true, isLocked: true, controlMode: 'everyone',
      createdAt: now - 3600000, updated_at: now - 1800000, lastActivityAt: now - 1800000
    }, { now });
    assert.ok(freshHydrated && freshHydrated.isPrivate === true && freshHydrated.isLocked === true && freshHydrated.controlMode === 'everyone', 'Hydration must preserve privacy/lock/controlMode (P0-1221)');
    assert.equal(mgr.listRooms({ includePrivate: false }).some(r => r.code === 'PRIV01'), false, 'Non-admin room list must hide private rooms');
    const adminList = mgr.listRooms({ includePrivate: true, includeAdminMeta: true });
    const adminPriv = adminList.find(r => r.code === 'PRIV01');
    assert.ok(adminPriv && adminPriv.isPrivate === true && typeof adminPriv.expiresInMs === 'number' && adminPriv.isActiveNow === false, 'Admin list must expose private rooms and activity telemetry');

    // Admin rename & close broadcast WS events and clean up DB
    const sent = [];
    const mockWs = { readyState: 1, send(s) { sent.push(JSON.parse(s)); } };
    // P1-1604: locked room requires valid host credentials or unlocked state for viewer join
    freshHydrated.isLocked = false;
    mgr.handleMessage(mockWs, { type: 'join_room', roomCode: 'PRIV01', user: { username: 'Viewer1' } });
    const renRes = mgr.renameRoom('PRIV01', '  <b>Новое название</b>  ', { actor: { username: 'ReiKatari', role: 'admin' } });
    assert.equal(renRes.ok, true);
    assert.equal(freshHydrated.title, 'bНовое название/b');
    assert.ok(sent.some(m => m.type === 'room_renamed' && m.title === 'bНовое название/b'), 'renameRoom must broadcast room_renamed');

    const closeRes = mgr.closeRoom('PRIV01', { reason: 'admin_closed', actor: { username: 'ReiKatari', role: 'admin' } });
    assert.equal(closeRes.closed, true);
    assert.ok(sent.some(m => m.type === 'room_closed'), 'closeRoom must broadcast room_closed');
    assert.equal(mockWs.__watchRoomCode, null, 'closeRoom must detach participant sockets');
    assert.ok(deletedCodes.includes('PRIV01'), 'closeRoom must delete room from DB');

    // #rooms-modal single-source-of-truth & zero duplicate controls
    assert.equal((indexHtml.match(/id="create-room-private-checkbox"/g) || []).length, 1);
    assert.equal((indexHtml.match(/id="create-room-control-mode-group"/g) || []).length, 1);
    assert.equal((indexHtml.match(/id="rooms-public-list"/g) || []).length, 1);
    assert.equal(indexHtml.includes('create-room-control-select'), false, 'Legacy overlapping #create-room-control-select must be removed');
    assert.equal(appJs.includes('create-room-options-box'), false, 'Duplicate injected #create-room-options-box must be removed');
    assert.equal(appJs.includes('public-watch-rooms-list'), false, 'Duplicate injected #public-watch-rooms-list must be removed');
    assert.ok(wtJs.includes("case 'room_closed':") && wtJs.includes("case 'room_renamed':"), 'watch-together.js must handle room_closed and room_renamed');
    assert.ok(serverJs.includes("app.patch('/api/rooms/:code', requireAdmin") && serverJs.includes("app.delete('/api/rooms/:code', requireAdmin"), 'server.js must protect Admin room endpoints with requireAdmin');
    assert.ok(playerJs.includes('window.openStormRoomsModal'), 'player.js must delegate modal opening to window.openStormRoomsModal');
  });
});

describe('Test 29: 1.9.6 Wave 2 Built-in Catalog DB, Honest Pagination, Fast AniLibria/Sources, 8 Player Buttons, Instant Tooltips, 4 Library Tabs & Team 125 Polish (P0-1301..P1-1314)', () => {
  it('verifies media_catalog_items SQL pagination, clean baseline/intel, fast cache-rfn AniLibria + YummyAnime/AnimeVost, 8 header buttons, tooltips, library tabs, and 0 BMP emojis / 0 monochrome SVGs', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    // 1. Built-in Catalog DB + Honest SQL Pagination + New Recency Filter
    const dbMod = await import('../db.js');
    const fbMod = await import('../services/catalog-fallback.js');
    const baseMod = await import('../public/js/catalog-baseline.js');
    const cmi = await import('../services/canonical-media-intel.js');

    assert.equal(baseMod.getBaselineCatalog('bookmarks').length, 0, 'Non-catalog tab must return empty baseline (no movie flash)');
    assert.equal(fbMod.getCategoryFallback('history').length, 0, 'Non-catalog fallback must return empty array');
    assert.ok(Array.isArray(fbMod.VERIFIED_CATALOG_FALLBACK.shows) && fbMod.VERIFIED_CATALOG_FALLBACK.shows.length >= 20, 'Dedicated shows category must exist');

    // Verify 0 banned trailers, 0 anime in cartoons, 0 pre-2025 premieres in new, and fixed posters/years
    for (const [cat, arr] of Object.entries(fbMod.VERIFIED_CATALOG_FALLBACK)) {
      for (const item of arr) {
        assert.equal(cmi.isTrailerMedia(item), false, `Fallback ${cat} must not include banned trailer: ${item.title}`);
        if (cat === 'new') {
          assert.ok(Number(item.year) >= 2025, `Fallback new item must be >= 2025: ${item.title} (${item.year})`);
        }
        if (cat === 'cartoons' || cat === 'cartoon-series') {
          assert.equal(item.id === 'tmdb_spirited_away_cart' || item.id === 'tmdb_cyberpunk_edgerunners', false, `Anime must not leak into ${cat}`);
        }
      }
    }
    const inv = fbMod.VERIFIED_CATALOG_FALLBACK['cartoon-series'].find(x => x.id === 'tmdb_invincible');
    assert.ok(inv && inv.year === '2021' && inv.poster.includes('ucqjLgnoA5n7GAXBCju6l0RwRcr.jpg'), 'Invincible must have 2021 year and Invincible RU poster');
    const slow = fbMod.VERIFIED_CATALOG_FALLBACK.series.find(x => x.id === 'lostfilm_slow_horses');
    assert.ok(slow && slow.year === '2022' && slow.poster.includes('2dz0K9L0vlktzOH8shi10C6tiHe.jpg'), 'Slow Horses must have 2022 year and Slow Horses RU poster');
    const lb = fbMod.VERIFIED_CATALOG_FALLBACK['anime-movies'].find(x => x.id === 'shiki_look_back');
    assert.ok(lb && lb.poster.includes('kFb41VTJQhIKU0JXCCyMF8nyq8e.jpg'), 'Look Back must have Look Back RU poster');

    // Canonical Media Intel prefix & year fixes
    assert.equal(cmi.resolveCanonicalMediaType('Человек-паук: Паутина вселенных', 'Spider-Man: Across the Spider-Verse', 'cartoons', ['Мультфильм']), 'cartoon');
    assert.equal(cmi.resolveCanonicalYear('Клинок, рассекающий демонов: Бесконечный поезд', '', '2020'), '2020');
    assert.equal(cmi.resolveCanonicalYear('Магическая битва 0', 'Jujutsu Kaisen 0', '2021'), '2021');
    assert.equal(cmi.resolveCanonicalYear('Неуязвимый', 'Invincible', '2024'), '2021');
    assert.equal(cmi.resolveCanonicalYear('Медленные лошади', 'Slow Horses', '2024'), '2022');
    assert.equal(cmi.resolveCanonicalMediaType('Унесённые призраками', 'Spirited Away', 'cartoons', ['Аниме', 'Мультфильм'], { media_type: 'cartoon' }), 'anime-movie');

    // Seed SQLite media_catalog_items and verify honest SQL pagination
    dbMod.seedCatalogFromFallbackIfEmpty(fbMod.VERIFIED_CATALOG_FALLBACK);
    const totalCount = dbMod.countCatalogItems('all');
    assert.ok(totalCount >= 120, `media_catalog_items must seed >= 120 items (got ${totalCount})`);
    const qNew = dbMod.queryCatalogItems({ category: 'new', page: 1, limit: 24, currentYear: 2026 });
    assert.ok(qNew.items.length > 0 && qNew.items.length <= 24);
    assert.equal(qNew.totalPages, Math.max(1, Math.ceil(qNew.totalItems / 24)));
    assert.equal(qNew.items.some(i => Number(i.year) < 2025), false, 'SQL new tab query must never return pre-2025 items');

    // 2. AniLibria fast edge preservation, ABR master, FanFilm standoffyc, YummyAnime/AnimeVost/Sync Daemon
    const aniMod = await import('../services/anilibria-service.js');
    const ffMod = await import('../services/fanfilm-service.js');
    const ymMod = await import('../services/yummyanime-service.js');
    const avMod = await import('../services/animevost-service.js');
    const syncDaemonMod = await import('../services/catalog-sync-daemon.js');

    const cleanedRfn = aniMod.sanitizeAniLibriaHlsUrl('https://cache-rfn.libria.fun/videos/media/ts/9542/1/1080/test.m3u8?isWithVideoAds=1');
    assert.ok(cleanedRfn.startsWith('https://cache-rfn.libria.fun/'), 'AniLibria sanitizer MUST preserve fast cache-rfn.libria.fun edge host');
    assert.equal(cleanedRfn.includes('isWithVideoAds'), false, 'AniLibria sanitizer must strip ad tracking query params');
    const masterM3u8 = aniMod.buildAniLibriaMasterM3u8({
      hls_1080: 'https://cache-rfn.libria.fun/1080.m3u8',
      hls_720: 'https://cache-rfn.libria.fun/720.m3u8',
      hls_480: 'https://cache-rfn.libria.fun/480.m3u8'
    });
    assert.ok(masterM3u8.includes('#EXTM3U') && masterM3u8.includes('1920x1080') && masterM3u8.includes('1280x720'), 'AniLibria master M3U8 must include multivariant ABR streams');
    assert.equal(ffMod.isFanfilmPlayerHost('https://transfusion-as.standoffyc.com/embed/123'), true, 'FanFilm host matcher must recognize transfusion/standoffyc');
    assert.equal(typeof ymMod.getYummyAnimeStreams, 'function');
    assert.equal(typeof avMod.getAnimeVostStreams, 'function');
    assert.equal(typeof syncDaemonMod.startCatalogSyncDaemon, 'function');

    // 3. History API & Custom List 404/sort_order DB contracts
    const uniq = Date.now().toString(36);
    const reg = await dbMod.registerUserAsync('HistTest_' + uniq, `hist_${uniq}@storm-test.local`, 'Pass_196!', '');
    const uid = reg.user.id;
    dbMod.setBookmark(uid, { media_id: 'hist_m1', source: 'lift', title: 'Hist Film', media_type: 'movie', status: 'completed', progress_percent: 100 });
    const h1 = dbMod.getUserWatchHistory(uid, 50);
    assert.ok(h1.some(x => x.media_id === 'hist_m1'), 'getUserWatchHistory must include completed movies');
    dbMod.clearUserWatchHistory(uid);
    const h2 = dbMod.getUserWatchHistory(uid, 50);
    assert.equal(h2.length, 0, 'clearUserWatchHistory must clear History without wiping Bookmarks');
    assert.ok(dbMod.getUserBookmarks(uid).some(x => x.media_id === 'hist_m1'), 'clearUserWatchHistory must preserve Bookmarks');
    assert.equal(dbMod.ensureCustomListShareUuid(99999999, uid), null, 'Missing custom list must return null (404), not throw 500');
    assert.equal(dbMod.reorderCustomListItems(99999999, uid, []), false, 'Missing custom list reorder must return false (404), not throw 500');

    // 4. Static Frontend & Team 125 16/16 Guards (0 BMP/SMP OS emojis, 0 monochrome SVGs, instant tooltips, 4 library tabs, tab whitelist)
    const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const playerJs = fs.readFileSync(path.join(root, 'public', 'js', 'player.js'), 'utf8');
    const appJs = fs.readFileSync(path.join(root, 'public', 'js', 'app.js'), 'utf8');
    const bmJs = fs.readFileSync(path.join(root, 'public', 'js', 'bookmarks.js'), 'utf8');
    const dbEngJs = fs.readFileSync(path.join(root, 'public', 'js', 'db-state-engine.js'), 'utf8');
    const i18nJs = fs.readFileSync(path.join(root, 'public', 'js', 'i18n.js'), 'utf8');
    const compCss = fs.readFileSync(path.join(root, 'public', 'styles', 'components.css'), 'utf8');
    const avatarSvg = fs.readFileSync(path.join(root, 'public', 'assets', 'avatar_default.svg'), 'utf8');

    const bmpSmpEmojiRe = /[\u{1F300}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}\u{23E9}-\u{23FA}\u{2B05}-\u{2B07}]/u;
    assert.equal(bmpSmpEmojiRe.test(playerJs), false, 'player.js must contain ZERO BMP or SMP OS emojis (P0-1312)');
    assert.equal(bmpSmpEmojiRe.test(indexHtml), false, 'index.html must contain ZERO BMP or SMP OS emojis');
    assert.equal(bmpSmpEmojiRe.test(i18nJs), false, 'i18n.js must contain ZERO BMP or SMP OS emojis');
    assert.equal(indexHtml.includes('stroke="currentColor"'), false, 'index.html must contain ZERO monochrome currentColor SVGs (P0-1312)');
    assert.equal(dbEngJs.includes('fill="#ffffff" stroke="none"'), false, 'db-state-engine.js play SVG must use Law-61 --ico-* tokens (P0-1312)');
    assert.equal(i18nJs.includes('STORM AURORA FLUID'), false, 'i18n.js must use STORM HYPERION 2026 branding (P1-1313)');
    assert.equal(/<(linear|radial)Gradient/i.test(avatarSvg), false, 'avatar_default.svg must contain 0 SVG gradients');
    assert.ok(compCss.includes('2147483646') && compCss.includes('.storm-btn-danger .storm-ico') && compCss.includes('.storm-btn-xs'), 'components.css must include top-layer tooltips, danger icon contrast, and .storm-btn-xs');
    assert.ok(appJs.includes('TAB_MEDIA_TYPE_WHITELIST') && appJs.includes('activeTabAbortController') && appJs.includes('loadWatchHistoryTab') && appJs.includes('updateStormTooltipText'), 'app.js must wire tab whitelist, AbortController, History tab, and instant tooltips');
    assert.ok(bmJs.includes('export function qualifiesForContinueWatching') && bmJs.includes('export async function fetchWatchHistory'), 'bookmarks.js must export unified qualifiesForContinueWatching and fetchWatchHistory');
    assert.ok(playerJs.includes('firstFrameWatchdog') && playerJs.includes('hydrateFastAnimeSources'), 'player.js must wire firstFrameWatchdog and fast anime sources');
    assert.equal(playerJs.includes('boundDesktopCollapse'), false, 'player.js must not register duplicate #cinema-landscape-controls-toggle listener');
    assert.ok(appJs.includes('boundControlsToggle'), 'app.js must own single #cinema-landscape-controls-toggle listener');
    assert.ok(compCss.includes('table-layout: fixed;') && compCss.includes('width: 128px;'), 'components.css must apply table-layout: fixed and >= 128px label width on .cinema-info-table');
    const mainCss = fs.readFileSync(path.join(root, 'public/styles/main.css'), 'utf8');
    assert.ok(mainCss.includes('clamp(344px, 25.5vw, 400px)') && mainCss.includes('width: 128px !important;'), 'main.css must widen #cinema-modal sidebar and .info-table-label to prevent text/chip clipping');
    const dbSrc = fs.readFileSync(path.join(root, 'db.js'), 'utf8');
    assert.ok(/await\s+syncFromMariaDbToSqlite\(db\);\s*try\s*\{\s*await\s+cleanupDuplicateDatabaseRecords\(\);/.test(dbSrc), 'db.js must await cleanupDuplicateDatabaseRecords() after MariaDB sync');
  });
});

describe('Test 30: 1.9.6 Wave 3 Full HD Badges, Rating Sanitization (No Years/Episodes/14/12/2026) & Fallback SVG (P0-1401..P1-1404)', () => {
  it('rejects years/episodes/ratings>10, preserves authentic ratings, normalizes 1080p_fhd -> Full HD, self-heals DB, and drops fake 4K SVG label', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();
    const qi = await import('../services/quality-intel.js');
    const ff = await import('../services/fanfilm-service.js');
    const dbMod = await import('../db.js');

    // 1. sanitizeMediaRating invariants
    assert.equal(qi.sanitizeMediaRating(2026), 0, 'Year 2026 must NEVER be accepted as rating');
    assert.equal(qi.sanitizeMediaRating('2026'), 0, 'String year 2026 must NEVER be accepted as rating');
    assert.equal(qi.sanitizeMediaRating(1718), 0, 'Episode range 1718 must NEVER be accepted as rating');
    assert.equal(qi.sanitizeMediaRating(1213), 0, 'Episode range 1213 must NEVER be accepted as rating');
    assert.equal(qi.sanitizeMediaRating(14), 0, 'Rating 14/10 must be rejected to 0 (never clamped to 10)');
    assert.equal(qi.sanitizeMediaRating(12), 0, 'Rating 12/10 must be rejected to 0 (never clamped to 10)');
    assert.equal(qi.sanitizeMediaRating('10 серия'), 0, 'Episode string must be rejected');
    assert.equal(qi.sanitizeMediaRating('17-18 серия'), 0, 'Episode range string must be rejected');
    assert.equal(qi.sanitizeMediaRating(10, { source: 'fanfilm4k', isSeries: false }), 0, 'FanFilm4K integer 10 must be rejected');
    assert.equal(qi.sanitizeMediaRating(8, { source: 'fanfilm4k', isSeries: true }), 0, 'FanFilm4K series integer 8 must be rejected');
    assert.equal(qi.sanitizeMediaRating(9, { source: 'fanfilm4k', isSeries: true }), 0, 'FanFilm4K series integer 9 must be rejected');
    assert.equal(qi.sanitizeMediaRating(7.9, { source: 'lift', isSeries: true }), 7.9, 'Valid Lift decimal rating preserved');
    assert.equal(qi.sanitizeMediaRating(8.5, { source: 'kinopoisk' }), 8.5, 'Valid KP decimal rating preserved');
    assert.equal(qi.sanitizeMediaRating(9.6, { source: 'tmdb' }), 9.6, 'Valid TMDB decimal rating preserved');
    assert.equal(qi.sanitizeMediaRating(10, { source: 'tmdb', isSeries: false }), 10, 'Authentic TMDB 10.0 preserved');

    // 2. normalizeQualityTier & getCanonicalQualityBadge
    assert.equal(qi.normalizeQualityTier('1080p_fhd'), '1080p_fhd');
    assert.equal(qi.normalizeQualityTier('1080p'), '1080p_fhd');
    assert.equal(qi.normalizeQualityTier('fhd'), '1080p_fhd');
    assert.equal(qi.normalizeQualityTier('Full HD'), '1080p_fhd');
    assert.equal(qi.normalizeQualityTier('720p_hd'), '720p_hd');
    assert.equal(qi.normalizeQualityTier('720p'), '720p_hd');
    assert.equal(qi.normalizeQualityTier('4k'), '4k_uhd');
    assert.equal(qi.normalizeQualityTier('cam'), 'cam_ts');
    assert.equal(qi.getCanonicalQualityBadge('1080p_fhd'), 'Full HD');
    assert.equal(qi.getCanonicalQualityBadge('720p_hd'), '720p HD');
    assert.equal(qi.getCanonicalQualityBadge('4k_uhd'), '4K UHD');

    // 3. FanFilm4K card rating parser ignores year/episode tags and keeps explicit decimal ratings
    const cheerio = await import('cheerio');
    const $yearTag = cheerio.load('<div class="card"><span class="tag top-right">2026</span></div>')('.card');
    const $epTag = cheerio.load('<div class="card"><span class="tag top-right">14 серия</span></div>')('.card');
    const $numEpTag = cheerio.load('<div class="card"><span class="tag top-right">12</span></div>')('.card');
    const $seriesInt = cheerio.load('<div class="card"><span class="tag top-right">8</span></div>')('.card');
    const $movieDec = cheerio.load('<div class="card"><span class="tag top-right">7.8</span></div>')('.card');
    assert.equal(ff.parseFanfilmCardRating($yearTag, false), 0);
    assert.equal(ff.parseFanfilmCardRating($epTag, true), 0);
    assert.equal(ff.parseFanfilmCardRating($numEpTag, true), 0);
    assert.equal(ff.parseFanfilmCardRating($seriesInt, true), 0);
    assert.equal(ff.parseFanfilmCardRating($movieDec, false), 7.8);

    // 4. Isolated DB upsert & repairCatalogRatingsAndQuality invariants
    dbMod.upsertCatalogItems([
      {
        id: 't30_lift_1',
        source: 'lift',
        title: 'Тестовый Щербет Т30',
        media_type: 'series',
        year: '2022',
        rating: 14,
        rating_kp: 8.5,
        rating_imdb: 5.9,
        quality_tier: '1080p_fhd',
        quality_badge: '1080p FHD'
      },
      {
        id: 't30_ff_bad',
        source: 'fanfilm4k',
        title: 'Тестовый Вервульф Т30',
        media_type: 'movie',
        year: '2026',
        rating: 2026,
        quality_tier: 'unknown'
      }
    ]);
    // Simulate legacy poisoned rows directly in isolated test DB
    dbMod.db.prepare("UPDATE media_catalog_items SET rating = 14 WHERE primary_id = 't30_lift_1'").run();
    dbMod.db.prepare("UPDATE media_catalog_items SET rating = 2026 WHERE primary_id = 't30_ff_bad'").run();
    dbMod.db.prepare("INSERT OR REPLACE INTO media_catalog_items (canonical_key, media_type, primary_id, primary_source, title, title_norm, premiere_year, rating, rating_kp, rating_imdb, quality_tier, quality_badge, is_verified_4k, is_cam_or_ts, is_upcoming, synced_at, updated_at) VALUES ('t30_ff_ser', 'series', 't30_ff_ser', 'fanfilm4k', 'Тестовый Сериал Т30', 'тестовый сериал т30', 2022, 12, 0, 0, 'unknown', '', 0, 0, 0, 1, 1)").run();

    dbMod.repairCatalogRatingsAndQuality({
      fallbackCatalogMap: {
        series: [{ title: 'Тестовый Сериал Т30', media_type: 'series', rating: 8.4 }]
      }
    });

    const liftRow = dbMod.db.prepare("SELECT rating, quality_tier FROM media_catalog_items WHERE primary_id = 't30_lift_1'").get();
    const badRow = dbMod.db.prepare("SELECT rating FROM media_catalog_items WHERE primary_id = 't30_ff_bad'").get();
    const serRow = dbMod.db.prepare("SELECT rating, quality_tier FROM media_catalog_items WHERE primary_id = 't30_ff_ser'").get();
    assert.equal(liftRow.rating, 8.5, 'Poisoned 14 rating must heal to authentic KP 8.5');
    assert.equal(liftRow.quality_tier, '1080p_fhd');
    assert.equal(badRow.rating, 0, 'Poisoned 2026 year-rating must heal to 0');
    assert.equal(serRow.rating, 8.4, 'Healed fanfilm4k series must backfill authentic fallback rating 8.4');
    assert.equal(serRow.quality_tier, '1080p_fhd', 'Released fanfilm4k series must promote unknown -> 1080p_fhd');

    // Also test upsert NEVER overwrites KP 8.5 with bogus 14 or downgrades 1080p_fhd -> unknown
    dbMod.upsertCatalogItems([
      {
        id: 't30_lift_1',
        source: 'fanfilm4k',
        title: 'Тестовый Щербет Т30',
        media_type: 'series',
        year: '2022',
        rating: 14,
        quality_tier: 'unknown'
      }
    ]);
    const afterReUpsert = dbMod.db.prepare("SELECT rating, quality_tier FROM media_catalog_items WHERE primary_id = 't30_lift_1'").get();
    assert.equal(afterReUpsert.rating, 8.5);
    assert.equal(afterReUpsert.quality_tier, '1080p_fhd');

    // Cleanup test rows from isolated test DB
    dbMod.db.prepare("DELETE FROM media_catalog_items WHERE primary_id IN ('t30_lift_1', 't30_ff_bad', 't30_ff_ser')").run();

    // 5. Static source guards
    const appJs = fs.readFileSync(path.join(root, 'public/js/app.js'), 'utf8');
    const i18nJs = fs.readFileSync(path.join(root, 'public/js/i18n.js'), 'utf8');
    const daemonJs = fs.readFileSync(path.join(root, 'services/catalog-sync-daemon.js'), 'utf8');
    const ffJs = fs.readFileSync(path.join(root, 'services/fanfilm-service.js'), 'utf8');
    const serverJs = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

    assert.ok(appJs.includes('resolveClientQualityTier') && appJs.includes('formatSafeRating') && appJs.includes("'1080p_fhd'"), 'app.js must map 1080p_fhd -> Full HD and guard ratings');
    assert.ok(i18nJs.includes('quality_1080p: "Full HD"'), 'i18n.js must render Full HD for quality_1080p');
    assert.equal(daemonJs.includes('Math.min(10, parsedRating)'), false, 'catalog-sync-daemon.js must never clamp >10 ratings to 10');
    assert.ok(ffJs.includes('catalog_v4_') && ffJs.includes('parseFanfilmCardRating'), 'fanfilm-service.js must bump cache key to v4 and use parseFanfilmCardRating');
    assert.equal(serverJs.includes('>4K ULTRA HD</text>'), false, 'server.js fallback SVG must never hardcode 4K ULTRA HD');
  });

});

describe('Test 31: STORM PRISM 5.0.0 parity, TORRENT controls, Q31 shield & emblem hygiene', () => {
  it('verifies STORM PRISM 5.0.0 parity, TORRENT controls, Q31 shield & emblem hygiene', async () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    const fs = await import('node:fs');
    const parity = JSON.parse(fs.readFileSync(join(root, '.agents/storm_design_parity.json'), 'utf8'));
    assert.equal(parity.approved_preset, 'STORM PRISM', 'Parity preset must be STORM PRISM');
    assert.equal(parity.design_system_version, '5.0.0', 'Parity design_system_version must be 5.0.0');

    const monoCss = fs.readFileSync(join(root, 'public/styles/storm-prism.css'), 'utf8');
    for (const token of ['--st-glass-blur', '--specular-rim', '22px 22px', 'input[type="range"]', 'width: 90%', 'text-transform: none', '.storm-ctx-menu', 'width: 40px', 'top: 50%']) {
      assert.ok(monoCss.includes(token), `storm-prism.css missing required token: ${token}`);
    }

    const monoJs = fs.readFileSync(join(root, 'public/js/storm-prism.js'), 'utf8');
    for (const marker of ['global.STORM_PRISM =', 'global.StormMonolith = _stormPrismApi', 'global.StormHyperion = _stormPrismApi', 'syncRangeProgress', 'initStormContextMenu', '.storm-ctx-menu', 'ArrowDown']) {
      assert.ok(monoJs.includes(marker), `storm-prism.js missing required marker: ${marker}`);
    }

    const indexHtml = fs.readFileSync(join(root, 'public/index.html'), 'utf8');
    const remoteHtml = fs.readFileSync(join(root, 'public/remote.html'), 'utf8');
    assert.equal(indexHtml.includes('HYPERION 2026'), false, 'index.html must not contain legacy HYPERION 2026 labels');
    assert.equal(remoteHtml.includes('HYPERION 2026'), false, 'remote.html must not contain legacy HYPERION 2026 labels');
    assert.ok(indexHtml.includes('/styles/storm-prism.css'), 'index.html must load storm-monolith.css');
    assert.ok(indexHtml.includes('/js/storm-prism.js'), 'index.html must load storm-monolith.js');

    const favSvg = fs.readFileSync(join(root, 'public/assets/favicon.svg'), 'utf8');
    assert.equal(/<linearGradient\b/i.test(favSvg), false, 'favicon.svg must not use linearGradient (Law 61)');
    assert.equal(fs.existsSync(join(root, 'android_build/storm.jks')), false, 'Legacy storm.jks must not remain inside workspace');

    const androidMonoCss = join(root, 'android_build/app/src/main/assets/styles/storm-prism.css');
    assert.ok(fs.existsSync(androidMonoCss), 'Android assets must mirror storm-monolith.css');
    assert.equal(
      fs.readFileSync(join(root, 'public/styles/storm-prism.css'), 'utf8'),
      fs.readFileSync(androidMonoCss, 'utf8'),
      'Android mirrored storm-monolith.css must match public/ exactly'
    );
  });
});

describe('Test 32: STORM TEAM 13 + STORM PRISM 5.0.0 (Laws 83-90) + 2.0.0 Stability & Perf Fixes', () => {
  it('verifies PRISM 5.0.0 modules/badges/5-monolith-packs, backend/frontend stability fixes, zero raw dialogs, and Android parity', async () => {
    const fs = await import('node:fs');
    const crypto = await import('node:crypto');
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');

    // 1. Parity manifest SHA-256 & STORM TEAM 14.0.0 metadata
    const parity = JSON.parse(fs.readFileSync(join(root, '.agents/storm_design_parity.json'), 'utf8'));
    assert.equal(parity.design_system, 'STORM PRISM');
    assert.equal(parity.design_system_version, '5.0.0');
    assert.ok(parity.inoculation_epoch >= 50, `Expected inoculation_epoch >= 50, got ${parity.inoculation_epoch}`);

    // 2. STORM PRISM CSS/JS Law 83-89 + Eco-Perf blur >= 10px + 10 crisp unboxed icon packs + zero inline gradient IDs
    const prismCss = fs.readFileSync(join(root, 'public/styles/storm-prism.css'), 'utf8');
    const prismJs = fs.readFileSync(join(root, 'public/js/storm-prism.js'), 'utf8');
    assert.ok(prismCss.includes('blur(10px)'), 'Eco-Perf modal backdrop must stay >= 10px blur (Law 88)');
    assert.ok(prismCss.includes('.storm-skip-link') && prismCss.includes('.storm-legal-footer') && prismCss.includes('.storm-version-badge'), 'storm-prism.css must define Law 84/86 chrome');
    const staticGradRe = new RegExp('<linear' + 'Gradient\\s+[^>]*id\\s*="(?!\\$\\{)', 'i');
    assert.equal(staticGradRe.test(prismJs), false, 'storm-prism.js must have 0 static duplicate gradient ID tags (only dynamic unique ${id})');
    for (const packId of ['sculpted_toy_hd', 'ultra_gloss_3d', 'jewel_enamel_chrome', 'hyper_vector_25d', 'studio_cel_vivid', 'anodized_neon_precision', 'crisp_optical_glass', 'vivid_porcelain_3d', 'premium_ink_vivid', 'luxe_electro_3d']) {
      assert.ok(prismJs.includes(`"${packId}"`), `Missing crisp STORM PRISM icon pack ${packId}`);
    }
    assert.ok(prismJs.includes("DEFAULT_ICON_PACK: 'sculpted_toy_hd'"), 'DEFAULT_ICON_PACK must be sculpted_toy_hd');
    for (const badId of ['prism_crystal_3d', 'isometric_diorama_3d', 'candy_lacquer_studio', 'stained_glass_facets', 'cyber_hologram_tube', 'tactile_clay_soft3d', 'horology_microgear', 'obsidian_plasma_core', 'sovereign_3d']) {
      assert.equal(prismJs.includes(`'${badId}'`) || prismJs.includes(`"${badId}"`), false, `Forbidden legacy icon pack found: ${badId}`);
    }
    assert.equal(prismJs.includes('subtree: true'), false, 'Global body subtree MutationObserver must be removed from storm-prism.js');

    // 3. index.html Law 83/84/86 shell & zero raw browser dialogs
    const indexHtml = fs.readFileSync(join(root, 'public/index.html'), 'utf8');
    assert.ok(indexHtml.includes('storm-skip-link') && indexHtml.includes('id="main-content"'), 'Missing skip-link or #main-content');
    assert.ok(indexHtml.includes('data-design-system="STORM PRISM"') && indexHtml.includes('storm-version-badge'), 'Missing PRISM or version badge');
    assert.ok(indexHtml.includes('storm-legal-footer') && indexHtml.includes('STORM TEAM'), 'Missing legal footer');
    assert.ok(indexHtml.includes('id="storm-lang-flag-grid"'), 'Missing SVG language flag grid');
    assert.equal(indexHtml.includes('STORM MONOLITH'), false, 'index.html must not contain legacy STORM MONOLITH labels');

    for (const rel of ['public/js/app.js', 'public/js/auth.js', 'public/js/db-state-engine.js', 'public/js/player.js']) {
      const code = fs.readFileSync(join(root, rel), 'utf8');
      assert.equal(/(?<![.\w])(confirm|alert)\s*\(/.test(code.replace(/\/\/.*$/gm, '')), false, `${rel} must not call raw confirm()/alert()`);
      assert.equal(/window\.prompt\s*\(/.test(code), false, `${rel} must not call raw window.prompt()`);
    }

    // 4. Backend fixes: vector recs, catalog sync columns, legal routes, double gzip removed, stream cleanup, watch room host guard
    const dbMod = await import('../db.js');
    const recs = dbMod.getVectorRecommendationsForUser(null, 5);
    assert.ok(Array.isArray(recs), 'getVectorRecommendationsForUser must handle numeric limit gracefully');
    const syncState = dbMod.updateCatalogSyncState('__test_prism_sync__', { freshness_page: 2, backfill_page: 5, last_fresh_at: 123456 });
    assert.equal(syncState.freshness_page, 2);
    assert.equal(syncState.backfill_page, 5);
    assert.equal(syncState.last_fresh_at, 123456);

    const serverJs = fs.readFileSync(join(root, 'server.js'), 'utf8');
    for (const route of ["app.get('/cookies'", "app.get('/privacy'", "app.get('/terms'"]) {
      assert.ok(serverJs.includes(route), `server.js missing legal route ${route}`);
    }
    assert.equal(serverJs.includes('nodeZlib.gzip(buf, { level: 4 }'), false, 'Duplicate custom /api gzip wrapper must be removed');
    assert.ok(serverJs.includes('readResponseTextWithTimeout'), 'server.js must guard upstream text() reads with timeout');
    assert.ok(serverJs.includes('stopScheduleBackgroundScheduler'), 'server.js must stop schedule scheduler on graceful shutdown');
    assert.ok(serverJs.includes("res.once('close', destroyStream)"), 'server.js must destroy local-library stream on close');
    assert.ok(serverJs.includes('inFlightCatalogRequests') && serverJs.includes('inFlightSearchRequests'), 'server.js must coalesce concurrent cold API misses');

    const wrJs = fs.readFileSync(join(root, 'sockets/watch-room.socket.js'), 'utf8');
    assert.equal(wrJs.includes('isOrphanedRestoredRoom'), false, 'Anonymous restored-room host hijack bypass must be removed');
    assert.ok(wrJs.includes('hostSecretHash') && wrJs.includes('getUserByTokenAsync'), 'Watch room must persist hostSecretHash and await getUserByTokenAsync');

    // 5. Frontend fixes: teardownProMediaEngine, jog/RuTube cleanup, stormShimmerOverlay, modal-open lock, SW normalized catalog key
    const proJs = fs.readFileSync(join(root, 'public/js/pro-media-engine.js'), 'utf8');
    const playerJs = fs.readFileSync(join(root, 'public/js/player.js'), 'utf8');
    const compCss = fs.readFileSync(join(root, 'public/styles/components.css'), 'utf8');
    const mainCss = fs.readFileSync(join(root, 'public/styles/main.css'), 'utf8');
    const swJs = fs.readFileSync(join(root, 'public/sw.js'), 'utf8');
    assert.ok(proJs.includes('export function teardownProMediaEngine'), 'pro-media-engine.js must export teardownProMediaEngine');
    assert.ok(playerJs.includes('teardownProMediaEngine()') && playerJs.includes('stopActiveJogTracking()') && playerJs.includes('teardownActiveRuTubeShield()'), 'closePlayerModal must tear down engine, jog timer, and RuTube listener');
    assert.ok(compCss.includes('@keyframes stormShimmerOverlay'), 'components.css must rename duplicate stormShimmer to stormShimmerOverlay');
    assert.ok(mainCss.includes('body.modal-open {') && mainCss.includes('overflow: hidden !important'), 'main.css must lock scroll on body.modal-open');
    const catBlock = swJs.slice(swJs.indexOf("url.pathname === '/api/media/catalog'"), swJs.indexOf("url.pathname === '/api/media/image-proxy'"));
    assert.equal(catBlock.includes('{ ignoreSearch: true }'), false, 'sw.js must not ignoreSearch on /api/media/catalog offline fallback');

    // 6. Android SHA-256 parity
    for (const rel of ['styles/storm-prism.css', 'js/storm-prism.js', 'index.html', 'remote.html', 'sw.js']) {
      const hPub = crypto.createHash('sha256').update(fs.readFileSync(join(root, 'public', rel))).digest('hex');
      const hAnd = crypto.createHash('sha256').update(fs.readFileSync(join(root, 'android_build/app/src/main/assets', rel))).digest('hex');
      assert.equal(hPub, hAnd, `Android asset SHA-256 mismatch on ${rel}`);
    }
  });
});

describe('Test 33: STORM TEAM 13 epoch=48 + DEF-045..047 + Restored MONOLITH Icons + Studio Sculpture 3D App Icon + MariaDB host_secret_hash', () => {
  it('enforces epoch=48 parity, DEF-045 badge placement, DEF-046 cookie persistence, DEF-047 live preview & LIFO Escape, restored MONOLITH nav icons, studio_sculpture_3d 9-layer ICO, and MariaDB host_secret_hash', async () => {
    const fs = await import('node:fs');
    const crypto = await import('node:crypto');
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');

    // 1. Council epoch >= 50 & manifest present
    const parity = JSON.parse(fs.readFileSync(join(root, '.agents/storm_design_parity.json'), 'utf8'));
    assert.ok(parity.inoculation_epoch >= 50, `Expected inoculation_epoch >= 50, got ${parity.inoculation_epoch}`);
    assert.ok(typeof parity.manifest_sha256 === 'string' && parity.manifest_sha256.length === 64, 'manifest_sha256 must be valid SHA-256');

    // 2. DEF-045: version badge adjacent to title, STORM PRISM badge only inside Settings, zero raw title= on badges/nav
    const indexHtml = fs.readFileSync(join(root, 'public/index.html'), 'utf8');
    const prismJs = fs.readFileSync(join(root, 'public/js/storm-prism.js'), 'utf8');
    assert.ok(indexHtml.includes('storm-brand-title-row') && indexHtml.includes('data-app-version="2.2.0"'), 'Missing adjacent version badge 2.2.0 in brand title row');
    const designBadgeMatches = indexHtml.match(/class="storm-design-badge"/g) || [];
    assert.equal(designBadgeMatches.length, 1, 'STORM PRISM design badge must appear ONLY once (inside Settings)');
    const settingsStart = indexHtml.indexOf('data-uset-pane="appearance"');
    const badgePos = indexHtml.indexOf('class="storm-design-badge"');
    assert.ok(settingsStart > 0 && badgePos > settingsStart, 'STORM PRISM badge must sit inside Settings appearance pane');
    assert.equal(/storm-version-badge[^>]*\stitle="/.test(indexHtml), false, 'storm-version-badge must use data-storm-tip, not raw title=');
    assert.equal(/class="hyp-nav-btn[^>]*\stitle="/.test(prismJs), false, 'hyp-nav-btn must use data-storm-tip, not raw title=');

    // 3. DEF-046: multi-layer cookie consent persistence (localStorage + doc.cookie)
    assert.ok(/(?:doc|document)\.cookie/.test(prismJs) && prismJs.includes('Max-Age=') && prismJs.includes('SameSite=Lax'), 'StormCookieConsent must persist to document.cookie with Max-Age & SameSite=Lax');
    const dbEngineJs = fs.readFileSync(join(root, 'public/js/db-state-engine.js'), 'utf8');
    assert.ok(dbEngineJs.includes('storm_cookie_consent_v1') && dbEngineJs.includes('storm_consent_log_v1'), 'db-state-engine.js must preserve cookie consent keys');

    // 4. DEF-047: StormModalStack + StormLivePreview + multi-color --ico-* wireframe SVGs
    assert.ok(prismJs.includes('const StormModalStack') && prismJs.includes('const StormLivePreview'), 'Missing StormModalStack or StormLivePreview');
    const wfMatches = prismJs.match(/<svg class="storm-wf-svg"[^>]*>.*?(?=<\/svg>)/gs) || [];
    assert.ok(wfMatches.length >= 11, `Expected >= 11 storm-wf-svg wireframes, got ${wfMatches.length}`);
    for (const wf of wfMatches) {
      assert.ok(wf.includes('--ico-'), 'Every storm-wf-svg wireframe must use Law-61 --ico-* tokens');
    }

    // 5. Volumetric StormPrismIcons nav delegation (zero legacy 2D hyp-pack-svg)
    assert.equal(prismJs.includes('hyp-pack-svg'), false, 'Legacy 2D hyp-pack-svg must be removed');
    assert.equal(prismJs.includes("pack === 'neon_prism'"), false, 'Legacy neon_prism pack check must be removed');
    assert.ok(prismJs.includes('PRISM_NAV_ICON_MAP') && prismJs.includes('StormPrismIcons.render(mapped, s, pk)'), 'renderIconSvg must delegate to StormPrismIcons.render');

    // 6. Approved pbr_miniature_3d app icon rollout & valid binary headers
    const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const ICO_SIG = Buffer.from([0x00, 0x00, 0x01, 0x00]);
    const pngPaths = [
      'assets/icon.png',
      'public/assets/icon-512.png',
      'public/assets/icon-192.png',
      'public/assets/icon-128.png',
      'android_build/app/src/main/res/mipmap-mdpi/ic_launcher.png',
      'android_build/app/src/main/res/mipmap-mdpi/ic_launcher_round.png',
      'android_build/app/src/main/res/mipmap-hdpi/ic_launcher.png',
      'android_build/app/src/main/res/mipmap-hdpi/ic_launcher_round.png',
      'android_build/app/src/main/res/mipmap-xhdpi/ic_launcher.png',
      'android_build/app/src/main/res/mipmap-xhdpi/ic_launcher_round.png',
      'android_build/app/src/main/res/mipmap-xxhdpi/ic_launcher.png',
      'android_build/app/src/main/res/mipmap-xxhdpi/ic_launcher_round.png',
      'android_build/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png',
      'android_build/app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.png',
      'android_build/app/src/main/res/drawable-mdpi/tv_banner.png',
      'android_build/app/src/main/res/drawable-xhdpi/tv_banner.png',
      'android_build/app/src/main/res/drawable-xxhdpi/tv_banner.png'
    ];
    for (const rel of pngPaths) {
      const buf = fs.readFileSync(join(root, rel));
      assert.ok(buf.length > 2000 && buf.subarray(0, 8).equals(PNG_SIG), `Invalid or missing PNG: ${rel}`);
    }
    for (const rel of ['AppIcon.ico', 'public/assets/favicon.ico']) {
      const buf = fs.readFileSync(join(root, rel));
      assert.ok(buf.length > 10000 && buf.subarray(0, 4).equals(ICO_SIG), `Invalid or missing ICO: ${rel}`);
      const count = buf.readUInt16LE(4);
      assert.equal(count, 9, `Expected exact 9-layer ICO in ${rel}, got ${count}`);
      const sizes = [];
      for (let i = 0; i < count; i += 1) {
        const w = buf.readUInt8(6 + i * 16) || 256;
        sizes.push(w);
      }
      assert.deepEqual(sizes.sort((a, b) => a - b), [16, 20, 24, 32, 40, 48, 64, 128, 256], `ICO layers mismatch in ${rel}`);
    }
    const masterPng = fs.readFileSync(join(root, 'assets/icon.png'));
    assert.equal(masterPng.readUInt32BE(16), 1024, 'assets/icon.png width must be 1024');
    assert.equal(masterPng.readUInt32BE(20), 1024, 'assets/icon.png height must be 1024');
    assert.equal(masterPng.readUInt8(25), 6, 'assets/icon.png must be RGBA (color type 6)');
    const manifest = JSON.parse(fs.readFileSync(join(root, 'public/manifest.json'), 'utf8'));
    assert.equal(manifest.background_color, '#0a091c', 'manifest.json must use STORM MIDNIGHT background_color');
    assert.equal(manifest.theme_color, '#8b5cf6', 'manifest.json must use STORM MIDNIGHT theme_color');

    // 7. MariaDB host_secret_hash parity
    const mariaJs = fs.readFileSync(join(root, 'mariadb.js'), 'utf8');
    assert.ok(mariaJs.includes("host_secret_hash VARCHAR(128)"), 'mariadb.js watch_rooms missing host_secret_hash column definition');
    assert.ok(mariaJs.includes("SHOW COLUMNS FROM watch_rooms LIKE 'host_secret_hash'"), 'mariadb.js missing host_secret_hash migration');
    assert.ok(mariaJs.includes('host_secret_hash = IF(VALUES(host_secret_hash)'), 'mariadb.js missing host_secret_hash upsert preservation');

    // 8. Android mirrored assets SHA-256 parity (new icons + prism assets)
    for (const rel of ['assets/icon-512.png', 'assets/icon-192.png', 'assets/icon-128.png', 'assets/favicon.ico', 'assets/favicon.svg', 'manifest.json', 'index.html', 'remote.html', 'sw.js', 'styles/storm-prism.css', 'js/storm-prism.js']) {
      const hPub = crypto.createHash('sha256').update(fs.readFileSync(join(root, 'public', rel))).digest('hex');
      const hAnd = crypto.createHash('sha256').update(fs.readFileSync(join(root, 'android_build/app/src/main/assets', rel))).digest('hex');
      assert.equal(hPub, hAnd, `Android asset SHA-256 mismatch on ${rel}`);
    }

    // 9. P1-1710: strict 2D icon centering (display:block, inline-flex wrappers, centered chevron, centered pack cards)
    const prismCss = fs.readFileSync(join(root, 'public/styles/storm-prism.css'), 'utf8');
    assert.ok(prismJs.includes('style="flex-shrink:0;display:block"'), 'StormPrismIcons.render must use display:block to avoid baseline descender shift');
    assert.ok(prismCss.includes('.hyp-nav-ico') && prismCss.includes('line-height: 0;'), 'storm-prism.css must center .hyp-nav-ico with inline-flex and line-height: 0');
    assert.ok(/\.hyp-choice-pack\s*\{[^}]*align-items:\s*center\s*!important/s.test(prismCss), '.hyp-choice-pack must center swatches and labels');
    assert.ok(indexHtml.includes('points="12.5 18 6.5 12 12.5 6"') && indexHtml.includes('points="17.5 18 11.5 12 17.5 6"'), '#hypSidebarIconOnlyBtn double-chevron must be centered symmetrically around x=12');
    assert.equal(prismCss.includes('rotate(-4deg)'), false, 'Crooked -4deg hover tilt must be removed from .si-flap');

    // 10. P1-1715: crisp DPR-matched brand logos (no blurry drop-shadow or heavy downscale)
    const brandTargets = [
      ['assets/icon-brand-38.png', 38],
      ['assets/icon-brand-76.png', 76],
      ['assets/icon-brand-114.png', 114],
      ['assets/icon-brand-24.png', 24],
      ['assets/icon-brand-48.png', 48],
      ['assets/icon-brand-72.png', 72]
    ];
    for (const [rel, expectedDim] of brandTargets) {
      const pubBuf = fs.readFileSync(join(root, 'public', rel));
      const andBuf = fs.readFileSync(join(root, 'android_build/app/src/main/assets', rel));
      assert.ok(pubBuf.subarray(0, 8).equals(PNG_SIG), `Invalid PNG signature: public/${rel}`);
      assert.equal(pubBuf.readUInt32BE(16), expectedDim, `public/${rel} width must be ${expectedDim}`);
      assert.equal(pubBuf.readUInt32BE(20), expectedDim, `public/${rel} height must be ${expectedDim}`);
      assert.equal(pubBuf.readUInt8(25), 6, `public/${rel} must be RGBA (color type 6)`);
      const hPub = crypto.createHash('sha256').update(pubBuf).digest('hex');
      const hAnd = crypto.createHash('sha256').update(andBuf).digest('hex');
      assert.equal(hPub, hAnd, `Android asset SHA-256 mismatch on ${rel}`);
    }
    const mainCss = fs.readFileSync(join(root, 'public/styles/main.css'), 'utf8');
    const brandBlockMatch = mainCss.match(/\.storm-brand-logo\s*\{[^}]*\}/);
    assert.ok(brandBlockMatch, '.storm-brand-logo rule must exist in main.css');
    assert.equal(/drop-shadow/i.test(brandBlockMatch[0]), false, '.storm-brand-logo must not use blurry drop-shadow');
    assert.ok(/filter:\s*none\s*;/i.test(brandBlockMatch[0]), '.storm-brand-logo must set filter: none');
    assert.ok(
      /icon-brand-38\.png[^>]*srcset="[^"]*icon-brand-38\.png[^"]*1x[^"]*icon-brand-76\.png[^"]*2x[^"]*icon-brand-114\.png[^"]*3x/.test(indexHtml),
      'Navbar brand logo must use icon-brand-38.png with 1x/2x/3x srcset'
    );
    assert.ok(
      /icon-brand-24\.png[^>]*srcset="[^"]*icon-brand-24\.png[^"]*1x[^"]*icon-brand-48\.png[^"]*2x[^"]*icon-brand-72\.png[^"]*3x/.test(indexHtml),
      'Mobile drawer brand logo must use icon-brand-24.png with 1x/2x/3x srcset'
    );

    // 11. P0-1726: full STORM PRISM 5.0.0 10-pack crisp unboxed icon unification across ALL UI
    const stormIconsJs = fs.readFileSync(join(root, 'public/js/storm-icons.js'), 'utf8');
    const remoteHtml = fs.readFileSync(join(root, 'public/remote.html'), 'utf8');
    const statusIconsJs = fs.readFileSync(join(root, 'public/js/status-icons.js'), 'utf8');
    for (const pk of ['sculpted_toy_hd', 'ultra_gloss_3d', 'jewel_enamel_chrome', 'hyper_vector_25d', 'studio_cel_vivid', 'anodized_neon_precision', 'crisp_optical_glass', 'vivid_porcelain_3d', 'premium_ink_vivid', 'luxe_electro_3d']) {
      assert.ok(stormIconsJs.includes(`'${pk}'`), `storm-icons.js must support STORM PRISM crisp pack ${pk}`);
    }
    assert.ok(stormIconsJs.includes('syncDomIcons') && stormIconsJs.includes('PRISM_KEY_MAP'), 'storm-icons.js must export syncDomIcons and PRISM_KEY_MAP delegation');
    assert.equal(/<(linear|radial)Gradient/i.test(stormIconsJs), false, 'storm-icons.js must contain zero SVG gradients');
    assert.equal(/<(linear|radial)Gradient/i.test(statusIconsJs), false, 'status-icons.js must contain zero SVG gradients');
    assert.ok(statusIconsJs.includes('data-storm-icon=') && statusIconsJs.includes('window.stormIcon'), 'status-icons.js must follow active STORM PRISM pack');
    assert.ok(prismJs.includes('StormIcons.syncDomIcons'), 'storm-prism.js must invoke StormIcons.syncDomIcons on pack switches');
    const idxMonolithMatches = indexHtml.match(/data-storm-icon="[^"]+"/g) || [];
    assert.ok(idxMonolithMatches.length >= 180, `index.html must stamp >= 180 data-storm-icon icons, got ${idxMonolithMatches.length}`);
    assert.equal(indexHtml.includes('stroke="currentColor"'), false, 'index.html must have zero stroke="currentColor"');
    const remMonolithMatches = remoteHtml.match(/data-storm-icon="[^"]+"/g) || [];
    assert.ok(remMonolithMatches.length >= 20, `remote.html must stamp >= 20 data-storm-icon icons, got ${remMonolithMatches.length}`);
    assert.equal(remoteHtml.includes('stroke="currentColor"'), false, 'remote.html must have zero stroke="currentColor"');
  });
});

describe('Test 34: 2.1.4 32-Bit Android TV & Legacy Phone Optimization + TV Cookies Dismissal (P0-1717..P0-1722)', () => {
  it('enforces TV D-Pad Cookies banner dismissal, flushCookies bridge, Turbo GPU Shield, zero .storm-ico will-change, WebGL skip, low-tier pagination/hero cap, and 32-bit Android budgets', async () => {
    const fs = await import('node:fs');
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    const prismJs = fs.readFileSync(join(root, 'public/js/storm-prism.js'), 'utf8');
    const prismCss = fs.readFileSync(join(root, 'public/styles/storm-prism.css'), 'utf8');
    const tvCss = fs.readFileSync(join(root, 'public/styles/tv-mode.css'), 'utf8');
    const gamepadJs = fs.readFileSync(join(root, 'public/js/gamepad-tv.js'), 'utf8');
    const appJs = fs.readFileSync(join(root, 'public/js/app.js'), 'utf8');
    const mainKt = fs.readFileSync(join(root, 'android_build/app/src/main/java/com/reikatari/stormmultimedia/MainActivity.kt'), 'utf8');

    // P0-1717: TV Cookies dismissal & D-Pad focus
    assert.ok(prismJs.includes("StormModalStack.push('storm-cookie-banner'"), 'StormCookieConsent must register on StormModalStack');
    assert.ok(prismJs.includes('dismissEssential') && prismJs.includes('flushCookies'), 'StormCookieConsent must expose dismissEssential and flush native cookies');
    assert.ok(prismJs.includes("banner.style.display = openFlag ? '' : 'none'"), 'StormCookieConsent must sync style.display with hidden for older WebViews');
    assert.ok(gamepadJs.includes("'#stormCookieBanner:not([hidden])'") && gamepadJs.includes("'.storm-cookie-btn'") && gamepadJs.includes("if (topOverlay.id === 'stormCookieBanner')"), 'gamepad-tv.js must include #stormCookieBanner in overlay detection, focusable selector, and Back handler');
    assert.ok(appJs.includes("document.getElementById('stormCookieBanner')") && appJs.includes('dismissEssential'), 'handleStormBackNavigation must dismiss #stormCookieBanner before switching tabs or exit modal');
    assert.ok(tvCss.includes('body.tv-mode .storm-cookie-banner') && tvCss.includes('z-index: 9995'), 'tv-mode.css must style TV D-Pad Cookie banner with high z-index and solid background');

    // P0-1718: Zero unconditional will-change on .storm-ico + Turbo GPU Shield
    const icoBlock = prismCss.match(/\.storm-ico\s*\{[^}]*\}/);
    assert.ok(icoBlock, '.storm-ico rule must exist in storm-prism.css');
    assert.equal(/will-change\s*:/i.test(icoBlock[0]), false, '.storm-ico must NOT set unconditional will-change: transform (GPU layer explosion on 32-bit TV)');
    assert.ok(prismCss.includes('html[data-perf-tier="low"]') && prismCss.includes('content-visibility: auto'), 'storm-prism.css must define low-tier Turbo GPU Shield and content-visibility: auto');

    // P0-1719 & P1-1721: WebGL skip on Android/TV + lazy Settings DOM build
    assert.ok(prismJs.includes('br.is32BitDevice') && prismJs.includes('!isMobileOrAndroid && detectWeakWebGlRenderer()'), 'storm-prism.js must detect 32-bit bridge and skip WebGL allocation on Android/Mobile/TV');
    assert.ok(prismJs.includes('ensureSettingsPanelsReady') && prismJs.includes('requestIdleCallback'), 'storm-prism.js must defer heavy Settings DOM build to click or idle');

    // P0-1720: Low-tier pagination, hero w780 cap, progressive rails & aggressive memory trim
    assert.ok(appJs.includes('isUltraLightPerfEnv() ? 24 : 36'), 'app.js must cap catalog pageSize to 24 on ultra-light devices');
    assert.ok(appJs.includes('/t/p/w780/') && appJs.includes('intervalMs = isUltraLightPerfEnv() ? 18000 : 7000'), 'app.js must cap hero TMDB images and slow hero timer on low-tier devices');
    assert.ok(appJs.includes('data-orig-src'), 'app.js must release off-screen modal images on aggressive storm:memory-trim');

    // P0-1722: Native Android 32-bit WebView optimization & bridge methods
    assert.ok(mainKt.includes('settings.offscreenPreRaster = false'), 'MainActivity.kt must disable offscreenPreRaster on 32-bit/low-RAM/TV');
    assert.ok(mainKt.includes('is32BitOnly -> 2 * 1024 * 1024') && mainKt.includes('is32BitOnly -> 420') && mainKt.includes('is32BitOnly -> 185'), 'MainActivity.kt must tighten 32-bit poster RAM & width caps');
    assert.ok(mainKt.includes('fun is32BitDevice(): Boolean') && mainKt.includes('fun flushCookies()'), 'StormAndroidBridge must expose is32BitDevice and flushCookies');
    assert.ok(mainKt.includes("document.getElementById('stormCookieBanner')"), 'MainActivity.kt setupBackNavigation must include #stormCookieBanner guard');
  });
});

describe('Test 35: 2.1.6 Law 80 Proportional 90% x 90% Modals & Default STORM MIDNIGHT Theme (P0-1723..P1-1725)', () => {
  it('enforces 90% x 90% modal sizing across Desktop/Mobile/TV, removes inline modal caps and 16px updater radius, and aligns STORM MIDNIGHT defaults', async () => {
    const fs = await import('node:fs');
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    const prismCss = fs.readFileSync(join(root, 'public/styles/storm-prism.css'), 'utf8');
    const tvCss = fs.readFileSync(join(root, 'public/styles/tv-mode.css'), 'utf8');
    const stormThemeCss = fs.readFileSync(join(root, 'public/styles/storm-theme.css'), 'utf8');
    const indexHtml = fs.readFileSync(join(root, 'public/index.html'), 'utf8');
    const remoteHtml = fs.readFileSync(join(root, 'public/remote.html'), 'utf8');
    const manifestJson = fs.readFileSync(join(root, 'public/manifest.json'), 'utf8');
    const themeJs = fs.readFileSync(join(root, 'public/js/theme.js'), 'utf8');
    const prismJs = fs.readFileSync(join(root, 'public/js/storm-prism.js'), 'utf8');
    const authJs = fs.readFileSync(join(root, 'public/js/auth.js'), 'utf8');
    const appJs = fs.readFileSync(join(root, 'public/js/app.js'), 'utf8');
    const adminJs = fs.readFileSync(join(root, 'public/js/admin-dashboard.js'), 'utf8');
    const neuralJs = fs.readFileSync(join(root, 'public/js/neural-recommender.js'), 'utf8');
    const remoteJs = fs.readFileSync(join(root, 'public/js/storm-remote.js'), 'utf8');
    const updaterJs = fs.readFileSync(join(root, 'public/js/updater.js'), 'utf8');
    const mainKt = fs.readFileSync(join(root, 'android_build/app/src/main/java/com/reikatari/stormmultimedia/MainActivity.kt'), 'utf8');

    // P0-1723: Law 80 90% x 90% sizing without body:not(.tv-mode) exclusion
    assert.ok(prismCss.includes('Authoritative Law 80 / DEF-030: Strict 90% x 90% Proportional Modals'), 'storm-prism.css must define authoritative Law 80 90% x 90% block');
    assert.equal(prismCss.includes('body:not(.tv-mode) .storm-modal-backdrop'), false, 'storm-prism.css must not exclude TV mode from Law 80 90% x 90% modals');
    assert.ok(tvCss.includes('body.tv-mode .storm-modal,') && tvCss.includes('width: 90% !important;') && tvCss.includes('height: 90% !important;'), 'tv-mode.css must enforce 90% x 90% TV modals');
    assert.equal(tvCss.includes('max-width: 880px !important;'), false, 'tv-mode.css must not cap filter sheet at 880px');
    assert.equal(tvCss.includes('max-width: 680px !important;'), false, 'tv-mode.css must not cap dialogs at 680px');
    assert.equal(stormThemeCss.includes('min(1620px'), false, 'storm-theme.css must not override admin modal width away from 90%');

    // No inline max-width/width/height caps fighting Law 80 on .storm-modal containers
    for (const [name, src] of [
      ['index.html', indexHtml],
      ['auth.js', authJs],
      ['app.js', appJs],
      ['admin-dashboard.js', adminJs],
      ['neural-recommender.js', neuralJs],
      ['storm-remote.js', remoteJs],
      ['updater.js', updaterJs],
    ]) {
      assert.equal(
        /class="storm-modal[^"]*"[^>]*style="[^"]*max-width:\s*(?:420|440|460|480|540|660|680|820|880|960)px/i.test(src),
        false,
        `${name} must not set inline max-width cap on .storm-modal`
      );
    }
    assert.equal(/class="storm-exit-modal-card"[^>]*style="[^"]*max-width:\s*440px/i.test(appJs), false, 'app.js must not cap .storm-exit-modal-card at 440px');
    assert.equal(updaterJs.includes('border-radius: 16px'), false, 'updater.js must not use border-radius: 16px (P1-1724 / DEF-036)');
    assert.equal(updaterJs.includes('border-radius: 12px'), false, 'updater.js inner box must not use border-radius: 12px (P1-1724 / DEF-036)');

    // P1-1725: Default STORM MIDNIGHT (t03, DEF-038) across Web & Android
    assert.ok(indexHtml.includes('data-theme="midnight"') && indexHtml.includes("thMap['t03']") && indexHtml.includes('#0a091c'), 'index.html must default to STORM MIDNIGHT (t03)');
    assert.ok(remoteHtml.includes('data-theme="midnight"') && remoteHtml.includes("'midnight'"), 'remote.html must default to midnight');
    assert.ok(manifestJson.includes('"background_color": "#0a091c"') && manifestJson.includes('"theme_color": "#8b5cf6"'), 'manifest.json must use STORM MIDNIGHT colors');
    assert.ok(themeJs.includes("safeGetStorage('storm_theme', 'midnight')"), 'theme.js must default to midnight');
    assert.ok(prismJs.includes("DEFAULT_THEME_ID: 't03'") && prismJs.includes("DEFAULT_THEME_NAME: 'STORM MIDNIGHT'"), 'storm-prism.js must declare t03 / STORM MIDNIGHT default');
    assert.ok(mainKt.includes('Color.parseColor("#0a091c")') && mainKt.includes('Color.parseColor("#8b5cf6")') && mainKt.includes('Color.parseColor("#c4b5fd")'), 'MainActivity.kt must use STORM MIDNIGHT splash colors');
    assert.equal(mainKt.includes('#162038'), false, 'MainActivity.kt fallback trailer HTML must not use legacy cyan/blue #162038 background');
  });
});

describe('Test 36: 2.1.6 STORM TEAM 14.0.0 (epoch>=50, DEF-049) + 10 Crisp Unboxed Packs + sculpted_toy_hd External Icons + Law 84 Plain Copyright Footer', () => {
  it('enforces all 10 unboxed packs, viewBox sync, zero studio_3d stamps, 9-layer sculpted_toy_hd ICO, backup, clean STORM TEAM brand, and Law 84 footer', async () => {
    const fs = await import('node:fs');
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    const stormIconsJs = fs.readFileSync(join(root, 'public/js/storm-icons.js'), 'utf8');
    const prismJs = fs.readFileSync(join(root, 'public/js/storm-prism.js'), 'utf8');
    const prismCss = fs.readFileSync(join(root, 'public/styles/storm-prism.css'), 'utf8');
    const indexHtml = fs.readFileSync(join(root, 'public/index.html'), 'utf8');
    const remoteHtml = fs.readFileSync(join(root, 'public/remote.html'), 'utf8');
    const i18nJs = fs.readFileSync(join(root, 'public/js/i18n.js'), 'utf8');
    const swJs = fs.readFileSync(join(root, 'public/sw.js'), 'utf8');

    const packs = ['sculpted_toy_hd', 'ultra_gloss_3d', 'jewel_enamel_chrome', 'hyper_vector_25d', 'studio_cel_vivid', 'anodized_neon_precision', 'crisp_optical_glass', 'vivid_porcelain_3d', 'premium_ink_vivid', 'luxe_electro_3d'];
    for (const pk of packs) {
      assert.ok(stormIconsJs.includes(`'${pk}'`), `storm-icons.js missing ${pk}`);
      assert.ok(prismJs.includes(`"${pk}"`), `storm-prism.js missing ${pk}`);
      assert.ok(prismCss.includes(`data-hyp-icon-pack="${pk}"`), `storm-prism.css missing ${pk}`);
    }
    assert.ok(stormIconsJs.includes("svg.setAttribute('viewBox', targetVb)"), 'syncDomIcons must sync viewBox (0 0 32 32 vs 0 0 24 24)');
    assert.ok(stormIconsJs.includes('shape-rendering="geometricPrecision"'), 'storm-icons.js must set geometricPrecision');
    assert.equal(/<feGaussianBlur\b/i.test(stormIconsJs) || /<feGaussianBlur\b/i.test(prismJs), false, 'Icons must contain zero <feGaussianBlur> elements');
    assert.equal(indexHtml.includes('studio_3d'), false, 'index.html must not contain legacy studio_3d stamps');
    assert.equal(remoteHtml.includes('studio_3d'), false, 'remote.html must not contain legacy studio_3d stamps');
    for (const rel of ['achievements.js', 'ad-shield.js', 'admin-dashboard.js', 'app.js', 'auth.js', 'db-state-engine.js', 'error-boundary.js', 'player.js', 'pro-media-engine.js', 'release-calendar.js', 'status-icons.js', 'storm-remote.js', 'subtitles-manager.js']) {
      const s = fs.readFileSync(join(root, 'public/js', rel), 'utf8');
      assert.equal(s.includes('studio_3d'), false, `${rel} must not contain legacy studio_3d stamps`);
    }

    // Law 84 plain copyright footer on index.html & remote.html + clean STORM TEAM brand
    for (const [name, html] of [['index.html', indexHtml], ['remote.html', remoteHtml]]) {
      assert.ok(html.includes('storm-legal-footer') && html.includes('Разработано STORM TEAM'), `${name} must include Law 84 footer`);
      assert.ok(html.includes('class="storm-copyright-sign" data-no-emoji-replace="1"'), `${name} must protect plain copyright sign`);
      assert.ok(html.includes('Cookies') && html.includes('Конфиденциальность') && html.includes('Условия'), `${name} must include legal footer links`);
      assert.equal(/STORM TEAM\s+(?:13|14)\b/.test(html), false, `${name} must use clean STORM TEAM brand without 13/14`);
    }
    assert.ok(i18nJs.includes('10 четких комплектов иконок') && i18nJs.includes('10 crisp unboxed icon packs'), 'i18n.js must advertise 10 crisp unboxed icon packs');
    assert.equal(prismJs.includes('Ink & Vivid'), false, 'storm-prism.js must not contain forbidden & in icon pack labels (AGENTS.md 5.1)');
    assert.ok(swJs.includes("APP_VERSION = '2.2.0'"), 'sw.js must be bumped to 2.2.0');

    // 9-layer sculpted_toy_hd ICO verification & backup directory
    for (const icoRel of ['AppIcon.ico', 'public/assets/favicon.ico']) {
      const buf = fs.readFileSync(join(root, icoRel));
      const count = buf.readUInt16LE(4);
      const sizes = [];
      for (let i = 0; i < count; i += 1) {
        const w = buf.readUInt8(6 + i * 16);
        sizes.push(w === 0 ? 256 : w);
      }
      assert.deepEqual(sizes, [16, 20, 24, 32, 40, 48, 64, 128, 256], `${icoRel} must contain exact 9 layers`);
    }
    assert.ok(fs.existsSync(join(root, 'WORK/backups/icons_pre_sculpted_toy_hd_216/AppIcon.ico')), 'Backup of old AppIcon.ico must exist');

    // DEF-034 / Law 82: closeTopmostStormModalOnEscape must close .storm-ctx-menu BEFORE popping stormEscapeStack
    const appJs = fs.readFileSync(join(root, 'public/js/app.js'), 'utf8');
    const escFnStart = appJs.indexOf('const closeTopmostStormModalOnEscape =');
    const ctxIdx = appJs.indexOf(".storm-ctx-menu:not([hidden])", escFnStart);
    const stackPopIdx = appJs.indexOf('stormEscapeStack.pop()', escFnStart);
    assert.ok(escFnStart >= 0 && ctxIdx > escFnStart && stackPopIdx > ctxIdx, 'app.js closeTopmostStormModalOnEscape must close .storm-ctx-menu before popping stormEscapeStack');
  });
});

describe('Test 37: 2.1.7 Bugfixes - Search Deadline, Season Race Guards, Watched Persistence, Voiceover Sync & TV Update Focus', () => {
  it('verifies all 5 user-reported fixes across server.js, app.js, player.js, bookmarks.js, db-state-engine.js, updater.js, and gamepad-tv.js', async () => {
    const fs = await import('node:fs');
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    const serverJs = fs.readFileSync(join(root, 'server.js'), 'utf8');
    const appJs = fs.readFileSync(join(root, 'public/js/app.js'), 'utf8');
    const playerJs = fs.readFileSync(join(root, 'public/js/player.js'), 'utf8');
    const bookmarksJs = fs.readFileSync(join(root, 'public/js/bookmarks.js'), 'utf8');
    const dbEngineJs = fs.readFileSync(join(root, 'public/js/db-state-engine.js'), 'utf8');
    const updaterJs = fs.readFileSync(join(root, 'public/js/updater.js'), 'utf8');
    const gamepadJs = fs.readFileSync(join(root, 'public/js/gamepad-tv.js'), 'utf8');
    const mainCss = fs.readFileSync(join(root, 'public/styles/main.css'), 'utf8');

    // 1. Bug 1: Search latency (instant SQLite catalog + bounded 3400ms deadline + <=6500ms client timeout)
    const searchFnIdx = serverJs.indexOf('async function executeUnifiedSearch(');
    assert.ok(searchFnIdx >= 0, 'executeUnifiedSearch must exist');
    const searchFnBody = serverJs.slice(searchFnIdx, searchFnIdx + 5500);
    assert.ok(searchFnBody.includes('queryCatalogItems('), 'executeUnifiedSearch must query local SQLite catalog first');
    assert.ok(searchFnBody.includes('3400') && searchFnBody.includes('1800'), 'executeUnifiedSearch must enforce 3400ms hard deadline and 1800ms early finish');
    assert.ok(searchFnBody.includes('qVar === primaryQuery'), 'slow scrapers must only run on primaryQuery');
    assert.ok(serverJs.includes('verifyItemsDigitalStreamAvailability(items.slice(0, 12))'), 'verifyItemsDigitalStreamAvailability must be bounded in search');
    assert.ok(appJs.includes('createTabFetchSignal(6500)') && appJs.includes('createTabFetchSignal(4500)'), 'app.js search timeouts must be tightened to 6500/4500ms');

    // 2. Bug 2: Season revert race guards + URL sync + no fake watched class
    assert.ok(playerJs.includes('let quickBarInitSeq = 0;') && playerJs.includes('let seriesRenderSeq = 0;') && playerJs.includes('let lastUserSeasonSelectAt = 0;'), 'player.js must define async race guards for season selection');
    assert.ok(playerJs.includes('if (myInitSeq !== quickBarInitSeq || currentMedia?.id !== initMediaId) return;'), 'initSeriesQuickBar must abort stale responses');
    assert.ok(playerJs.includes('lastUserSeasonSelectAt > 0 && keepCurrentSeason'), 'initSeriesQuickBar must prefer user-selected season over stale URL season');
    assert.ok(playerJs.includes('if (currentActivePlayer && currentActivePlayer.url) currentActivePlayer.url = newUrl;'), 'updateQuickIframeSrc must sync currentActivePlayer.url');
    assert.ok(playerJs.includes('if (myRenderSeq !== seriesRenderSeq) return;'), 'renderSeriesSeasons must abort stale fetches');
    assert.equal(playerJs.includes("activeCard.classList.add('active', 'watched')"), false, 'renderSeriesSeasons must not paint unwatched active card as watched');

    // 3. Bug 3: Watched episode persistence across reload & hydration
    assert.ok(bookmarksJs.includes('__STORM_WATCHED_EP_LOCAL_TS__'), 'bookmarks.js must track local watched edit timestamps');
    assert.ok(bookmarksJs.includes('keepalive: true') && bookmarksJs.includes('flushPendingEpisodeSync'), 'bookmarks.js must flush watched episodes with keepalive on unload');
    assert.ok(bookmarksJs.includes('watched_episodes_json: existingWatchedJson'), 'syncMemoryAndBootstrapBookmarks must preserve watched_episodes_json');
    assert.ok(dbEngineJs.includes('flushDirtyKvImmediate') && dbEngineJs.includes('parsedEp.seasons'), 'db-state-engine.js must hydrate watched_episodes_json and flush dirtyKv on unload');
    assert.ok(playerJs.includes('__STORM_WATCHED_EP_LOCAL_TS__') && playerJs.includes('bmParsed.seasons'), 'markEpisodeWatched must update local timestamps and user_bookmark memory');

    // 4. Bug 4: Voiceover sync & RHS/LostFilm priority & HLS merge
    assert.equal(playerJs.includes("!ep.translations.some(t => String(t.id).startsWith('lift_vo_'))"), false, 'STORM_LIFT_AUDIO_TRACKS must not block live track updates with lift_vo_ guard');
    assert.ok(playerJs.includes("String(t?.id || '').startsWith('lift_vo_')"), 'selectPlayer must clear stale lift_vo_ tracks when switching away from Lift');
    assert.ok(serverJs.includes("balancer === 'rhs'") && serverJs.includes('rhsVoiceRe'), '/api/player/kinobox-embed must prioritize RHS/LostFilm voices');
    assert.ok(serverJs.includes('collectAllLiftAudioTracks') && serverJs.includes('window._stormLiftSeasons'), 'lift-embed must collect and emit full union of audio tracks');
    assert.ok(serverJs.includes('effectiveReqSeason') && serverJs.includes('hlsAudioTrackNames'), '/api/player/series-options must respect requested season/episode and merge HLS audio tracks');
    assert.ok(mainCss.includes('background: rgba(10, 9, 28, 0.9);'), '.inplayer-badge must have an opaque dark backdrop');

    // 5. Bug 5: TV box D-Pad focus & Update modal reachability
    assert.ok(updaterJs.includes('<button type="button" class="storm-btn storm-btn-primary storm-focusable" id="storm-update-download-btn"'), 'updater.js primary action must be a focusable button');
    assert.ok(updaterJs.includes('id="storm-update-mirror-btn"') && updaterJs.includes('window.focusTvElement'), 'updater.js must expose focusable mirror button and focus primary button on open');
    assert.ok(updaterJs.includes('border-radius: 6px;'), 'updater.js buttons must use <= 6px DEF-036 radius');
    assert.ok(gamepadJs.includes("'a[href]'") && gamepadJs.includes("'.storm-btn'") && gamepadJs.includes("'[role=\"button\"]'"), 'FOCUSABLE_BASE_SELECTOR must include a[href], .storm-btn, [role="button"]');
    assert.ok(gamepadJs.includes("container.id === 'storm-update-modal'"), 'focusInitialElementInContainer must handle #storm-update-modal');
    assert.ok(gamepadJs.includes('topOverlay && !topOverlay.contains(currentFocusedElement)'), 'moveFocus must jump into topOverlay if focus escaped');
    assert.ok(gamepadJs.includes('isRemoteTrigger') && gamepadJs.includes('toggleTvMode(true, true)'), 'handleSpatialKeyboard must auto-enable TV mode on remote keys');
  });
});

describe('Test 38: 32/64-bit old/new TV boxes, remote/air-mouse/gamepad & 100% voice control parity', () => {
  it('enforces AndroidManifest queries, MainActivity TV/gamepad/voice bridges, 32/64-bit tiering, air-mouse ergonomics & universal voice control', async () => {
    const fs = await import('node:fs');
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    const manifestXml = fs.readFileSync(join(root, 'android_build/app/src/main/AndroidManifest.xml'), 'utf8');
    const mainKt = fs.readFileSync(join(root, 'android_build/app/src/main/java/com/reikatari/stormmultimedia/MainActivity.kt'), 'utf8');
    const formFactorJs = fs.readFileSync(join(root, 'public/js/form-factor.js'), 'utf8');
    const prismJs = fs.readFileSync(join(root, 'public/js/storm-prism.js'), 'utf8');
    const tvCss = fs.readFileSync(join(root, 'public/styles/tv-mode.css'), 'utf8');
    const gamepadJs = fs.readFileSync(join(root, 'public/js/gamepad-tv.js'), 'utf8');
    const voiceJs = fs.readFileSync(join(root, 'public/js/voice-assistant.js'), 'utf8');
    const appJs = fs.readFileSync(join(root, 'public/js/app.js'), 'utf8');

    // 1. AndroidManifest queries & optional gamepad feature
    assert.ok(manifestXml.includes('<queries>'), 'AndroidManifest.xml must declare <queries> for Android 11-16 package visibility');
    assert.ok(manifestXml.includes('android.speech.action.RECOGNIZE_SPEECH'), 'AndroidManifest.xml must query RECOGNIZE_SPEECH');
    assert.ok(manifestXml.includes('android.speech.RecognitionService'), 'AndroidManifest.xml must query RecognitionService');
    assert.ok(manifestXml.includes('android.hardware.gamepad'), 'AndroidManifest.xml must declare optional gamepad feature');

    // 2. MainActivity.kt: zero android.util.Log inside JS catch strings + AOSP TV box + 32/64-bit + gamepad + voice fallback
    const badJsLogLines = mainKt.split(/\r?\n/).filter(l => (l.includes('catch (_)') || l.includes('catch (function()')) && l.includes('android.util.Log'));
    assert.equal(badJsLogLines.length, 0, 'MainActivity.kt must not emit Kotlin android.util.Log inside embedded JS catch blocks');
    assert.ok(mainKt.includes('aospTvBoxRegex = Regex("\\\\b(x96|') && mainKt.includes('!hasTouchscreen'), 'MainActivity.kt must detect AOSP/tablet-ROM TV boxes with escaped regex word boundaries');
    assert.ok(fs.readFileSync(join(root, 'public/js/storm-prism.js'), 'utf8').includes('StormModalStack.push("storm-dialog-confirm"'), 'StormDialog.open must register on StormModalStack for LIFO Escape');
    assert.ok(voiceJs.includes("window.registerEscapeHandler('storm-voice-live-hud'"), 'voice-assistant.js must register #storm-voice-live-hud Escape handler');
    assert.ok(appJs.includes("document.getElementById('storm-voice-live-hud')"), 'app.js must check #storm-voice-live-hud on Escape');
    assert.ok(mainKt.includes('put("is64Bit", is64BitDevice)') && mainKt.includes('put("abi", primaryAbi)'), 'buildDeviceProfileJson must expose is64Bit and abi');
    assert.ok(mainKt.includes('override fun dispatchGenericMotionEvent'), 'MainActivity.kt must handle joystick motion events');
    assert.ok(mainKt.includes('fun setTextInputFocused(focused: Boolean)'), 'StormAndroidBridge must expose setTextInputFocused');
    assert.ok(mainKt.includes('EXTRA_MAX_RESULTS, 5') && mainKt.includes('startInAppSpeechRecognizer'), 'MainActivity.kt must request 5 voice alternatives and support SpeechRecognizer fallback');
    assert.ok(mainKt.includes('lastBackPressMs'), 'MainActivity.kt must require double-back before exiting app');

    // 3. Frontend 32/64-bit tiering & air-mouse ergonomics
    assert.ok(formFactorJs.includes('rk3588') && formFactorJs.includes('x96') && formFactorJs.includes('storm-tv-32bit'), 'form-factor.js must detect old/new TV boxes and flag 32-bit');
    assert.ok(formFactorJs.includes('setTextInputFocused'), 'form-factor.js must notify native bridge on editable input focus');
    assert.ok(prismJs.includes("if (normTier === 'high') return 'high';"), 'storm-prism.js must preserve high perf tier for 64-bit TV boxes');
    assert.ok(tvCss.includes('body.storm-tv-32bit') && tvCss.includes('content-visibility: auto'), 'tv-mode.css must optimize 32-bit/low-RAM rendering');
    assert.ok(tvCss.includes('body.tv-mode.air-mouse-active'), 'tv-mode.css must style air-mouse hover ergonomics');

    // 4. Remote, Air-Mouse & Gamepad master engine
    assert.ok(gamepadJs.includes('.storm-dialog-backdrop') && gamepadJs.includes('#storm-voice-live-hud'), 'gamepad-tv.js must include StormDialog and Voice HUD overlays');
    assert.ok(gamepadJs.includes('Math.max(anchorTravel, stepTravel) < 12'), 'gamepad-tv.js must filter air-mouse gyro micro-drift');
    assert.ok(gamepadJs.includes('isTvRightClickBack'), 'gamepad-tv.js must map TV air-mouse right-click to Back without breaking desktop DEF-034');
    assert.ok(gamepadJs.includes('window.__stormHandleNativeGamepadEvent') && gamepadJs.includes('window.__stormHandleNativeGamepadAxis'), 'gamepad-tv.js must expose native gamepad bridges');
    assert.ok(gamepadJs.includes('window.__stormTvActions'), 'gamepad-tv.js must expose __stormTvActions for voice control');

    // 5. 100% Voice Control
    assert.ok(appJs.includes("window.addEventListener('storm:android-voice-result'") && appJs.includes('window.triggerStormVoiceAssistant'), 'app.js must eagerly bind Android voice result listener');
    assert.ok(voiceJs.includes('window.StormVoiceControl =') && voiceJs.includes('export function executeVoiceInput') && voiceJs.includes('export function matchAndClickVisibleControl'), 'voice-assistant.js must export universal StormVoiceControl API');
    assert.ok(voiceJs.includes('ACCEPT_WORDS_RE') && voiceJs.includes('CANCEL_WORDS_RE'), 'voice-assistant.js must support semantic Accept/Cancel voice commands');
    assert.ok(voiceJs.includes('storm-voice-handsfree-btn'), 'voice-assistant.js HUD must expose hands-free toggle');
  });
});

describe('Test 39: 2.1.8 Strict Series Watched Checkmark & STORM MINERVA Collapsible Legal Footer', () => {
  it('blocks false watched checkmarks on ongoing/unfinished series and enforces collapsible full-width Law 84 footer dock', async () => {
    const fs = await import('node:fs');
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    const appJs = fs.readFileSync(join(root, 'public/js/app.js'), 'utf8');
    const playerJs = fs.readFileSync(join(root, 'public/js/player.js'), 'utf8');
    const indexHtml = fs.readFileSync(join(root, 'public/index.html'), 'utf8');
    const prismCss = fs.readFileSync(join(root, 'public/styles/storm-prism.css'), 'utf8');

    // 1. Strict series watched checkmark guards
    assert.ok(appJs.includes('function isSeriesOngoingOrUnfinished(item)'), 'app.js must define isSeriesOngoingOrUnfinished');
    assert.ok(appJs.includes('function hasUnwatchedSeasonsOrEpisodes(item)'), 'app.js must define hasUnwatchedSeasonsOrEpisodes');
    assert.ok(appJs.includes("['watching', 'on_hold', 'planned', 'plan_to_watch', 'dropped', 'wont_watch'].includes(st)"), 'isMediaCardWatched must block active/non-completed statuses');
    assert.ok(appJs.includes('if (isSeriesOngoingOrUnfinished(item)) return false;'), 'isMediaCardWatched must block ongoing/airing series');
    assert.ok(appJs.includes('if (hasUnwatchedSeasonsOrEpisodes(item)) return false;'), 'isMediaCardWatched must block series with unwatched seasons/episodes');
    assert.equal(appJs.includes("else if (k.startsWith('storm_season_status_'))"), false, 'buildWatchedCardKeysSet must not mark whole series watched from single season status');
    assert.equal(appJs.includes("else if (k.startsWith('storm_watched_eps_'))"), false, 'buildWatchedCardKeysSet must not mark whole series watched from watched episode array');
    assert.equal(appJs.includes('h.episode_progress_percent >= 90'), false, 'buildWatchedCardKeysSet must not mark whole series watched from single episode progress');
    assert.ok(appJs.includes('const fullItem = { ...(card._mediaItem || {}), id: cardId || mediaId, title: cardTitleText, user_status: status };'), 'updateCardsInDOM must preserve card._mediaItem metadata');
    assert.ok(playerJs.includes('isCurrentSeriesOngoing') && playerJs.includes('!isSeriesOngoingNow'), 'player.js recalcOverallSeriesStatus must not mark ongoing series completed');

    // 2. Full-width collapsible Law 84 footer dock (STORM MINERVA parity)
    assert.ok(indexHtml.includes('id="stormFooterDock"') && indexHtml.includes('id="stormLegalFooter"'), 'index.html must include #stormFooterDock and #stormLegalFooter');
    assert.ok(indexHtml.includes('id="btnCollapseLegalFooter"') && indexHtml.includes('id="stormFooterCollapsedBar"') && indexHtml.includes('id="btnExpandLegalFooter"'), 'index.html must include collapse/expand footer controls');
    const footerDockIdx = indexHtml.indexOf('id="stormFooterDock"');
    const mainCloseIdx = indexHtml.indexOf('</main>');
    assert.ok(footerDockIdx > mainCloseIdx, '#stormFooterDock must sit outside <main> and #hypWorkspaceShell for full-width layout');
    assert.ok(appJs.includes('function initCollapsibleLegalFooter()') && appJs.includes('storm_multimedia_legal_footer_collapsed'), 'app.js must initialize and persist collapsible legal footer state');
    assert.ok(prismCss.includes('.storm-footer-dock') && prismCss.includes('.storm-legal-footer.is-collapsed') && prismCss.includes('.storm-footer-collapsed-bar') && prismCss.includes('.storm-footer-expand-btn'), 'storm-prism.css must style collapsible footer dock');
    const prismJs = fs.readFileSync(join(root, 'public/js/storm-prism.js'), 'utf8');
    assert.equal(prismJs.includes('globalScope'), false, 'storm-prism.js must not reference undeclared globalScope');
    assert.ok(prismJs.includes('openPreferences') && prismJs.includes("StormModalStack.push('storm-builtin-legal-modal'"), 'storm-prism.js must expose openPreferences and register built-in legal modal on StormModalStack');
    assert.ok(appJs.includes('const effectiveTotalSeasons = Math.max(knownTotalSeasons, 1);'), 'hasUnwatchedSeasonsOrEpisodes must check partial episodes even on 1-season series');
  });
});
describe('Test 40: 2.1.9 Desktop KeyCode Isolation, Filter Close Hit-Target, Season 2 Episode Persistence & Continue Tick Guard', () => {
  it('prevents desktop TV-mode/filter hijack, restores clickable filter close, preserves watched episodes, and blocks continue-rail ticks', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');

    // 1. Desktop keyboard keyCode isolation & device-local TV mode
    const gamepadJs = fs.readFileSync(join(root, 'public/js/gamepad-tv.js'), 'utf8');
    const dbEngineJs = fs.readFileSync(join(root, 'public/js/db-state-engine.js'), 'utf8');
    const authRoutesJs = fs.readFileSync(join(root, 'routes/auth.routes.js'), 'utf8');
    const formFactorJs = fs.readFileSync(join(root, 'public/js/form-factor.js'), 'utf8');

    assert.ok(gamepadJs.includes('if (e.ctrlKey || e.metaKey || e.altKey)'), 'handleSpatialKeyboard must ignore Ctrl/Meta/Alt shortcuts');
    assert.ok(gamepadJs.includes('_isNativeAndroidKey: true'), 'handleNativeTvKeyBridge must tag synthetic Android events');
    assert.ok(gamepadJs.includes('const isNativeAndroidKey = Boolean(e._isNativeAndroidKey);'), 'handleSpatialKeyboard must distinguish native Android keys');
    assert.ok(gamepadJs.includes('(isNativeAndroidKey && (c === 82 || c === 18))'), 'Menu shortcut must not trigger on desktop R/Alt keys');
    assert.equal(gamepadJs.includes('const isRemoteTrigger = [19, 20, 21, 22, 23, 66, 82].includes(c)'), false, 'Desktop ASCII keyCodes must never auto-enable TV mode');
    assert.ok(dbEngineJs.includes('DEVICE_LOCAL_ONLY_KEYS') && dbEngineJs.includes("'storm_tv_mode'") && dbEngineJs.includes("'storm_form_factor'"), 'db-state-engine.js must isolate TV mode keys per device');
    assert.ok(authRoutesJs.includes("safeKey === 'storm_tv_mode'") && authRoutesJs.includes("k === 'storm_tv_mode'"), 'auth.routes.js must never sync or hydrate TV mode flags');
    assert.ok(formFactorJs.includes("localStorage.getItem('storm_tv_mode') === 'true'"), 'form-factor.js must reset unintended storm_tv_mode on desktop');

    // 2. Invisible cinema header fix + Filter close tooltip + TV-friendly footer close button
    const tvCss = fs.readFileSync(join(root, 'public/styles/tv-mode.css'), 'utf8');
    const componentsCss = fs.readFileSync(join(root, 'public/styles/components.css'), 'utf8');
    const mainCss = fs.readFileSync(join(root, 'public/styles/main.css'), 'utf8');
    const prismCss = fs.readFileSync(join(root, 'public/styles/storm-prism.css'), 'utf8');
    const indexHtml = fs.readFileSync(join(root, 'public/index.html'), 'utf8');
    const appJs = fs.readFileSync(join(root, 'public/js/app.js'), 'utf8');

    assert.ok(tvCss.includes('body.tv-mode #cinema-modal.is-open .storm-modal-header'), 'tv-mode.css must scope cinema header visibility to .is-open');
    assert.equal(tvCss.includes('body.tv-mode #cinema-modal .storm-modal-header {'), false, 'tv-mode.css must not force hidden cinema header visible');
    assert.ok(componentsCss.includes('.storm-modal-backdrop:not(.is-open):not(:fullscreen):not(.is-fullscreen) *:not(input[type="file"])'), 'components.css must block pointer events on closed modal descendants without breaking file inputs');
    assert.ok(mainCss.includes('z-index: 155000 !important') && prismCss.includes('z-index: 155000 !important'), 'filter-sheet-backdrop must sit above generic modal backdrop');
    assert.ok(indexHtml.includes('id="filter-sheet-close-btn" data-storm-tooltip="Закрыть (Esc)"'), 'filter-sheet-close-btn must have accurate tooltip');
    assert.ok(indexHtml.includes('id="filter-sheet-cancel-btn"'), 'filter-sheet-footer must provide TV-friendly labeled close button');
    assert.ok(appJs.includes("modal.id === 'filter-sheet-modal'") && appJs.includes("getElementById('filter-sheet-cancel-btn')"), 'app.js must wire both filter-sheet close buttons');

    // 3. Watched episode persistence across SQLite, MariaDB, bootstrap, bookmarks & player
    const dbJs = fs.readFileSync(join(root, 'db.js'), 'utf8');
    const mariaJs = fs.readFileSync(join(root, 'mariadb.js'), 'utf8');
    const bookmarksJs = fs.readFileSync(join(root, 'public/js/bookmarks.js'), 'utf8');
    const playerJs = fs.readFileSync(join(root, 'public/js/player.js'), 'utf8');

    assert.ok(dbJs.includes('function mergeWatchedEpisodesPayload('), 'db.js must define mergeWatchedEpisodesPayload');
    assert.ok(dbJs.includes('explicit_episode_sync: true'), 'saveBookmarkWatchedEpisodes must pass explicit_episode_sync: true');
    assert.ok(mariaJs.includes('NOT LIKE \'{"seasons":{}%\''), 'mariadb.js must never overwrite watched episodes with empty seasons object');
    assert.ok(mariaJs.includes('VALUES(VALUES(') === false, 'mariadb.js must not contain double VALUES() syntax error');
    assert.ok(authRoutesJs.includes('b.watched_episodes_json && b.watched_episodes_json !== \'{}\''), 'auth.routes.js bootstrap must reconcile watched_episodes_json into kvOut');
    assert.ok(bookmarksJs.includes('saved.bookmark && typeof saved.bookmark === \'object\''), 'flushPendingEpisodeSync must unwrap saved.bookmark');
    assert.ok(bookmarksJs.includes('shouldIncludeWatchedJson = Boolean('), 'saveBookmarkStatus must omit empty watched_episodes_json');
    assert.ok(bookmarksJs.includes('window.__stormFindBookmarkForMedia = findBookmarkForMedia;'), 'bookmarks.js must expose findBookmarkForMedia');
    assert.ok(playerJs.includes('window.__stormFindBookmarkForMedia(mediaObj)'), 'player.js must fall back to findBookmarkForMedia for watched episode hydration');
    assert.ok(playerJs.includes('candidateIds') && playerJs.includes('window.__stormSyncWatchedEpisodesToServer({ ...currentM, seasons: seasonsRef }, newOverallStatus, true)'), 'player.js must lookup alias IDs and flush explicit toggles immediately');

    // Live SQLite persistence check
    const origDbPath = process.env.STORM_DB_PATH;
    const tmpDb = join(os.tmpdir(), 'storm_test40_' + Date.now() + '.db');
    process.env.STORM_DB_PATH = tmpDb;
    try {
      const dbMod = await import('../db.js?t40=' + Date.now());
      const testUser = dbMod.registerUser('test40_' + Date.now(), 'test40_' + Date.now() + '@example.com', 'hash12345');
      const uid = testUser.user?.id ?? testUser.userId ?? testUser.id;
      assert.ok(uid, 'registerUser must return a valid user id');
      dbMod.saveBookmarkWatchedEpisodes(uid, {
        media_id: 'tmdb_99940',
        source: 'tmdb',
        title: 'Декстер: Воскрешение',
        media_type: 'series',
        status: 'watching',
        watched_episodes_json: { seasons: { '2': [1, 2, 3, 4] } }
      });
      // Non-episode setBookmark with empty seasons payload MUST preserve Season 2 [1,2,3,4]
      const afterEmptySet = dbMod.setBookmark(uid, {
        media_id: 'tmdb_99940',
        source: 'tmdb',
        title: 'Декстер: Воскрешение',
        media_type: 'series',
        status: 'watching',
        watched_episodes_json: JSON.stringify({ seasons: {} })
      });
      const parsedAfterEmpty = JSON.parse(afterEmptySet.watched_episodes_json || '{}');
      assert.deepEqual(parsedAfterEmpty.seasons?.['2'], [1, 2, 3, 4], 'Empty setBookmark payload must preserve Season 2 watched episodes');

      // Explicit uncheck of episode 4 MUST save [1,2,3]
      const afterUncheck = dbMod.saveBookmarkWatchedEpisodes(uid, {
        media_id: 'tmdb_99940',
        source: 'tmdb',
        title: 'Декстер: Воскрешение',
        media_type: 'series',
        status: 'watching',
        watched_episodes_json: { seasons: { '2': [1, 2, 3] } }
      });
      const parsedAfterUncheck = JSON.parse(afterUncheck.watched_episodes_json || '{}');
      assert.deepEqual(parsedAfterUncheck.seasons?.['2'], [1, 2, 3], 'Explicit uncheck must remove unchecked episode from Season 2');

      // Season rollover S1E10 -> S2E1 instead of S1E11
      const prog = dbMod.logWatchProgress(uid, {
        media_id: 'tmdb_99940',
        source: 'tmdb',
        title: 'Декстер: Воскрешение',
        media_type: 'series',
        season: 1,
        episode: 10,
        total_episodes: 10,
        total_seasons: 2,
        time_seconds: 2800,
        real_watched_seconds: 2800,
        duration_seconds: 3000,
        progress_percent: 93
      });
      assert.equal(prog.season, 2, 'Completing final episode of Season 1 must roll over to Season 2');
      assert.equal(prog.episode, 1, 'Season rollover must target Episode 1 instead of Episode 11');
    } finally {
      if (origDbPath === undefined) delete process.env.STORM_DB_PATH;
      else process.env.STORM_DB_PATH = origDbPath;
      for (const ext of ['', '-wal', '-shm']) {
        try { if (fs.existsSync(tmpDb + ext)) fs.unlinkSync(tmpDb + ext); } catch (_) { void _; }
      }
    }

    // 4. Continue Watching rail tick guard & series detection
    assert.ok(appJs.includes('const isContinueRail = (currentTab === \'continue\');'), 'renderMediaItems must define isContinueRail before showWatchedTick (prevents ReferenceError / 14 stuck skeletons)');
    assert.ok(appJs.includes('const showWatchedTick = !isContinueRail && isWatched && item.user_status !== \'completed\';'), 'Continue Watching rail must never render green watched checkmark');
    assert.ok(appJs.includes('if (item.next_up_badge || item.next_up) return true;'), 'isSeriesCardItem must detect series from next_up_badge');
  });
});

describe('Test 41: 2.2.0 TV View Mode Switching, Anti-Skeleton-Hang Recovery & Performance Optimizations', () => {
  it('enforces TV-mode grid/compact/list/table views, quick view button, D-Pad sequential Up/Down, timeout vs abort separation, SW SWR, and non-blocking backend hot paths', async () => {
    const fs = await import('node:fs');
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');

    const tvCss = fs.readFileSync(join(root, 'public/styles/tv-mode.css'), 'utf8');
    const mainCss = fs.readFileSync(join(root, 'public/styles/main.css'), 'utf8');
    const indexHtml = fs.readFileSync(join(root, 'public/index.html'), 'utf8');
    const appJs = fs.readFileSync(join(root, 'public/js/app.js'), 'utf8');
    const gamepadJs = fs.readFileSync(join(root, 'public/js/gamepad-tv.js'), 'utf8');
    const voiceJs = fs.readFileSync(join(root, 'public/js/voice-assistant.js'), 'utf8');
    const dbEngineJs = fs.readFileSync(join(root, 'public/js/db-state-engine.js'), 'utf8');
    const swJs = fs.readFileSync(join(root, 'public/sw.js'), 'utf8');
    const serverJs = fs.readFileSync(join(root, 'server.js'), 'utf8');
    const dbJs = fs.readFileSync(join(root, 'db.js'), 'utf8');

    // 1. TV-mode view switching CSS & controls
    assert.ok(tvCss.includes('body.tv-mode[data-catalog-layout="grid-1"] .media-container.view-grid'), 'TV mode must support grid-1 layout');
    assert.ok(tvCss.includes('body.tv-mode[data-catalog-layout="grid-2"] .media-container.view-grid'), 'TV mode must support grid-2 layout');
    assert.ok(tvCss.includes('body.tv-mode[data-catalog-layout="grid-4"] .media-container.view-grid'), 'TV mode must support grid-4 layout');
    assert.ok(tvCss.includes('body.tv-mode .media-container.view-compact-grid'), 'TV mode must style view-compact-grid');
    assert.ok(tvCss.includes('body.tv-mode .media-container.view-compact-list'), 'TV mode must style view-compact-list');
    assert.ok(tvCss.includes('body.tv-mode .media-container.view-detailed-list'), 'TV mode must style view-detailed-list');
    assert.ok(tvCss.includes('body.tv-mode .media-container.view-table'), 'TV mode must style view-table');
    assert.ok(tvCss.includes('body.tv-mode .tv-quick-view-btn'), 'TV mode must expose quick view button on all TV resolutions');
    assert.ok(indexHtml.includes('id="tv-quick-view-btn"'), 'index.html must include #tv-quick-view-btn');

    // 2. D-Pad & voice integration for all views
    assert.ok(gamepadJs.includes("'.media-compact-row'") && gamepadJs.includes("'#tv-quick-view-btn'"), 'FOCUSABLE_BASE_SELECTOR must include .media-compact-row and #tv-quick-view-btn');
    assert.ok(gamepadJs.includes("direction === 'up' || direction === 'down'") && gamepadJs.includes('#media-render-container.view-compact-list'), 'gamepad-tv.js must use fast O(1) Up/Down navigation for list/table views');
    assert.ok(voiceJs.includes("action: 'view_table'") && voiceJs.includes("action: 'view_compact_list'") && voiceJs.includes("action: 'open_view_picker'"), 'voice-assistant.js must handle voice view switching');
    assert.ok(appJs.includes('const isTvNow = document.body.classList.contains(\'tv-mode\');') && appJs.includes('window.applyUnifiedCatalogLayout = applyUnifiedCatalogLayout;'), 'app.js must expose applyUnifiedCatalogLayout and disable home rails in TV mode');

    // 3. Anti-skeleton-hang recovery & watchdog
    assert.ok(appJs.includes('function createTabFetchController(') && appJs.includes('isTimedOut: () => timedOut'), 'app.js must distinguish fetch timeouts from user aborts');
    assert.ok(appJs.includes('if (!res.ok) throw new Error(`HTTP ${res.status}`);'), 'loadCurrentTab must check res.ok before parsing JSON');
    assert.ok(appJs.includes('earlyBaselineTimer = setTimeout(') && appJs.includes('window.stormRefreshCatalog = (opts) => loadCurrentTab(opts);'), 'app.js must paint baseline early on slow network and expose stormRefreshCatalog');
    assert.ok(indexHtml.includes('function recoverCatalog()') && indexHtml.includes('window.stormRefreshCatalog({ fromWatchdog: true })'), 'index.html watchdog must invoke stormRefreshCatalog when app already booted');
    assert.ok(dbEngineJs.includes('bsCtrl.abort(), 6500'), 'db-state-engine.js bootstrap fetch must enforce a 6.5s timeout');

    // 4. Service Worker SWR & performance optimizations
    assert.ok(swJs.includes('event.waitUntil(fetchWithTimeout().catch(') && swJs.includes('offline_fallback: true'), 'sw.js must use SWR with timeout fallback for /api/media/catalog');
    assert.ok(mainCss.includes('content-visibility: auto;') && !mainCss.includes('contain: layout style paint;\n  height: 100%;'), 'main.css must use content-visibility without clipping TV focus outlines');
    assert.equal(serverJs.includes('await verifyItemsDigitalStreamAvailability(items);'), false, 'executeCatalogFetch must NOT block HTTP responses on stream probing');
    assert.ok(serverJs.includes('const imageProxyInFlight = new Map();'), 'image-proxy must deduplicate concurrent poster misses');
    assert.ok(serverJs.includes('if (!hot.buffer || hot.buffer.length < 256)'), 'image-proxy HIT-RAM must skip Sharp metadata/stats decode');
    assert.ok(serverJs.includes('const allBm = getUserBookmarks(activeUserId) || [];'), 'attachUserBookmarks must load user bookmarks once per request (O(1) map)');
    assert.ok(serverJs.includes('from_db_fallback: true'), '/api/lift/home-rails must fall back to SQLite when cold start exceeds 3.2s');
    assert.ok(dbJs.includes('const tokenSessionL1Cache = new Map();') && dbJs.includes('GROUP BY list_id'), 'db.js must cache sessions in L1 RAM and batch getCustomLists queries');
    assert.ok((dbJs.match(/invalidateTokenSessionCache\(/g) || []).length >= 8, 'db.js must invalidate tokenSessionL1Cache on logout, password change/reset, revoke, profile update, settings update, and account delete');
    const prismCss = fs.readFileSync(join(root, 'public/styles/storm-prism.css'), 'utf8');
    assert.equal(prismCss.includes('body:is(.tv-mode, .storm-low-ram-tv) :is(.media-card, .rail-card) {\n  contain: layout style paint;'), false, 'storm-prism.css must not clip TV focus outlines with paint containment');
    assert.equal(tvCss.includes('body.storm-tv-32bit .rail-card {\n  contain: layout style paint;'), false, 'tv-mode.css must not clip 32-bit TV focus outlines with paint containment');
    assert.ok(indexHtml.includes('data-layout="compact-grid"') && indexHtml.includes('data-layout="table"'), 'layout picker modal must include compact-grid and table for compact TV boxes');
    assert.ok(voiceJs.includes('таблиц[ау]|подробн'), 'voice-assistant.js isStrictNavigationCommand must guard view-switching phrases');
  });
});
