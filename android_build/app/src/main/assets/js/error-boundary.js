// =========================================================================
// STORM MULTIMEDIA 1.2.0 - FRONTEND GLOBAL ERROR BOUNDARY (Пункт 6.8)
// Изоляция сбоев отдельных виджетов без падения всего интерфейса
// =========================================================================

(function initStormErrorBoundary() {
  if (window.__STORM_ERROR_BOUNDARY_ACTIVE__) return;
  window.__STORM_ERROR_BOUNDARY_ACTIVE__ = true;

  const errorLogBuffer = [];

  function recordClientError(source, err) {
    const entry = {
      time: new Date().toISOString(),
      source,
      message: String(err?.message || err || 'Unknown Error'),
      stack: String(err?.stack || '').slice(0, 600)
    };
    errorLogBuffer.push(entry);
    if (errorLogBuffer.length > 50) errorLogBuffer.shift();
  }

  window.getStormClientErrorLogs = () => [...errorLogBuffer];

  window.withStormErrorBoundary = async function withStormErrorBoundary(containerEl, taskFn, fallbackTitle = 'Не удалось загрузить блок') {
    try {
      return await taskFn();
    } catch (err) {
      recordClientError(fallbackTitle, err);
      if (containerEl && containerEl instanceof HTMLElement) {
        const warnSvg = typeof window.stormIcon === 'function'
          ? window.stormIcon('warning', 16)
          : '<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="warning" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M12 2.8 21.6 19.8a1.4 1.4 0 0 1-1.2 2H3.6a1.4 1.4 0 0 1-1.2-2L12 2.8Z" fill="var(--ico-amber, #fbbf24)"/><path d="M12 2.8 21.6 19.8a1.4 1.4 0 0 1-1.2 2H12V2.8Z" fill="var(--ico-orange, #fb923c)" fill-opacity="0.42"/><rect x="10.7" y="8.8" width="2.6" height="6.2" rx="1.3" fill="#0f172a"/><circle cx="12" cy="17.8" r="1.4" fill="#0f172a"/></svg>';
        const refreshSvg = typeof window.stormIcon === 'function'
          ? window.stormIcon('refresh', 14)
          : '<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="refresh" data-storm-pack="sculpted_toy_hd" width="14" height="14" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="var(--ico-teal, #2dd4bf)" fill-opacity="0.22"/><path d="M5.6 10.6A6.8 6.8 0 0 1 17.6 7.4" stroke="var(--ico-emerald, #34d399)" stroke-width="2.5" stroke-linecap="round"/><path d="M15 7.4h3.5V3.9" stroke="var(--ico-emerald, #34d399)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M18.4 13.4A6.8 6.8 0 0 1 6.4 16.6" stroke="var(--ico-sky, #38bdf8)" stroke-width="2.5" stroke-linecap="round"/><path d="M9 16.6H5.5v3.5" stroke="var(--ico-sky, #38bdf8)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.1" fill="var(--ico-amber, #fbbf24)"/></svg>';
        containerEl.innerHTML = `
          <div class="storm-error-boundary-card" style="padding:18px 22px;margin:12px 0;border-radius:14px;background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.28);display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
            <div>
              <div style="font-weight:700;color:#f8fafc;font-size:14px;display:inline-flex;align-items:center;gap:7px;">${warnSvg} <span>${fallbackTitle}</span></div>
              <div style="color:#94a3b8;font-size:12px;margin-top:4px;">Модуль изолирован системой защиты STORM Error Boundary. Остальной интерфейс работает штатно.</div>
            </div>
            <button type="button" class="storm-btn storm-btn-secondary storm-retry-boundary-btn" style="padding:8px 14px;font-size:12px;border-radius:10px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;">
              ${refreshSvg} <span>Повторить</span>
            </button>
          </div>
        `;
        const btn = containerEl.querySelector('.storm-retry-boundary-btn');
        if (btn) {
          btn.addEventListener('click', () => {
            withStormErrorBoundary(containerEl, taskFn, fallbackTitle);
          });
        }
      }
      return null;
    }
  };

  window.addEventListener('error', (event) => {
    recordClientError('window.onerror', event?.error || event?.message);
  });

  window.addEventListener('unhandledrejection', (event) => {
    recordClientError('unhandledrejection', event?.reason);
  });
})();
