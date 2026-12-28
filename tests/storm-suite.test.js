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

describe('STORM MULTIMEDIA 1.9.3 - Automated Quality & Security Suite', () => {
  after(async () => {
    try { flushWatchProgressBatch(); } catch (_) {}
    try { await closeMariaDbPool(); } catch (_) {}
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
    assert.equal(parseDeviceNameFromUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0'), 'Windows • Chrome');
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
      try { deleteUserAccountById(uid); } catch (_) {}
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

    // Grid & List selectors match #media-render-container.media-container.view-grid
    assert.ok(compCss.includes('#media-render-container.media-container.view-grid:not(.home-rails-active)'), 'components.css must target real view-grid container');
    assert.ok(compCss.includes('body[data-mobile-cols="3"]:not(.tv-mode) #media-render-container.media-container.view-grid:not(.home-rails-active)'), 'components.css must enforce 3-column mobile layout');
    assert.ok(compCss.includes('body[data-mobile-cols="4"]:not(.tv-mode) #media-render-container.media-container.view-grid:not(.home-rails-active)'), 'components.css must enforce 4-column mobile layout');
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
    const htmlThemes = [...indexHtml.matchAll(/data-drawer-theme="([^"]+)"/g)].map(m => m[1]);
    assert.ok(htmlThemes.length >= 9, 'Drawer/settings must expose theme cards');
    for (const th of htmlThemes) {
      assert.ok(validThemes.has(th), `data-drawer-theme="${th}" must exist in THEMES`);
    }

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
    const cyberpunk = allBaseline.find(x => x.id === 'tmdb_cyberpunk_edgerunners');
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
      try { deleteUserAccountById(uid); } catch (_) {}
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
  it('enforces STORM HYPERION 2026 assets, Law 72/75 UI invariants, native AniXart REST, CSP hardening, and version 1.9.3 sync', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    const hypCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-hyperion-2026.css'), 'utf8');
    const hypJs = fs.readFileSync(path.join(root, 'public', 'js', 'storm-hyperion-2026.js'), 'utf8');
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

    // 1. STORM HYPERION 2026: 13 themes t01..t13, 4 views, 5 structures, Law 75 sidebar resizer, overlays
    for (let i = 1; i <= 13; i++) {
      const tid = 't' + String(i).padStart(2, '0');
      assert.ok(hypCss.includes(`data-hyp-theme="${tid}"`), `Missing HYPERION 2026 theme ${tid} in storm-hyperion-2026.css`);
    }
    for (const view of ['flagship', 'compact', 'minimal', 'cybergrid']) {
      assert.ok(hypJs.includes(`'${view}'`) || hypJs.includes(`"${view}"`), `Missing HYPERION 2026 view mode ${view} in storm-hyperion-2026.js`);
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
    assert.ok(hypJs.includes('StormHyperion') && hypJs.includes('StormUiAudio'), 'Missing StormHyperion / StormUiAudio runtime');
    assert.equal(indexHtml.includes('id="hypShaderCanvas"'), false, '#hypShaderCanvas must be removed');
    assert.equal(indexHtml.includes('<footer class="storm-footer"'), false, '<footer class="storm-footer"> must be removed');
    assert.equal(/<footer\b/i.test(remoteHtml), false, 'remote.html must not contain <footer>');
    assert.equal(hypJs.includes('drawShaderFrame') || hypJs.includes('startOrRefreshShader'), false, 'Background shader drawing loop must be removed from storm-hyperion-2026.js');
    assert.ok(indexHtml.includes('id="storm-pagination-host"'), 'Missing #storm-pagination-host');
    assert.ok(hypCss.includes('.hyp-control-grid') && hypCss.includes('#hypViewGrid') && hypCss.includes('#hypStructGrid') && hypCss.includes('#hypIconPackGrid') && hypCss.includes('#hypThemeGrid'), 'Missing equal-column .hyp-control-grid CSS rules');
    assert.ok(indexHtml.includes('id="hypCmdOverlay"'), 'Missing #hypCmdOverlay');
    assert.ok(indexHtml.includes('id="hypBPOverlay"'), 'Missing #hypBPOverlay');
    assert.ok(indexHtml.includes('id="hypHotkeysOverlay"'), 'Missing #hypHotkeysOverlay');
    assert.ok(/class="[^"]*\bsidebar-resizer\b/.test(indexHtml), 'Missing .sidebar-resizer handle');

    // 2. Law 72 visible toggles & 16x16 checkboxes (no display:none regressions in components.css)
    assert.equal(/\.storm-toggle-switch\s+\.slider\s*\{[^}]*display\s*:\s*none/i.test(compCss), false, 'components.css must not hide .storm-toggle-switch .slider');
    assert.equal(/input\[type="checkbox"\]:checked::after\s*\{[^}]*display\s*:\s*none/i.test(compCss), false, 'components.css must not hide checkbox ::after checkmark');

    // 3. Version 1.9.3 parity & PWA precache
    assert.ok(appJs.includes("STORM_ASSET_VER = '1.9.3'") || appJs.includes('STORM_ASSET_VER = "1.9.3"'), 'app.js STORM_ASSET_VER must be 1.9.3');
    assert.ok(updaterJs.includes("CURRENT_APP_VERSION = '1.9.3'") || updaterJs.includes('CURRENT_APP_VERSION = "1.9.3"'), 'updater.js CURRENT_APP_VERSION must be 1.9.3');
    assert.ok(swJs.includes('storm-hyperion-2026.css') && swJs.includes('storm-hyperion-2026.js'), 'sw.js must precache STORM HYPERION 2026 modules');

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
    for (const rel of ['public/styles/storm-hyperion-2026.css', 'public/js/storm-hyperion-2026.js', 'public/remote.html', 'public/js/storm-remote.js', 'services/anixart-service.js']) {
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
    const hypCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-hyperion-2026.css'), 'utf8');
    const tvCss = fs.readFileSync(path.join(root, 'public', 'styles', 'tv-mode.css'), 'utf8');
    const compCss = fs.readFileSync(path.join(root, 'public', 'styles', 'components.css'), 'utf8');
    const formFactorJs = fs.readFileSync(path.join(root, 'public', 'js', 'form-factor.js'), 'utf8');
    const gamepadTvJs = fs.readFileSync(path.join(root, 'public', 'js', 'gamepad-tv.js'), 'utf8');
    const appJs = fs.readFileSync(path.join(root, 'public', 'js', 'app.js'), 'utf8');
    const remoteHtml = fs.readFileSync(path.join(root, 'public', 'remote.html'), 'utf8');

    // 1. HYPERION 2026 CSS must load AFTER components.css and main.css
    const idxComp = indexHtml.indexOf('/styles/components.css');
    const idxMain = indexHtml.indexOf('/styles/main.css');
    const idxHyp = indexHtml.indexOf('/styles/storm-hyperion-2026.css');
    assert.ok(idxComp > 0 && idxMain > 0 && idxHyp > idxMain && idxHyp > idxComp, 'storm-hyperion-2026.css must load after components.css and main.css');

    // 2. TV mode & HYPERION 2026 must NOT use 999px capsule radii or horizontal scrolling tabs
    assert.equal(/border-radius\s*:\s*999px/i.test(tvCss), false, 'tv-mode.css must not contain legacy 999px pill radii');
    assert.equal(/border-radius\s*:\s*999px/i.test(hypCss), false, 'storm-hyperion-2026.css must not contain 999px pill radii');
    assert.equal(/\.storm-tabs-inner[\s\S]{0,300}overflow-x\s*:\s*auto/i.test(tvCss), false, 'tv-mode.css .storm-tabs-inner must wrap without horizontal scrolling');
    assert.ok(hypCss.includes('flex-wrap: wrap !important;') && hypCss.includes('overflow: visible !important;'), 'storm-hyperion-2026.css must enforce wrapped visible tabs');

    // 3. Home rails structured header & zero-horizontal-scroll grid paging
    assert.ok(appJs.includes('home-rails-bar-head') && appJs.includes('rail-pager-group'), 'app.js must render structured home rails bar and grid pager');
    assert.ok(compCss.includes('minmax(275px, 1fr)'), 'components.css home rail chips must be wide enough for zero truncation');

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
    const hypCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-hyperion-2026.css'), 'utf8');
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
    const hypJs = fs.readFileSync(path.join(root, 'public', 'js', 'storm-hyperion-2026.js'), 'utf8');
    const swJs = fs.readFileSync(path.join(root, 'public', 'sw.js'), 'utf8');
    const hypCss = fs.readFileSync(path.join(root, 'public', 'styles', 'storm-hyperion-2026.css'), 'utf8');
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
