/* ==========================================================================
   STORM MULTIMEDIA - UNIFIED STORM PRISM 5-PACK STATUS ICONS (LAW 61)
   100% volumetric multi-layer vector SVG iconography with --ico-* tokens.
   Zero SVG gradients, zero inline id attributes, full 5-pack live sync.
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

const STATUS_TO_ICON = {
  watching: 'play',
  planned: 'bookmark',
  completed: 'check-circle',
  favorite: 'heart',
  on_hold: 'pause',
  dropped: 'ban',
  wont_watch: 'minus',
  not_started: 'dot-idle'
};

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

function getActivePack() {
  try {
    if (typeof window !== 'undefined' && window.StormIcons && typeof window.StormIcons.getActiveIconPack === 'function') {
      return window.StormIcons.getActiveIconPack();
    }
    if (typeof document !== 'undefined') {
      const a = document.documentElement.getAttribute('data-hyp-icon-pack');
      if (a) return a;
    }
  } catch (_) { /* ignore */ void _; }
  return 'sculpted_toy_hd';
}

/**
 * Генерирует объемную иконку статуса в активном стиле STORM PRISM (5 комплектов)
 */
export function getStatusIconSvg(status, { size = 16, animated = true, className = '' } = {}) {
  const norm = normalizeStatus(status);
  const animClass = animated ? 'storm-status-anim' : '';
  const iconKey = STATUS_TO_ICON[norm] || 'dot-idle';
  const pk = getActivePack();
  const fullClass = `storm-ico storm-status-svg storm-status-${norm} si-pack-${pk} ${animClass} ${className}`.trim();

  if (typeof window !== 'undefined' && typeof window.stormIcon === 'function') {
    const out = window.stormIcon(iconKey, size, `storm-status-svg storm-status-${norm} ${animClass} ${className}`.trim(), pk);
    if (out && out.includes('<svg')) return out;
  }

  switch (norm) {
    case 'watching':
      return `<svg class="${fullClass}" data-storm-icon="play" data-storm-pack="${pk}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><rect x="2.5" y="3.5" width="19" height="17" rx="4.5" fill="var(--ico-cyan, #22d3ee)"/><path d="M12 3.5h5a4.5 4.5 0 0 1 4.5 4.5v8a4.5 4.5 0 0 1-4.5 4.5h-5v-17Z" fill="#0f172a" fill-opacity="0.2"/><path d="M4.5 7.5A2.5 2.5 0 0 1 7 5h10a2.5 2.5 0 0 1 2.5 2.5v2H4.5v-2Z" fill="#ffffff" fill-opacity="0.26"/><polygon class="storm-svg-play" points="9.5,7.8 17.2,12 9.5,16.2" fill="#ffffff"/></svg>`;
    case 'planned':
      return `<svg class="${fullClass}" data-storm-icon="bookmark" data-storm-pack="${pk}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path class="storm-svg-bookmark" d="M5.5 3.8A2 2 0 0 1 7.5 2h9a2 2 0 0 1 2 1.8V21l-6.5-4.2L5.5 21V3.8Z" fill="var(--ico-violet, #c084fc)"/><path d="M12 2h4.5a2 2 0 0 1 2 1.8V21L12 16.8V2Z" fill="#0f172a" fill-opacity="0.18"/><path d="M12 5.4l1.1 2.2 2.4.4-1.8 1.7.4 2.4-2.1-1.2-2.1 1.2.4-2.4-1.8-1.7 2.4-.4L12 5.4Z" fill="var(--ico-amber, #fbbf24)"/></svg>`;
    case 'completed':
      return `<svg class="${fullClass}" data-storm-icon="check-circle" data-storm-pack="${pk}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.6" fill="var(--ico-emerald, #34d399)"/><path d="M12 2.4a9.6 9.6 0 0 1 0 19.2Z" fill="#0f172a" fill-opacity="0.16"/><path class="storm-svg-check" d="M7.6 12.4l3 3 5.8-6.2" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'favorite':
      return `<svg class="${fullClass}" data-storm-icon="heart" data-storm-pack="${pk}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path class="storm-svg-heart" d="M12 20.6C7 17.2 2.5 13.6 2.5 8.8A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 9.5 2.2c0 4.8-4.5 8.4-9.5 11.8Z" fill="var(--ico-rose, #fb7185)"/><path d="M12 6.6a4.8 4.8 0 0 1 9.5 2.2c0 4.8-4.5 8.4-9.5 11.8V6.6Z" fill="#0f172a" fill-opacity="0.16"/><ellipse cx="7.8" cy="8.6" rx="2.1" ry="1.3" transform="rotate(-25 7.8 8.6)" fill="#ffffff" fill-opacity="0.58"/></svg>`;
    case 'on_hold':
      return `<svg class="${fullClass}" data-storm-icon="pause" data-storm-pack="${pk}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><rect x="2.5" y="3.5" width="19" height="17" rx="4.5" fill="var(--ico-amber, #fbbf24)"/><path d="M12 3.5h5a4.5 4.5 0 0 1 4.5 4.5v8a4.5 4.5 0 0 1-4.5 4.5h-5v-17Z" fill="var(--ico-orange, #fb923c)" fill-opacity="0.45"/><rect class="storm-svg-pause-bar" x="7.8" y="7.5" width="3.2" height="9" rx="1.2" fill="#ffffff"/><rect class="storm-svg-pause-bar" x="13" y="7.5" width="3.2" height="9" rx="1.2" fill="#ffffff"/></svg>`;
    case 'dropped':
      return `<svg class="${fullClass}" data-storm-icon="ban" data-storm-pack="${pk}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.6" fill="var(--ico-rose, #fb7185)"/><path d="M12 2.4a9.6 9.6 0 0 1 0 19.2Z" fill="#0f172a" fill-opacity="0.2"/><path class="storm-svg-cross" d="M8.5 8.5L15.5 15.5M15.5 8.5L8.5 15.5" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/></svg>`;
    case 'wont_watch':
    case 'not_started':
    default:
      return `<svg class="${fullClass}" data-storm-icon="dot-idle" data-storm-pack="${pk}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="var(--ico-indigo, #818cf8)" fill-opacity="0.24"/><circle cx="12" cy="12" r="5.2" fill="var(--ico-indigo, #818cf8)"/><circle cx="10.4" cy="10.4" r="1.5" fill="#ffffff" fill-opacity="0.5"/></svg>`;
  }
}
