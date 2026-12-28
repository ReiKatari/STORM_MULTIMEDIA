/* ==========================================================================
   STORM MULTIMEDIA - СИСТЕМА АНИМИРОВАННЫХ ИКОНОК СТАТУСОВ
   Современные, насыщенные, векторные SVG-иконки с неоновыми градиентами
   ========================================================================== */

export const STATUS_LIST = [
  { id: 'planned', name: 'В планах', label: 'В планах', color: '#a855f7', glow: 'rgba(168, 85, 247, 0.6)' },
  { id: 'watching', name: 'Смотрю', label: 'Смотрю', color: '#00f0ff', glow: 'rgba(0, 240, 255, 0.6)' },
  { id: 'completed', name: 'Просмотрено', label: 'Просмотрено', color: '#10b981', glow: 'rgba(16, 185, 129, 0.6)' },
  { id: 'favorite', name: 'Любимое', label: 'Любимое', color: '#ff007f', glow: 'rgba(255, 0, 127, 0.6)' },
  { id: 'on_hold', name: 'Отложено', label: 'Отложено', color: '#f59e0b', glow: 'rgba(245, 158, 11, 0.6)' },
  { id: 'dropped', name: 'Заброшено', label: 'Заброшено', color: '#ef4444', glow: 'rgba(239, 68, 68, 0.6)' },
  { id: 'wont_watch', name: 'Не буду смотреть', label: 'Не буду смотреть', color: '#64748b', glow: 'rgba(100, 116, 139, 0.5)' }
];

export function normalizeStatus(status) {
  if (!status) return 'not_started';
  const s = String(status).toLowerCase().replace(/-/g, '_');
  if (s === 'plan') return 'planned';
  if (s === 'hold') return 'on_hold';
  if (s === 'watched') return 'completed';
  if (s === 'wontwatch' || s === 'abandoned') return 'wont_watch';
  return s;
}

export function getStatusLabel(status) {
  const norm = normalizeStatus(status);
  const labels = {
    planned: 'В планах',
    watching: 'Смотрю',
    completed: 'Просмотрено',
    favorite: 'Любимое',
    on_hold: 'Отложено',
    dropped: 'Заброшено',
    wont_watch: 'Не буду смотреть',
    not_started: 'Не начат'
  };
  return labels[norm] || 'Статус';
}

let iconUid = 0;

/**
 * Генерирует ультра-современную насыщенную анимированную SVG-иконку статуса
 */
export function getStatusIconSvg(status, { size = 16, animated = true, className = '' } = {}) {
  const norm = normalizeStatus(status);
  const animClass = animated ? 'storm-status-anim' : '';
  const fullClass = `storm-status-svg storm-status-${norm} ${animClass} ${className}`.trim();

  switch (norm) {
    case 'watching':
      return `<svg class="${fullClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle class="storm-svg-radar" cx="12" cy="12" r="9.5" stroke="var(--ico-cyan, #22d3ee)" stroke-width="1.8" stroke-opacity="0.65" /><circle cx="12" cy="12" r="8.5" fill="var(--ico-sky, #38bdf8)" fill-opacity="0.18" /><polygon class="storm-svg-play" points="10,7.8 17.2,12 10,16.2" fill="var(--ico-cyan, #22d3ee)" /></svg>`;

    case 'planned':
      return `<svg class="${fullClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path class="storm-svg-bookmark" d="M6 3C4.9 3 4 3.9 4 5V21L12 16.5L20 21V5C20 3.9 19.1 3 18 3H6Z" fill="var(--ico-violet, #c084fc)" /><path d="M9 8H15M9 11.2H13.5" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" /></svg>`;

    case 'completed':
      return `<svg class="${fullClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="10" fill="var(--ico-emerald, #34d399)" /><path class="storm-svg-check" d="M7.2 12.4L10.6 15.8L16.9 8.6" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>`;

    case 'favorite':
      return `<svg class="${fullClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path class="storm-svg-heart" d="M12 21.35L10.55 20.03C5.4 15.36 2 12.28 2 8.5C2 5.42 4.42 3 7.5 3C9.24 3 10.91 3.81 12 5.09C13.09 3.81 14.76 3 16.5 3C19.58 3 22 5.42 22 8.5C22 12.28 18.6 15.36 13.45 20.04L12 21.35Z" fill="var(--ico-rose, #fb7185)" /><circle cx="8.2" cy="8.2" r="1.4" fill="#ffffff" fill-opacity="0.45" /></svg>`;

    case 'on_hold':
      return `<svg class="${fullClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="9.5" fill="var(--ico-amber, #fbbf24)" fill-opacity="0.20" stroke="var(--ico-amber, #fbbf24)" stroke-width="2" /><rect class="storm-svg-pause-bar" x="8.8" y="8" width="2.4" height="8" rx="1.2" fill="var(--ico-amber, #fbbf24)" /><rect class="storm-svg-pause-bar" x="12.8" y="8" width="2.4" height="8" rx="1.2" fill="var(--ico-orange, #fb923c)" /></svg>`;

    case 'dropped':
      return `<svg class="${fullClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M7.86 2H16.14L22 7.86V16.14L16.14 22H7.86L2 16.14V7.86L7.86 2Z" fill="var(--ico-rose, #fb7185)" /><path class="storm-svg-cross" d="M9 9L15 15M15 9L9 15" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" /></svg>`;

    case 'wont_watch':
    case 'not_started':
    default:
      return `<svg class="${fullClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="9" stroke="var(--ico-indigo, #818cf8)" stroke-width="2" stroke-dasharray="3 3" /><circle cx="12" cy="12" r="3.5" fill="var(--ico-indigo, #818cf8)" /></svg>`;
  }
}
