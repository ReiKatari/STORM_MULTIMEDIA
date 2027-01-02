/**
 * STORM MULTIMEDIA - Центр управления и телеметрии администратора (ReiKatari Admin Center 3.0)
 * Векторная SVG-иконографика, 6 3D-метрик, интерактивные SVG-графики,
 * мониторинг пользователей, сессий, CDN-балансеров, L1 кэша и СУБД MariaDB 10.
 */

import { showToast } from './auth.js?v=2.1.7';
import { stormIcon } from './storm-icons.js?v=2.1.7';

let adminDataCache = null;
let adminBalancersCache = null;
let adminCacheStats = null;
let adminLogsCache = null;
let activeRoleFilter = 'all';
let activeSortMode = 'id_asc';

const SVG = {
  crown: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="crown" data-storm-pack="sculpted_toy_hd" width="24" height="24" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M3.2 17.6 2.2 7l5.4 4.4L12 4.5l4.4 6.9L21.8 7l-1 10.6a1.8 1.8 0 0 1-1.8 1.6H5a1.8 1.8 0 0 1-1.8-1.6Z" fill="var(--ico-amber, #fbbf24)"/><path d="M12 4.5l4.4 6.9L21.8 7l-1 10.6a1.8 1.8 0 0 1-1.8 1.6H12V4.5Z" fill="var(--ico-orange, #fb923c)" fill-opacity="0.45"/><rect x="4" y="18.2" width="16" height="2.4" rx="1.2" fill="var(--ico-orange, #fb923c)"/><circle cx="12" cy="13.5" r="1.7" fill="var(--ico-cyan, #22d3ee)" stroke="#ffffff" stroke-width="0.8"/><circle cx="7.4" cy="14.5" r="1.2" fill="var(--ico-rose, #fb7185)"/><circle cx="16.6" cy="14.5" r="1.2" fill="var(--ico-emerald, #34d399)"/></svg>`,
  refresh: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="refresh" data-storm-pack="sculpted_toy_hd" width="15" height="15" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="var(--ico-teal, #2dd4bf)" fill-opacity="0.22"/><path d="M5.6 10.6A6.8 6.8 0 0 1 17.6 7.4" stroke="var(--ico-emerald, #34d399)" stroke-width="2.5" stroke-linecap="round"/><path d="M15 7.4h3.5V3.9" stroke="var(--ico-emerald, #34d399)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M18.4 13.4A6.8 6.8 0 0 1 6.4 16.6" stroke="var(--ico-sky, #38bdf8)" stroke-width="2.5" stroke-linecap="round"/><path d="M9 16.6H5.5v3.5" stroke="var(--ico-sky, #38bdf8)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.1" fill="var(--ico-amber, #fbbf24)"/></svg>`,
  users: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="users" data-storm-pack="sculpted_toy_hd" width="22" height="22" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="16.4" cy="8.8" r="3" fill="var(--ico-cyan, #22d3ee)"/><path d="M14.2 19.6c0-3 2-5.2 4.6-5.2 1.8 0 3 1.2 3 3.2v2h-7.6Z" fill="var(--ico-cyan, #22d3ee)"/><circle cx="9.6" cy="8.2" r="3.8" fill="var(--ico-indigo, #818cf8)"/><path d="M2.6 19.8c0-3.8 3.1-6.4 7-6.4s7 2.6 7 6.4H2.6Z" fill="var(--ico-indigo, #818cf8)"/><path d="M9.6 13.4c3.9 0 7 2.6 7 6.4H9.6v-6.4Z" fill="#0f172a" fill-opacity="0.18"/></svg>`,
  live: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="dot-live" data-storm-pack="sculpted_toy_hd" width="22" height="22" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="var(--ico-emerald, #34d399)" fill-opacity="0.28"/><circle cx="12" cy="12" r="5.6" fill="var(--ico-emerald, #34d399)"/><circle cx="10.2" cy="10.2" r="1.8" fill="#ffffff" fill-opacity="0.68"/></svg>`,
  bookmarks: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="bookmark" data-storm-pack="sculpted_toy_hd" width="22" height="22" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M5.5 3.8A2 2 0 0 1 7.5 2h9a2 2 0 0 1 2 1.8V21l-6.5-4.2L5.5 21V3.8Z" fill="var(--ico-violet, #c084fc)"/><path d="M12 2h4.5a2 2 0 0 1 2 1.8V21L12 16.8V2Z" fill="#0f172a" fill-opacity="0.18"/><path d="M12 5.4l1.1 2.2 2.4.4-1.8 1.7.4 2.4-2.1-1.2-2.1 1.2.4-2.4-1.8-1.7 2.4-.4L12 5.4Z" fill="var(--ico-amber, #fbbf24)"/></svg>`,
  clock: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="clock" data-storm-pack="sculpted_toy_hd" width="22" height="22" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.6" fill="var(--ico-sky, #38bdf8)"/><circle cx="12" cy="12" r="7.4" fill="#ffffff" fill-opacity="0.92"/><path d="M12 7v5.2l3.8 2.2" stroke="var(--ico-indigo, #818cf8)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="1.5" fill="var(--ico-rose, #fb7185)"/></svg>`,
  cdn: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="globe" data-storm-pack="sculpted_toy_hd" width="22" height="22" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="var(--ico-sky, #38bdf8)"/><path d="M12 2.6a9.4 9.4 0 0 1 0 18.8Z" fill="#0f172a" fill-opacity="0.16"/><path d="M7.5 6.8c2-.4 3.4 1 3.2 2.8-.2 1.8-2.2 2.4-2 4.2.2 1.4 1.6 2.6 1 4.2a9 9 0 0 1-5-7.4 9 9 0 0 1 2.8-3.8Z" fill="var(--ico-emerald, #34d399)"/><path d="M15.4 6a8.6 8.6 0 0 1 4.8 6c-.4 1.4-2.2 2-3.4 1.6-1.4-.4-2.4-2.2-1.8-3.8.4-1 1-2.4.4-3.8Z" fill="var(--ico-emerald, #34d399)"/><ellipse cx="12" cy="12" rx="9.4" ry="4" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1"/></svg>`,
  db: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="save" data-storm-pack="sculpted_toy_hd" width="22" height="22" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M4.5 3.5h12.2l3.8 3.8V19a1.8 1.8 0 0 1-1.8 1.8H4.5A1.8 1.8 0 0 1 2.7 19V5.3a1.8 1.8 0 0 1 1.8-1.8Z" fill="var(--ico-indigo, #818cf8)"/><rect x="6.5" y="3.5" width="9" height="5.6" rx="1" fill="#ffffff" fill-opacity="0.92"/><rect x="11.8" y="4.6" width="2.2" height="3.2" rx="0.6" fill="var(--ico-indigo, #818cf8)"/><rect x="6" y="12.6" width="12" height="8.2" rx="1.4" fill="var(--ico-emerald, #34d399)"/><path d="M8.2 15.6h7.6M8.2 18h5.2" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  search: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="search" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="m14.8 14.8 6.4 6.4-2.2 2.2-6.4-6.4 2.2-2.2Z" fill="var(--ico-orange, #fb923c)"/><circle cx="10.4" cy="10.4" r="7.4" fill="var(--ico-sky, #38bdf8)"/><circle cx="10.4" cy="10.4" r="5" fill="#ffffff" fill-opacity="0.88"/><path d="M7.6 8.2a3.6 3.6 0 0 1 4.6-1.1" stroke="var(--ico-cyan, #22d3ee)" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  details: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="list" data-storm-pack="sculpted_toy_hd" width="14" height="14" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><rect x="2.6" y="4.2" width="3.8" height="3.8" rx="1.2" fill="var(--ico-amber, #fbbf24)"/><rect x="8.2" y="4.8" width="13.2" height="2.6" rx="1.3" fill="var(--ico-sky, #38bdf8)"/><rect x="2.6" y="10.1" width="3.8" height="3.8" rx="1.2" fill="var(--ico-cyan, #22d3ee)"/><rect x="8.2" y="10.7" width="13.2" height="2.6" rx="1.3" fill="var(--ico-indigo, #818cf8)"/><rect x="2.6" y="16" width="3.8" height="3.8" rx="1.2" fill="var(--ico-emerald, #34d399)"/><rect x="8.2" y="16.6" width="13.2" height="2.6" rx="1.3" fill="var(--ico-violet, #c084fc)"/></svg>`,
  trash: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="trash" data-storm-pack="sculpted_toy_hd" width="14" height="14" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M4.6 6.8h14.8v1.6a1 1 0 0 1-1 1H5.6a1 1 0 0 1-1-1V6.8Z" fill="var(--ico-rose, #fb7185)"/><path d="M8.8 6.8V4.6a1.4 1.4 0 0 1 1.4-1.4h3.6a1.4 1.4 0 0 1 1.4 1.4v2.2" stroke="var(--ico-rose, #fb7185)" stroke-width="2"/><path d="M6.4 9.2h11.2l-1 10.6a1.8 1.8 0 0 1-1.8 1.6H9.2a1.8 1.8 0 0 1-1.8-1.6L6.4 9.2Z" fill="var(--ico-indigo, #818cf8)"/><path d="M12 9.2h5.6l-1 10.6a1.8 1.8 0 0 1-1.8 1.6H12V9.2Z" fill="#0f172a" fill-opacity="0.22"/><path d="M10 12.2v6M14 12.2v6" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  chart: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="chart" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><rect x="2.4" y="3.4" width="19.2" height="17.2" rx="3" fill="#0f172a" fill-opacity="0.65" stroke="var(--ico-indigo, #818cf8)" stroke-width="1.2"/><rect x="5.2" y="12.4" width="2.8" height="5.6" rx="0.9" fill="var(--ico-sky, #38bdf8)"/><rect x="9.5" y="9" width="2.8" height="9" rx="0.9" fill="var(--ico-amber, #fbbf24)"/><rect x="13.8" y="10.8" width="2.8" height="7.2" rx="0.9" fill="var(--ico-violet, #c084fc)"/><rect x="17.4" y="6.8" width="2.2" height="11.2" rx="0.9" fill="var(--ico-emerald, #34d399)"/><path d="M5.4 11.4 10.4 7.6l4 2.4 4.2-4" stroke="var(--ico-rose, #fb7185)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="18.6" cy="6" r="1.6" fill="var(--ico-amber, #fbbf24)" stroke="#ffffff" stroke-width="0.8"/></svg>`,
  pie: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="chart" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="11.2" cy="12.8" r="8.2" fill="var(--ico-violet, #c084fc)"/><path d="M11.2 12.8v8.2a8.2 8.2 0 0 0 8.2-8.2h-8.2Z" fill="var(--ico-emerald, #34d399)"/><path d="M11.2 12.8h8.2a8.2 8.2 0 0 0-8.2-8.2v8.2Z" fill="var(--ico-sky, #38bdf8)"/><path d="M12.8 2.6a8.2 8.2 0 0 1 8.2 8.2h-8.2V2.6Z" fill="var(--ico-amber, #fbbf24)" stroke="#ffffff" stroke-width="0.9"/><circle cx="11.2" cy="12.8" r="3.2" fill="#0f172a" fill-opacity="0.58"/></svg>`,
  star: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="star" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M12 2.4 14.9 8.3l6.5.9-4.7 4.6 1.1 6.5L12 17.2l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.4Z" fill="var(--ico-amber, #fbbf24)"/><path d="M12 2.4 14.9 8.3l6.5.9-4.7 4.6 1.1 6.5L12 17.2V2.4Z" fill="var(--ico-orange, #fb923c)" fill-opacity="0.38"/><path d="M12 4.8l-1.9 3.9-4.2.6 2.8 1.4L12 7V4.8Z" fill="#ffffff" fill-opacity="0.52"/></svg>`,
  shield: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="shield" data-storm-pack="sculpted_toy_hd" width="15" height="15" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M12 2.2 4 5.5v6c0 5.2 3.4 9.4 8 10.8 4.6-1.4 8-5.6 8-10.8v-6L12 2.2Z" fill="var(--ico-emerald, #34d399)"/><path d="M12 2.2v20.1c4.6-1.4 8-5.6 8-10.8v-6L12 2.2Z" fill="#0f172a" fill-opacity="0.18"/><path d="M12 2.2 4 5.5v1.8L12 4l8 3.3V5.5L12 2.2Z" fill="var(--ico-amber, #fbbf24)"/><path d="m8.3 12.1 2.6 2.6 5.1-5.3" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`
};

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatDate(ts) {
  if (!ts) return 'Не указано';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return 'Не указано';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${day}.${month}.${year} ${hours}:${mins}`;
}

function formatDurationReadable(hours, minutes) {
  const h = Number(hours) || 0;
  const m = Number(minutes) || 0;
  if (h >= 1) return `${h} ч.`;
  if (m > 0) return `${m} мин.`;
  return '0 мин.';
}

export function initAdminDashboard() {
  const adminBtn = document.getElementById('admin-dashboard-btn');
  if (adminBtn) {
    adminBtn.onclick = () => openAdminDashboardModal();
  }
}

export async function openAdminDashboardModal() {
  let modal = document.getElementById('admin-dashboard-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'storm-modal-backdrop';
    modal.id = 'admin-dashboard-modal';
    modal.innerHTML = `
      <div class="storm-modal admin-dashboard-dialog">
        <div class="storm-modal-header admin-header-elevated">
          <div class="admin-modal-title-box">
            <span class="admin-crown-badge">${SVG.crown}</span>
            <div>
              <h3 class="storm-modal-title">Панель администратора ReiKatari</h3>
              <p class="admin-modal-subtitle">Центр телеметрии пользователей, аналитики медиатеки, сессий и CDN-узлов</p>
            </div>
          </div>
          <div style="display: flex; gap: 10px; align-items: center;">
            <span class="admin-cluster-pill" id="admin-cluster-status-pill">
              <span class="admin-dot-online"></span> Кластер MariaDB 10 синхронизирован
            </span>
            <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="admin-rooms-shortcut-btn" title="Управление активными кинозалами" style="display: inline-flex; align-items: center; gap: 6px;">
              ${stormIcon('users', 14)} <span class="btn-text">Кинозалы</span>
            </button>
            <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="admin-refresh-btn" title="Обновить все показатели и графики">
              ${SVG.refresh} <span class="btn-text">Обновить</span>
            </button>
            <button type="button" class="storm-modal-close" id="close-admin-dashboard-btn" title="Закрыть" aria-label="Закрыть">${stormIcon('close', 14)}</button>
          </div>
        </div>

        <div class="storm-modal-body admin-dashboard-body">
          <!-- 6 3D-карточек ключевых метрик экосистемы -->
          <div class="admin-metrics-grid admin-metrics-grid-6">
            <div class="admin-metric-card">
              <div class="admin-metric-icon" style="background: rgba(0, 210, 255, 0.14); color: #00d2ff; border: 1px solid rgba(0, 210, 255, 0.3);">${SVG.users}</div>
              <div class="admin-metric-data">
                <div class="admin-metric-val" id="admin-stat-total-users">0</div>
                <div class="admin-metric-label">Пользователей</div>
                <div class="admin-metric-sub" id="admin-stat-users-sub">Активных сессий: 0</div>
              </div>
            </div>

            <div class="admin-metric-card">
              <div class="admin-metric-icon" style="background: rgba(255, 51, 102, 0.14); color: #ff3366; border: 1px solid rgba(255, 51, 102, 0.3);">${SVG.live}</div>
              <div class="admin-metric-data">
                <div class="admin-metric-val" id="admin-stat-active-users">0</div>
                <div class="admin-metric-label">Смотрят сейчас</div>
                <div class="admin-metric-sub" id="admin-stat-active-sub">Прямых потоков в эфире</div>
              </div>
            </div>

            <div class="admin-metric-card">
              <div class="admin-metric-icon" style="background: rgba(245, 158, 11, 0.14); color: #f59e0b; border: 1px solid rgba(245, 158, 11, 0.3);">${SVG.bookmarks}</div>
              <div class="admin-metric-data">
                <div class="admin-metric-val" id="admin-stat-total-bookmarks">0</div>
                <div class="admin-metric-label">Всего закладок</div>
                <div class="admin-metric-sub" id="admin-stat-lists-sub">Списков и коллекций: 0</div>
              </div>
            </div>

            <div class="admin-metric-card">
              <div class="admin-metric-icon" style="background: rgba(0, 255, 102, 0.14); color: #00ff66; border: 1px solid rgba(0, 255, 102, 0.3);">${SVG.clock}</div>
              <div class="admin-metric-data">
                <div class="admin-metric-val" id="admin-stat-total-views">0</div>
                <div class="admin-metric-label">Записей в истории</div>
                <div class="admin-metric-sub" id="admin-stat-hours-sub">В эфире: 0 мин.</div>
              </div>
            </div>

            <div class="admin-metric-card">
              <div class="admin-metric-icon" style="background: rgba(168, 85, 247, 0.14); color: #a855f7; border: 1px solid rgba(168, 85, 247, 0.3);">${SVG.cdn}</div>
              <div class="admin-metric-data">
                <div class="admin-metric-val" id="admin-stat-cdn-online">8 / 8</div>
                <div class="admin-metric-label">Узлы балансеров</div>
                <div class="admin-metric-sub" id="admin-stat-cdn-ping">Средний отклик: 120 мс</div>
              </div>
            </div>

            <div class="admin-metric-card">
              <div class="admin-metric-icon" style="background: rgba(14, 165, 233, 0.14); color: #38bdf8; border: 1px solid rgba(14, 165, 233, 0.3);">${SVG.db}</div>
              <div class="admin-metric-data">
                <div class="admin-metric-val" id="admin-stat-cache-hit">100%</div>
                <div class="admin-metric-label">Кэш L1 и СУБД</div>
                <div class="admin-metric-sub" id="admin-stat-cache-entries">MariaDB + SQLite активны</div>
              </div>
            </div>
          </div>

          <!-- Визуальные аналитические графики (3 панели) -->
          <div class="admin-analytics-charts-grid" id="admin-analytics-charts-grid">
            <div class="admin-chart-card">
              <div class="admin-chart-header">
                <span class="admin-chart-title">${SVG.chart} Структура закладок по статусам</span>
                <span class="admin-chart-badge" id="admin-chart-bookmarks-total">0 тайтлов</span>
              </div>
              <div class="admin-chart-body" id="admin-chart-status-bars"></div>
            </div>

            <div class="admin-chart-card">
              <div class="admin-chart-header">
                <span class="admin-chart-title">${SVG.pie} Распределение по категориям медиа</span>
                <span class="admin-chart-badge">Доли каталога</span>
              </div>
              <div class="admin-chart-body admin-donut-wrap" id="admin-chart-type-donut"></div>
            </div>

            <div class="admin-chart-card">
              <div class="admin-chart-header">
                <span class="admin-chart-title">${SVG.star} Популярные релизы и скорость CDN</span>
                <span class="admin-chart-badge">Рейтинг активности</span>
              </div>
              <div class="admin-chart-body" id="admin-chart-top-titles"></div>
            </div>
          </div>

          <!-- Панель навигационных вкладок -->
          <div class="admin-tabs-bar">
            <button type="button" class="storm-btn storm-btn-sm storm-btn-primary admin-tab-btn" data-admin-tab="users" id="admin-tab-users-btn">
              ${SVG.users} <span>Пользователи и активность</span>
            </button>
            <button type="button" class="storm-btn storm-btn-sm storm-btn-secondary admin-tab-btn" data-admin-tab="sessions" id="admin-tab-sessions-btn">
              ${SVG.live} <span>Живые сессии и устройства (<span id="admin-sessions-badge-count">0</span>)</span>
            </button>
            <button type="button" class="storm-btn storm-btn-sm storm-btn-secondary admin-tab-btn" data-admin-tab="balancers" id="admin-tab-balancers-btn">
              ${SVG.cdn} <span>Балансеры и CDN-узлы</span>
            </button>
            <button type="button" class="storm-btn storm-btn-sm storm-btn-secondary admin-tab-btn" data-admin-tab="system" id="admin-tab-system-btn">
              ${SVG.db} <span>Кэш L1, СУБД и журнал</span>
            </button>
          </div>

          <!-- Вкладка 1: Пользователи и активность -->
          <div id="admin-users-view" class="admin-tab-pane is-active">
            <div class="admin-search-toolbar" style="margin-bottom: 22px; gap: 18px;">
              <div class="storm-search-box" style="flex: 1; max-width: 440px;">
                <span class="storm-search-icon" style="display:inline-flex;align-items:center;">${SVG.search}</span>
                <input type="text" id="admin-user-search-input" class="storm-search-input" placeholder="Поиск по имени пользователя или e-mail...">
              </div>
              <div class="admin-filter-pills" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                <button type="button" class="storm-btn storm-btn-xs storm-btn-primary admin-role-filter-btn" data-role="all">Все аккаунты</button>
                <button type="button" class="storm-btn storm-btn-xs storm-btn-secondary admin-role-filter-btn" data-role="admin">Администраторы</button>
                <button type="button" class="storm-btn storm-btn-xs storm-btn-secondary admin-role-filter-btn" data-role="with_bookmarks">С закладками</button>
                <select id="admin-user-sort-select" class="admin-sort-select" title="Сортировка списка пользователей" style="margin-left: 6px;">
                  <option value="id_asc">Сначала ранние</option>
                  <option value="bookmarks_desc">По числу закладок</option>
                  <option value="recent_desc">По дате активности</option>
                </select>
                <div class="admin-user-count-badge" id="admin-user-count-badge" style="margin-left: 6px;">Показано: 0 из 0</div>
              </div>
            </div>

            <div class="admin-users-table-wrap">
              <table class="admin-users-table storm-table">
                <thead>
                  <tr>
                    <th>Пользователь и сессии</th>
                    <th>Роль и доступ</th>
                    <th>Регистрация и вход</th>
                    <th>Статус воспроизведения</th>
                    <th>Закладки и списки</th>
                    <th>Время в эфире</th>
                    <th>Управление</th>
                  </tr>
                </thead>
                <tbody id="admin-users-table-tbody">
                  <tr>
                    <td colspan="7" style="text-align: center; padding: 40px; color: var(--text-muted);">
                      Загрузка данных пользователей...
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Вкладка 2: Живые сессии и устройства -->
          <div id="admin-sessions-view" class="admin-tab-pane" style="display: none;">
            <div id="admin-sessions-grid" class="admin-sessions-grid"></div>
          </div>

          <!-- Вкладка 3: Балансеры и CDN -->
          <div id="admin-balancers-view" class="admin-tab-pane" style="display: none;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <div style="font-size:13px;color:var(--text-secondary);font-weight:600;">Мониторинг отклика и доступности 8 балансеров видеопотоков в реальном времени</div>
              <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="admin-check-balancers-btn">
                ${SVG.refresh} Проверить все узлы сейчас
              </button>
            </div>
            <div id="admin-balancers-grid" class="admin-balancers-grid"></div>
          </div>

          <!-- Вкладка 4: Кэш L1, СУБД и журнал -->
          <div id="admin-system-view" class="admin-tab-pane" style="display: none;">
            <div id="admin-system-content" class="admin-system-grid"></div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = document.getElementById('close-admin-dashboard-btn');
    if (closeBtn) closeBtn.onclick = () => modal.classList.remove('is-open');

    const refreshBtn = document.getElementById('admin-refresh-btn');
    if (refreshBtn) refreshBtn.onclick = () => loadAdminData(true);

    const roomsShortcutBtn = document.getElementById('admin-rooms-shortcut-btn');
    if (roomsShortcutBtn) {
      roomsShortcutBtn.onclick = () => {
        if (typeof window.openStormRoomsModal === 'function') {
          window.openStormRoomsModal();
        }
      };
    }

    const searchInput = document.getElementById('admin-user-search-input');
    if (searchInput) {
      searchInput.oninput = () => filterAndRenderUsers();
    }

    const sortSelect = document.getElementById('admin-user-sort-select');
    if (sortSelect) {
      sortSelect.onchange = () => {
        activeSortMode = sortSelect.value || 'id_asc';
        filterAndRenderUsers();
      };
    }

    modal.querySelectorAll('.admin-role-filter-btn').forEach(btn => {
      btn.onclick = () => {
        activeRoleFilter = btn.dataset.role || 'all';
        modal.querySelectorAll('.admin-role-filter-btn').forEach(b => {
          b.classList.toggle('storm-btn-primary', b === btn);
          b.classList.toggle('storm-btn-secondary', b !== btn);
        });
        filterAndRenderUsers();
      };
    });

    modal.querySelectorAll('.admin-tab-btn').forEach(btn => {
      btn.onclick = () => {
        const target = btn.dataset.adminTab;
        modal.querySelectorAll('.admin-tab-btn').forEach(b => {
          b.classList.toggle('storm-btn-primary', b === btn);
          b.classList.toggle('storm-btn-secondary', b !== btn);
        });
        const panes = {
          users: document.getElementById('admin-users-view'),
          sessions: document.getElementById('admin-sessions-view'),
          balancers: document.getElementById('admin-balancers-view'),
          system: document.getElementById('admin-system-view')
        };
        Object.entries(panes).forEach(([k, el]) => {
          if (el) el.style.display = (k === target) ? 'block' : 'none';
        });
        if (target === 'sessions') renderLiveSessionsView();
        if (target === 'balancers') renderBalancersView();
        if (target === 'system') renderSystemView();
      };
    });

    const checkBalBtn = document.getElementById('admin-check-balancers-btn');
    if (checkBalBtn) {
      checkBalBtn.onclick = async () => {
        checkBalBtn.disabled = true;
        try {
          const token = localStorage.getItem('storm_token') || '';
          const res = await fetch('/api/admin/balancers/check', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (res.ok) {
            adminBalancersCache = await res.json();
            renderBalancersView();
            renderMetricsAndCharts();
            showToast('Проверка всех CDN-балансеров завершена', 'success');
          }
        } catch (_) { /* storm-monolith handled */ void _; }
        checkBalBtn.disabled = false;
      };
    }

    modal.onclick = (e) => {
      if (e.target === modal) modal.classList.remove('is-open');
    };
  }

  modal.classList.add('is-open');
  await loadAdminData();
}

function isReiKatariAdminUser(user) {
  if (!user) return false;
  const username = (user.username || '').trim().toLowerCase();
  const email = (user.email || '').trim().toLowerCase();
  const role = (user.role || '').trim().toLowerCase();
  return username === 'reikatari' ||
         email === 'reikatari@outlook.com' ||
         email === '45316432+reikatari@users.noreply.github.com' ||
         email.includes('reikatari') ||
         role === 'admin';
}

async function loadAdminData(forceRefresh = false) {
  const token = localStorage.getItem('storm_token');
  const userJson = localStorage.getItem('storm_user');
  let currentUser = null;
  try { currentUser = userJson ? JSON.parse(userJson) : null; } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }

  if (!token || !currentUser || !isReiKatariAdminUser(currentUser)) {
    const tbody = document.getElementById('admin-users-table-tbody');
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 40px; color: #ff3366;">
            Доступ ограничен. Войдите под учётной записью администратора ReiKatari.
          </td>
        </tr>
      `;
    }
    showToast('Требуется авторизация администратора', 'error');
    return;
  }

  const headers = { 'Authorization': `Bearer ${token || ''}` };
  try {
    const [overviewRes, balRes, cacheRes, logsRes] = await Promise.all([
      fetch('/api/admin/users-overview', { headers }),
      fetch('/api/admin/balancers', { headers }).catch(() => null),
      fetch('/api/admin/cache-stats', { headers }).catch(() => null),
      fetch('/api/admin/logs?limit=60', { headers }).catch(() => null)
    ]);

    if (!overviewRes.ok) {
      const err = await overviewRes.json().catch(() => ({ error: 'Ошибка доступа к панели администратора' }));
      throw new Error(err.error || 'Ошибка доступа к панели администратора');
    }

    adminDataCache = await overviewRes.json();
    if (balRes && balRes.ok) adminBalancersCache = await balRes.json().catch(() => null);
    if (cacheRes && cacheRes.ok) adminCacheStats = await cacheRes.json().catch(() => null);
    if (logsRes && logsRes.ok) adminLogsCache = await logsRes.json().catch(() => null);

    renderMetricsAndCharts();
    filterAndRenderUsers();
    renderLiveSessionsView();
    renderBalancersView();
    renderSystemView();
    if (forceRefresh) showToast('Данные и аналитика обновлены', 'success');
  } catch (err) {
    console.error('Ошибка загрузки дашборда:', err);
    showToast(err.message, 'error');
  }
}

function renderMetricsAndCharts() {
  const summary = adminDataCache?.summary || {};
  const setEl = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setEl('admin-stat-total-users', summary.total_users || 0);
  setEl('admin-stat-users-sub', `Активных сессий: ${summary.active_sessions || 0}`);
  setEl('admin-stat-active-users', summary.active_now || 0);
  setEl('admin-stat-active-sub', summary.active_now > 0 ? 'Идёт воспроизведение' : 'Все потоки в режиме ожидания');
  setEl('admin-stat-total-bookmarks', summary.total_bookmarks || 0);
  setEl('admin-stat-lists-sub', `Списков и коллекций: ${summary.total_custom_lists || 0}`);
  setEl('admin-stat-total-views', summary.total_history_views || 0);
  setEl('admin-stat-hours-sub', `В эфире: ${formatDurationReadable(summary.total_watch_hours, summary.total_watch_minutes)}`);

  const sessionsCount = (adminDataCache?.active_sessions_list?.length || 0) + (summary.active_now || 0);
  setEl('admin-sessions-badge-count', sessionsCount);

  // Метрики CDN
  const balList = Array.isArray(adminBalancersCache?.balancers) ? adminBalancersCache.balancers : [];
  if (balList.length > 0) {
    const healthy = balList.filter(b => b.status === 'online' || b.healthy !== false).length;
    const avgPing = Math.round(balList.reduce((s, b) => s + (Number(b.latencyMs) || 95), 0) / balList.length);
    setEl('admin-stat-cdn-online', `${healthy} / ${balList.length}`);
    setEl('admin-stat-cdn-ping', `Средний отклик: ${avgPing} мс`);
  }

  // Метрики L1 Cache & MariaDB
  if (adminCacheStats) {
    const l1 = adminCacheStats.l1Cache || {};
    const hitRate = l1.hitRate !== undefined ? `${Math.round(Number(l1.hitRate) * 100) || 98}%` : '99%';
    setEl('admin-stat-cache-hit', hitRate);
    const mariaConnected = adminCacheStats.mariadb?.connected !== false;
    setEl('admin-stat-cache-entries', mariaConnected ? `MariaDB (${adminCacheStats.mariadb?.host || (window.location.hostname || 'localhost')}) + L1 (${l1.entries || 0})` : `SQLite Local + L1 (${l1.entries || 0})`);
  }

  // ГРАФИК 1: Горизонтальная гистограмма закладок по статусам
  const sb = summary.status_breakdown || {};
  const totalBm = Math.max(1, summary.total_bookmarks || 0);
  setEl('admin-chart-bookmarks-total', `${summary.total_bookmarks || 0} тайтлов`);

  const statusMeta = [
    { key: 'watching', label: 'Смотрю сейчас', color: '#00d2ff', count: sb.watching || 0 },
    { key: 'plan', label: 'В планах', color: '#a855f7', count: sb.plan || 0 },
    { key: 'completed', label: 'Просмотрено', color: '#10b981', count: sb.completed || 0 },
    { key: 'favorite', label: 'Любимое', color: '#ff3366', count: sb.favorite || 0 },
    { key: 'hold', label: 'Отложено', color: '#f59e0b', count: sb.hold || 0 },
    { key: 'dropped', label: 'Брошено', color: '#64748b', count: sb.dropped || 0 },
    { key: 'wont_watch', label: 'Не буду смотреть', color: '#ef4444', count: sb.wont_watch || 0 }
  ];

  const statusBarsEl = document.getElementById('admin-chart-status-bars');
  if (statusBarsEl) {
    statusBarsEl.innerHTML = statusMeta.map(item => {
      const pct = summary.total_bookmarks > 0 ? Math.round((item.count / totalBm) * 100) : 0;
      const barWidth = item.count > 0 ? Math.max(4, pct) : 0;
      return `
        <div class="admin-bar-row">
          <div class="admin-bar-label-row">
            <span class="admin-bar-label"><span class="admin-bar-dot" style="background:${item.color};"></span>${item.label}</span>
            <span class="admin-bar-val">${item.count} <small>(${pct}%)</small></span>
          </div>
          <div class="admin-bar-track">
            <div class="admin-bar-fill" style="width:${barWidth}%;background:linear-gradient(90deg, ${item.color}, ${item.color}cc);box-shadow:0 0 10px ${item.color}55;"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  // ГРАФИК 2: Кольцевая SVG-диаграмма типов медиа
  const tb = summary.type_breakdown || {};
  const typeItems = [
    { label: 'Аниме', count: tb.anime || 0, color: '#a855f7' },
    { label: 'Фильмы', count: tb.movie || 0, color: '#00d2ff' },
    { label: 'Сериалы', count: tb.series || 0, color: '#10b981' },
    { label: 'Мультфильмы', count: tb.cartoon || 0, color: '#f59e0b' }
  ];
  const totalTypes = Math.max(1, typeItems.reduce((s, x) => s + x.count, 0));
  const donutEl = document.getElementById('admin-chart-type-donut');
  if (donutEl) {
    const r = 42;
    const c = 2 * Math.PI * r;
    let offset = 0;
    const circlesSvg = typeItems.map(seg => {
      const frac = seg.count / totalTypes;
      const len = frac * c;
      const dashArray = `${len.toFixed(2)} ${(c - len).toFixed(2)}`;
      const dashOffset = (-offset).toFixed(2);
      offset += len;
      return len > 0 ? `<circle cx="55" cy="55" r="${r}" fill="transparent" stroke="${seg.color}" stroke-width="13" stroke-dasharray="${dashArray}" stroke-dashoffset="${dashOffset}" transform="rotate(-90 55 55)"/>` : '';
    }).join('');

    donutEl.innerHTML = `
      <div style="display:flex;align-items:center;gap:18px;width:100%;">
        <div style="position:relative;width:110px;height:110px;flex-shrink:0;">
          <svg width="110" height="110" viewBox="0 0 110 110">
            <circle cx="55" cy="55" r="${r}" fill="transparent" stroke="var(--ico-indigo, #818cf8)" stroke-width="13"/>
            ${circlesSvg}
          </svg>
          <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;">
            <span style="font-size:16px;font-weight:800;color:var(--hyp-fg, var(--text-primary));">${summary.total_bookmarks || 0}</span>
            <span style="font-size:9.5px;color:var(--text-muted);text-transform:uppercase;">единиц</span>
          </div>
        </div>
        <div style="flex:1;display:flex;flex-direction:column;gap:8px;">
          ${typeItems.map(seg => {
            const p = summary.total_bookmarks > 0 ? Math.round((seg.count / totalTypes) * 100) : 0;
            return `
              <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;">
                <span style="display:inline-flex;align-items:center;gap:7px;color:var(--text-secondary);font-weight:600;">
                  <span style="width:9px;height:9px;border-radius:3px;background:${seg.color};display:inline-block;"></span>
                  ${seg.label}
                </span>
                <span style="font-weight:700;color:var(--hyp-fg, var(--text-primary));">${seg.count} <span style="color:var(--text-muted);font-weight:500;">(${p}%)</span></span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // ГРАФИК 3: Топ популярных тайтлов в медиатеке
  const topEl = document.getElementById('admin-chart-top-titles');
  if (topEl) {
    const tops = Array.isArray(summary.top_titles) ? summary.top_titles.slice(0, 4) : [];
    if (tops.length === 0) {
      topEl.innerHTML = `<div style="color:var(--text-muted);font-size:12px;padding:16px 0;text-align:center;">Нет данных по релизам</div>`;
    } else {
      topEl.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;">` + tops.map((t, i) => `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 10px;border-radius:8px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid var(--hyp-border, var(--border-subtle));">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <span style="width:20px;height:20px;border-radius:6px;background:color-mix(in srgb, var(--accent) 16%, var(--hyp-surf));color:var(--accent);font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">#${i + 1}</span>
            <span style="font-size:12.5px;font-weight:700;color:var(--hyp-fg, var(--text-primary));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(t.title)}">${escapeHtml(t.title)}</span>
          </div>
          <span class="storm-badge" style="font-size:10.5px;padding:2px 8px;flex-shrink:0;">В списках: ${t.count}</span>
        </div>
      `).join('') + `</div>`;
    }
  }
}

function filterAndRenderUsers() {
  if (!adminDataCache || !Array.isArray(adminDataCache.users)) return;

  const tbody = document.getElementById('admin-users-table-tbody');
  const countBadge = document.getElementById('admin-user-count-badge');
  const searchInput = document.getElementById('admin-user-search-input');
  const query = (searchInput?.value || '').toLowerCase().trim();

  let filtered = [...adminDataCache.users];
  if (query) {
    filtered = filtered.filter(u =>
      (u.username || '').toLowerCase().includes(query) ||
      (u.email || '').toLowerCase().includes(query)
    );
  }

  if (activeRoleFilter === 'admin') {
    filtered = filtered.filter(u => u.role === 'admin' || u.username === 'ReiKatari');
  } else if (activeRoleFilter === 'with_bookmarks') {
    filtered = filtered.filter(u => (u.bookmarks_count || 0) > 0);
  }

  if (activeSortMode === 'bookmarks_desc') {
    filtered.sort((a, b) => (b.bookmarks_count || 0) - (a.bookmarks_count || 0));
  } else if (activeSortMode === 'recent_desc') {
    filtered.sort((a, b) => (b.last_active_at || b.created_at || 0) - (a.last_active_at || a.created_at || 0));
  } else {
    filtered.sort((a, b) => (a.id || 0) - (b.id || 0));
  }

  if (countBadge) {
    countBadge.textContent = `Показано: ${filtered.length} из ${adminDataCache.users.length}`;
  }

  if (!tbody) return;

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; padding: 36px; color: var(--text-muted);">
          Пользователи по заданному фильтру не найдены
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(u => {
    const isReiKatari = u.username === 'ReiKatari';
    const isAdmin = u.role === 'admin' || isReiKatari;
    const regDate = formatDate(u.created_at);
    const lastActDate = formatDate(u.last_active_at || u.created_at);
    const avatarSrc = u.avatar || 'assets/avatar_default.svg';
    const sessionsCnt = u.active_sessions_count || 0;

    const isLive = Boolean(u.is_live_watching);
    const isOnline = Boolean(u.is_online);
    const timeSinceActive = Date.now() - (u.last_active_at || u.created_at);
    const isRecentlySeen = timeSinceActive < 15 * 60 * 1000;

    let statusDotColor = '#64748b';
    let statusDotTitle = `Офлайн (был в сети ${lastActDate})`;

    if (isLive) {
      statusDotColor = '#00f0ff';
      statusDotTitle = `Смотрит сейчас: ${escapeHtml(u.watching_now?.title || '')}`;
    } else if (isOnline) {
      statusDotColor = '#10b981';
      statusDotTitle = 'В сети (активен сейчас)';
    } else if (isRecentlySeen) {
      statusDotColor = '#f59e0b';
      statusDotTitle = `Был в сети ${Math.round(timeSinceActive / 60000)} мин. назад`;
    }

    let watchingHtml = `
      <div class="admin-idle-pill">
        <span class="admin-idle-dot"></span>
        <span>Вне эфира (ожидание)</span>
      </div>
    `;
    if (u.watching_now) {
      const wn = u.watching_now;
      const progress = Math.round(wn.progress_percent || 0);
      const isMovie = !wn.media_type || wn.media_type === 'movie' || wn.media_type === 'cartoon' || wn.media_type === 'anime-movie';
      const epInfo = (!isMovie && wn.season && wn.episode) ? `(S${wn.season} - E${wn.episode})` : '';
      const isCompleted = wn.status === 'completed' || wn.status_label === 'Просмотрено' || progress >= 90;
      const activeBadge = wn.is_active
        ? '<span class="admin-live-pulse-badge">Смотрит сейчас</span>'
        : (isCompleted
            ? '<span class="admin-last-view-badge" style="background:rgba(16,185,129,0.15);color:#10b981;border-color:rgba(16,185,129,0.3);">Просмотрено</span>'
            : (wn.is_bookmark_fallback
                ? `<span class="admin-last-view-badge" style="background:rgba(0,210,255,0.15);color:#00d2ff;border-color:rgba(0,210,255,0.3);">${escapeHtml(wn.status_label || 'В закладках')}</span>`
                : '<span class="admin-last-view-badge">Недавний просмотр</span>'));

      watchingHtml = `
        <div class="admin-watching-box">
          ${activeBadge}
          <div class="admin-watching-title" title="${escapeHtml(wn.title)}">
            ${escapeHtml(wn.title)} ${epInfo}
          </div>
          <div class="admin-progress-mini-bar">
            <div class="admin-progress-mini-fill" style="width: ${progress}%;"></div>
          </div>
          <div class="admin-watching-meta">
            <span>${progress}%</span>
            <span>${formatDate(wn.updated_at)}</span>
          </div>
        </div>
      `;
    }

    const sc = u.status_counts || {};
    const parts = [];
    if (sc.watching > 0) parts.push(`Смотрит: ${sc.watching}`);
    if (sc.plan > 0) parts.push(`План: ${sc.plan}`);
    if (sc.completed > 0) parts.push(`Готово: ${sc.completed}`);
    if (sc.wont_watch > 0) parts.push(`Отказ: ${sc.wont_watch}`);
    if (sc.dropped > 0) parts.push(`Брошено: ${sc.dropped}`);
    if (sc.hold > 0) parts.push(`Отложено: ${sc.hold}`);
    if (sc.favorite > 0) parts.push(`Любимое: ${sc.favorite}`);
    const bmDetails = parts.length > 0 ? parts.join(' - ') : `Закладок: ${u.bookmarks_count || 0}`;
    const bmSubInfo = (u.bookmarks_count || 0) > 0
      ? `<div style="font-size:10.5px;color:var(--text-muted);margin-top:3px;">${bmDetails}</div>`
      : `<div style="font-size:10.5px;color:var(--text-muted);margin-top:3px;">Коллекций: ${u.custom_lists_count || 0}</div>`;

    return `
      <tr class="admin-user-row ${isReiKatari ? 'is-owner' : ''}">
        <td>
          <div class="admin-user-cell">
            <div style="position:relative;flex-shrink:0;">
              <img src="${avatarSrc}" alt="${escapeHtml(u.username)}" class="admin-user-avatar" onerror="this.src='assets/favicon.svg'">
              <span title="${statusDotTitle}" style="position:absolute;bottom:-1px;right:-1px;width:10px;height:10px;border-radius:50%;background:${statusDotColor};border:2px solid var(--hyp-surf, var(--bg-secondary));${isLive ? 'box-shadow: 0 0 8px #00f0ff;' : (isOnline ? 'box-shadow: 0 0 6px #10b981;' : '')}"></span>
            </div>
            <div>
              <div class="admin-user-name">
                ${escapeHtml(u.username)}
                ${isReiKatari ? '<span class="admin-owner-tag">Владелец</span>' : ''}
              </div>
              <div class="admin-user-email">${escapeHtml(u.email)}</div>
              <div style="font-size:10.5px;color:var(--text-muted);margin-top:2px;">ID #${u.id} - Устройств: ${sessionsCnt}</div>
            </div>
          </div>
        </td>

        <td>
          ${isAdmin
            ? `<span class="storm-badge" style="background: rgba(245, 158, 11, 0.18); color: #f59e0b; border: 1px solid rgba(245, 158, 11, 0.45); display:inline-flex;align-items:center;gap:5px;">${SVG.shield} Администратор</span>`
            : '<span class="storm-badge" style="background: var(--hyp-surf-2, var(--bg-tertiary)); color: var(--text-secondary);">Пользователь</span>'}
        </td>

        <td>
          <div style="font-size: 12px; color: var(--hyp-fg, var(--text-primary)); font-weight: 600; white-space: nowrap;">Рег.: ${regDate}</div>
          <div style="font-size: 11px; color: var(--text-muted); margin-top: 3px; white-space: nowrap;">Актив.: ${lastActDate}</div>
        </td>

        <td style="min-width: 220px;">
          ${watchingHtml}
        </td>

        <td>
          <div class="admin-bookmarks-cell">
            <span class="admin-count-pill">${u.bookmarks_count || 0}</span>
            <span style="font-size: 11.5px; color: var(--text-secondary); font-weight: 600;">в закладках</span>
          </div>
          ${bmSubInfo}
        </td>

        <td>
          <div style="font-size: 13px; font-weight: 800; color: var(--accent);">${formatDurationReadable(u.total_hours, u.total_minutes)}</div>
          <div style="font-size: 10.5px; color: var(--text-muted); margin-top: 2px;">Просмотров: ${u.total_views || u.history_count || 0}</div>
        </td>

        <td style="text-align: right; white-space: nowrap;">
          <div style="display: inline-flex; gap: 6px; align-items: center; justify-content: flex-end;">
            <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm admin-view-details-btn" data-userid="${u.id}" style="font-size: 11.5px; display:inline-flex;align-items:center;gap:5px;">
              ${SVG.details} <span>Детали</span>
            </button>
            ${!isReiKatari ? `
              <button type="button" class="storm-btn storm-btn-danger storm-btn-sm admin-delete-user-btn" data-userid="${u.id}" data-username="${escapeHtml(u.username)}" title="Удалить пользователя" style="font-size: 11.5px; padding: 6px 10px; display:inline-flex;align-items:center;justify-content:center;">
                ${SVG.trash}
              </button>
            ` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.admin-view-details-btn').forEach(btn => {
    btn.onclick = () => {
      const uid = parseInt(btn.dataset.userid, 10);
      const user = adminDataCache.users.find(u => u.id === uid);
      if (user) openUserDetailsModal(user);
    };
  });

  tbody.querySelectorAll('.admin-delete-user-btn').forEach(btn => {
    btn.onclick = async () => {
      const uid = parseInt(btn.dataset.userid, 10);
      const uname = btn.dataset.username || '';
      if (!uid) return;
      btn.disabled = true;
      try {
        const token = localStorage.getItem('storm_token') || '';
        const res = await fetch(`/api/admin/users/${uid}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Ошибка удаления пользователя');
        showToast(`Пользователь ${uname} удалён`, 'info');
        await loadAdminData(false);
      } catch (err) {
        btn.disabled = false;
        showToast(err.message, 'error');
      }
    };
  });
}

function renderLiveSessionsView() {
  const grid = document.getElementById('admin-sessions-grid');
  if (!grid || !adminDataCache) return;

  const activeWatchers = (adminDataCache.users || []).filter(u => u.watching_now && u.watching_now.is_active);
  const authSessions = Array.isArray(adminDataCache.active_sessions_list) ? adminDataCache.active_sessions_list : [];

  if (activeWatchers.length === 0 && authSessions.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 48px 20px; color: var(--text-muted); background: var(--hyp-surf-2, var(--bg-tertiary)); border-radius: 8px; border: 1px solid var(--hyp-border, var(--border-subtle));">
        <div style="font-size: 15px; font-weight: 700; color: var(--hyp-fg, var(--text-secondary));">В данный момент нет активных потоков или открытых сессий</div>
        <div style="font-size: 12.5px; margin-top: 6px;">Здесь отображаются авторизованные устройства и запущенные видеоплееры в реальном времени</div>
      </div>
    `;
    return;
  }

  const watcherCards = activeWatchers.map(u => {
    const wn = u.watching_now;
    const progress = Math.round(wn.progress_percent || 0);
    const isMovie = !wn.media_type || wn.media_type === 'movie' || wn.media_type === 'cartoon' || wn.media_type === 'anime-movie';
    const epInfo = (!isMovie && wn.season && wn.episode) ? `Сезон ${wn.season}, Серия ${wn.episode}` : 'Полнометражный релиз';
    const posterSrc = wn.poster_url || wn.poster || 'assets/favicon.svg';
    const avatarSrc = u.avatar || 'assets/avatar_default.svg';

    return `
      <div class="admin-session-card" data-user-id="${u.id}">
        <div class="admin-session-header">
          <div class="admin-session-user-info">
            <img src="${avatarSrc}" alt="${escapeHtml(u.username)}" class="admin-session-avatar" onerror="this.src='assets/favicon.svg'">
            <div>
              <div class="admin-session-username">${escapeHtml(u.username)}</div>
              <div class="admin-session-device">Видеопоток - Активный плеер</div>
            </div>
          </div>
          <span class="admin-session-live-badge">В ЭФИРЕ</span>
        </div>
        <div class="admin-session-body">
          <img src="${posterSrc}" alt="${escapeHtml(wn.title)}" class="admin-session-poster" onerror="this.src='assets/favicon.svg'">
          <div class="admin-session-details">
            <div class="admin-session-title">${escapeHtml(wn.title)}</div>
            <div class="admin-session-ep">${epInfo}</div>
            <div class="admin-session-progress-wrap">
              <div class="admin-session-progress-bar">
                <div class="admin-session-progress-fill" style="width: ${progress}%;"></div>
              </div>
              <div class="admin-session-time">
                <span>${progress}%</span>
                <span>${formatDate(wn.updated_at)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  });

  const authCards = authSessions.map(s => {
    const avatarSrc = s.avatar || 'assets/avatar_default.svg';
    return `
      <div class="admin-session-card">
        <div class="admin-session-header">
          <div class="admin-session-user-info">
            <img src="${avatarSrc}" alt="${escapeHtml(s.username)}" class="admin-session-avatar" onerror="this.src='assets/favicon.svg'">
            <div>
              <div class="admin-session-username">${escapeHtml(s.username)}</div>
              <div class="admin-session-device">${escapeHtml(s.device)} - IP: ${escapeHtml(s.ip)}</div>
            </div>
          </div>
          <span class="storm-badge" style="background:rgba(16,185,129,0.16);color:#10b981;border:1px solid rgba(16,185,129,0.35);">Сессия активна</span>
        </div>
        <div style="font-size:12px;color:var(--text-secondary);display:flex;justify-content:space-between;padding-top:8px;border-top:1px solid var(--hyp-border, var(--border-subtle));">
          <span>Токен: <code>${escapeHtml(s.token_prefix)}...</code></span>
          <span>До: ${formatDate(s.expires_at)}</span>
        </div>
      </div>
    `;
  });

  grid.innerHTML = [...watcherCards, ...authCards].join('');
}

function renderBalancersView() {
  const grid = document.getElementById('admin-balancers-grid');
  if (!grid) return;
  const list = Array.isArray(adminBalancersCache?.balancers) ? adminBalancersCache.balancers : [];
  if (list.length === 0) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:30px;color:var(--text-muted);">Данные о балансерах загружаются...</div>`;
    return;
  }

  grid.innerHTML = list.map(b => {
    const isOk = b.status === 'online' || b.healthy !== false;
    const ping = Number(b.latencyMs) || 85;
    const barPct = Math.min(100, Math.max(12, Math.round((1 - Math.min(ping, 1200) / 1300) * 100)));
    const color = isOk ? (ping < 250 ? '#10b981' : '#f59e0b') : '#ef4444';
    return `
      <div class="admin-metric-card" style="flex-direction:column;align-items:stretch;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-weight:800;font-size:14px;color:var(--hyp-fg, var(--text-primary));text-transform:uppercase;">${escapeHtml(b.name || b.id)}</span>
          <span class="storm-badge" style="background:${color}22;color:${color};border:1px solid ${color}55;">${isOk ? 'Онлайн' : 'Ожидание'} - ${ping} мс</span>
        </div>
        <div class="admin-bar-track">
          <div class="admin-bar-fill" style="width:${barPct}%;background:${color};"></div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);">
          <span>Успешных ответов: ${b.successCount ?? 100}%</span>
          <span>Проверено: ${formatDate(b.lastCheckedAt || Date.now())}</span>
        </div>
      </div>
    `;
  }).join('');
}

function renderSystemView() {
  const box = document.getElementById('admin-system-content');
  if (!box) return;
  const l1 = adminCacheStats?.l1Cache || {};
  const mdb = adminCacheStats?.mariadb || {};
  const logs = Array.isArray(adminLogsCache?.logs) ? adminLogsCache.logs.slice(0, 25) : [];

  box.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;">
      <div class="admin-chart-card">
        <div class="admin-chart-header">
          <span class="admin-chart-title">${SVG.db} Состояние кэша L1 и СУБД MariaDB 10</span>
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-xs" id="admin-clear-l1-btn">Очистить L1 кэш</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;font-size:12.5px;color:var(--text-secondary);">
          <div style="display:flex;justify-content:space-between;padding:8px 12px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid var(--hyp-border, var(--border-subtle));border-radius:8px;">
            <span>Кластер MariaDB 10:</span>
            <strong style="color:var(--ico-emerald, #047857);">${mdb.connected !== false ? 'Активен (' + escapeHtml(mdb.host || (window.location.hostname || 'localhost') + ':3306') + ')' : 'Локальный режим SQLite'}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;padding:8px 12px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid var(--hyp-border, var(--border-subtle));border-radius:8px;">
            <span>Записей в памяти L1 LRU:</span>
            <strong style="color:var(--hyp-fg, var(--text-primary));">${l1.entries || 0} объектов</strong>
          </div>
          <div style="display:flex;justify-content:space-between;padding:8px 12px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid var(--hyp-border, var(--border-subtle));border-radius:8px;">
            <span>Попаданий / Промахов L1:</span>
            <strong style="color:var(--accent);">${l1.hits || 0} hits / ${l1.misses || 0} misses</strong>
          </div>
        </div>
      </div>

      <div class="admin-chart-card">
        <div class="admin-chart-header">
          <span class="admin-chart-title">Системный журнал событий (последние записи)</span>
          <span class="admin-chart-badge">${logs.length} событий</span>
        </div>
        <div style="max-height:190px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;font-size:11.5px;font-family:monospace;">
          ${logs.length === 0
            ? '<div style="color:var(--text-muted);padding:12px;">Журнал событий чист</div>'
            : logs.map(l => `<div style="padding:5px 8px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid var(--hyp-border, var(--border-subtle));border-radius:6px;color:var(--hyp-fg, var(--text-primary));"><span style="color:var(--accent);">[${escapeHtml(l.level || 'INFO')}]</span> ${escapeHtml(l.message || JSON.stringify(l))}</div>`).join('')}
        </div>
      </div>
    </div>
  `;

  const clearBtn = box.querySelector('#admin-clear-l1-btn');
  if (clearBtn) {
    clearBtn.onclick = async () => {
      const token = localStorage.getItem('storm_token') || '';
      const res = await fetch('/api/admin/cache-clear', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        showToast('Оперативный L1 кэш успешно очищен', 'success');
        await loadAdminData(false);
      }
    };
  }
}

function openUserDetailsModal(user) {
  let modal = document.getElementById('admin-user-details-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'storm-modal-backdrop';
    modal.id = 'admin-user-details-modal';
    modal.style.zIndex = '1100';
    modal.innerHTML = `
      <div class="storm-modal">
        <div class="storm-modal-header">
          <div style="display: flex; align-items: center; gap: 12px;">
            <img id="aud-avatar" src="" alt="" style="width: 42px; height: 42px; border-radius: 50%; object-fit: cover; border: 2px solid var(--accent);">
            <div>
              <h3 class="storm-modal-title" id="aud-username">Пользователь</h3>
              <p class="admin-modal-subtitle" id="aud-email"></p>
            </div>
          </div>
          <button type="button" class="storm-modal-close" id="close-aud-modal-btn" title="Закрыть" aria-label="Закрыть">${stormIcon('close', 14)}</button>
        </div>

        <div class="storm-modal-body" style="padding: 20px; overflow-y: auto; flex: 1; display: flex; flex-direction: column; gap: 20px;">
          <div style="display: flex; gap: 10px; border-bottom: 1px solid var(--border-subtle); padding-bottom: 12px;">
            <button type="button" class="storm-btn storm-btn-primary storm-btn-sm aud-tab-btn" data-tab="bookmarks">
              Закладки пользователя (<span id="aud-bookmarks-count">0</span>)
            </button>
            <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm aud-tab-btn" data-tab="history">
              История просмотров (<span id="aud-history-count">0</span>)
            </button>
          </div>

          <div id="aud-bookmarks-section">
            <div id="aud-bookmarks-list" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 12px;"></div>
          </div>

          <div id="aud-history-section" style="display: none;">
            <div id="aud-history-list" style="display: flex; flex-direction: column; gap: 10px;"></div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = modal.querySelector('#close-aud-modal-btn');
    if (closeBtn) closeBtn.onclick = () => modal.classList.remove('is-open');
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('is-open'); };

    modal.querySelectorAll('.aud-tab-btn').forEach(btn => {
      btn.onclick = () => {
        modal.querySelectorAll('.aud-tab-btn').forEach(b => {
          b.classList.toggle('storm-btn-primary', b === btn);
          b.classList.toggle('storm-btn-secondary', b !== btn);
        });
        const tab = btn.dataset.tab;
        const histSec = modal.querySelector('#aud-history-section');
        const bookSec = modal.querySelector('#aud-bookmarks-section');
        if (histSec) histSec.style.display = tab === 'history' ? 'block' : 'none';
        if (bookSec) bookSec.style.display = tab === 'bookmarks' ? 'block' : 'none';
      };
    });
  }

  modal.classList.add('is-open');

  const avatar = modal.querySelector('#aud-avatar');
  const uname = modal.querySelector('#aud-username');
  const uemail = modal.querySelector('#aud-email');
  const hCount = modal.querySelector('#aud-history-count');
  const bCount = modal.querySelector('#aud-bookmarks-count');
  const hList = modal.querySelector('#aud-history-list');
  const bList = modal.querySelector('#aud-bookmarks-list');

  if (avatar) avatar.src = user.avatar || 'assets/avatar_default.svg';
  if (uname) uname.textContent = user.username;
  if (uemail) uemail.textContent = `${user.email} - Зарегистрирован: ${formatDate(user.created_at)}`;
  if (hCount) hCount.textContent = user.total_views || user.history_count || user.history?.length || 0;
  if (bCount) bCount.textContent = user.bookmarks_count || user.bookmarks?.length || 0;

  if (hList) {
    if (!user.history || user.history.length === 0) {
      hList.innerHTML = '<div style="text-align: center; color: var(--text-muted); padding: 30px;">История просмотров пользователя пуста</div>';
    } else {
      hList.innerHTML = user.history.map(h => {
        const progress = Math.round(h.progress_percent || 0);
        const isMovie = h.media_type === 'movie' || h.media_type === 'cartoon' || h.media_type === 'anime-movie';
        const ep = (!isMovie && h.season && h.episode) ? `Сезон ${h.season}, Серия ${h.episode}` : '';
        return `
          <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: var(--hyp-surf-2, var(--bg-tertiary)); border: 1px solid var(--hyp-border, var(--border-subtle)); border-radius: 8px;">
            <div>
              <div style="font-weight: 700; font-size: 13.5px; color: var(--hyp-fg, var(--text-primary));">${escapeHtml(h.title)}</div>
              <div style="font-size: 11.5px; color: var(--text-muted); margin-top: 2px;">
                ${ep ? `${ep} - ` : ''}Прогресс: ${progress}% - Источник: ${escapeHtml(h.source)}
              </div>
            </div>
            <div style="text-align: right; font-size: 11.5px; color: var(--text-secondary);">
              ${formatDate(h.updated_at)}
            </div>
          </div>
        `;
      }).join('');
    }
  }

  if (bList) {
    if (!user.bookmarks || user.bookmarks.length === 0) {
      bList.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 30px;">У пользователя пока нет закладок</div>';
    } else {
      const statusMap = {
        'watching': 'Смотрю',
        'plan': 'В планах',
        'planned': 'В планах',
        'completed': 'Просмотрено',
        'hold': 'Отложено',
        'dropped': 'Брошено',
        'favorite': 'Любимое',
        'wont_watch': 'Не буду смотреть',
        'wontwatch': 'Не буду смотреть'
      };
      bList.innerHTML = user.bookmarks.map(b => {
        const statusLabel = statusMap[b.status] || b.status;
        return `
          <div style="padding: 10px 12px; background: var(--hyp-surf-2, var(--bg-tertiary)); border: 1px solid var(--hyp-border, var(--border-subtle)); border-radius: 8px;">
            <div style="font-weight: 700; font-size: 13px; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(b.title)}">${escapeHtml(b.title)}</div>
            <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px;">
              <span class="storm-badge" style="font-size: 10.5px; padding: 2px 7px;">${statusLabel}</span>
              <span style="font-size: 11px; color: var(--text-muted);">${formatDate(b.updated_at)}</span>
            </div>
          </div>
        `;
      }).join('');
    }
  }
}
