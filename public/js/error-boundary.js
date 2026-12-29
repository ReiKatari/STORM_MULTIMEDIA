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
          : '<svg class="storm-ico" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M10.3 3.8 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0Z" fill="var(--ico-amber, #fbbf24)" fill-opacity="0.22" stroke="var(--ico-amber, #fbbf24)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><line x1="12" y1="9.5" x2="12" y2="14" stroke="var(--ico-orange, #fb923c)" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17.2" r="1" fill="var(--ico-rose, #fb7185)"/></svg>';
        const refreshSvg = typeof window.stormIcon === 'function'
          ? window.stormIcon('refresh', 14)
          : '<svg class="storm-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.7 9.7 0 0 0-6.7 2.7L3 8" stroke="var(--ico-indigo, #818cf8)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><polyline points="3 3 3 8 8 8" stroke="var(--ico-cyan, #22d3ee)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 12a9 9 0 0 0 9 9 9.7 9.7 0 0 0 6.7-2.7L21 16" stroke="var(--ico-sky, #38bdf8)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><polyline points="16 16 21 16 21 21" stroke="var(--ico-emerald, #34d399)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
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
