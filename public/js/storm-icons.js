/* ==========================================================================
   STORM MULTIMEDIA - UNIFIED STORM PRISM 5.0.0 10-PACK CRISP ICON ENGINE
   100% multi-color volumetric vector SVG iconography using ONLY --ico-* tokens.
   Supports all 10 approved crisp unboxed STORM PRISM packs (0 blur, 0 tile):
     sculpted_toy_hd (default) | ultra_gloss_3d | jewel_enamel_chrome |
     hyper_vector_25d | studio_cel_vivid | anodized_neon_precision |
     crisp_optical_glass | vivid_porcelain_3d | premium_ink_vivid |
     luxe_electro_3d
   Zero SVG gradients, zero feGaussianBlur, zero inline id attributes.
   ========================================================================== */

const VIO = 'var(--ico-violet, #c084fc)';
const IND = 'var(--ico-indigo, #818cf8)';
const SKY = 'var(--ico-sky, #38bdf8)';
const CYN = 'var(--ico-cyan, #22d3ee)';
const TEL = 'var(--ico-teal, #2dd4bf)';
const EMR = 'var(--ico-emerald, #34d399)';
const LIM = 'var(--ico-lime, #a3e635)';
const AMB = 'var(--ico-amber, #fbbf24)';
const ORG = 'var(--ico-orange, #fb923c)';
const ROS = 'var(--ico-rose, #fb7185)';
const PNK = 'var(--ico-pink, #f472b6)';
const WHT = '#ffffff';
const INK = '#0f172a';
const S = 'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const S2 = 'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';

const APPROVED_PACK_IDS = [
  'sculpted_toy_hd',
  'ultra_gloss_3d',
  'jewel_enamel_chrome',
  'hyper_vector_25d',
  'studio_cel_vivid',
  'anodized_neon_precision',
  'crisp_optical_glass',
  'vivid_porcelain_3d',
  'premium_ink_vivid',
  'luxe_electro_3d'
];
const LEGACY_PACK_CLASSES = ['minimal', 'studio_3d', 'neo_enamel', 'vector_ink', 'duotone_pro'];

// Exact 1-to-1 delegation map to StormPrismIcons canonical 32-icon registry
const PRISM_KEY_MAP = {
  home: 'home',
  folder: 'folder',
  'folder-open': 'folder',
  layers: 'layers',
  chart: 'chart',
  shield: 'shield',
  gear: 'settings',
  search: 'search',
  play: 'play',
  lock: 'lock',
  palette: 'palette',
  music: 'music',
  tag: 'tags',
  package: 'archive',
  gamepad: 'emulator',
  globe: 'vpn',
  key: 'keys',
  bell: 'bell',
  trash: 'trash',
  refresh: 'sync',
  download: 'download',
  sparkle: 'sparkles',
  book: 'reader',
  rocket: 'launcher',
  scale: 'legal',
  magnet: 'torrent',
  save: 'database'
};

// Primary & accent --ico-* semantic pair for every key (used by minimal, neo_enamel, vector_ink, duotone_pro)
const ICON_COLORS = {
  home: [IND, AMB], film: [VIO, CYN], tv: [SKY, CYN], anime: [ROS, PNK],
  theater: [VIO, AMB], popcorn: [ROS, AMB], galaxy: [VIO, SKY], kid: [PNK, AMB],
  play: [PNK, AMB], pause: [AMB, ORG], 'play-pause': [EMR, AMB],
  'skip-next': [SKY, CYN], 'skip-prev': [SKY, CYN], rewind: [SKY, IND], forward: [SKY, IND],
  volume: [SKY, CYN], mute: [ROS, ORG], mic: [PNK, CYN], headphones: [IND, PNK],
  music: [PNK, CYN], sliders: [IND, CYN], pip: [SKY, EMR], expand: [CYN, IND],
  minimize: [IND, CYN], cast: [SKY, AMB], crown: [AMB, ORG], trophy: [AMB, ORG],
  star: [AMB, ORG], heart: [ROS, PNK], bookmark: [VIO, AMB], flame: [ORG, AMB],
  bolt: [AMB, ORG], sparkle: [PNK, AMB], gem: [CYN, SKY], rocket: [SKY, ORG],
  flag: [ROS, AMB], ticket: [AMB, PNK], shield: [EMR, AMB], lock: [IND, AMB],
  unlock: [EMR, AMB], key: [AMB, ORG], gear: [IND, AMB], chart: [SKY, EMR],
  palette: [AMB, ROS], power: [ROS, ORG], folder: [AMB, SKY], 'folder-open': [AMB, CYN],
  save: [IND, EMR], package: [ORG, AMB], download: [EMR, CYN], upload: [SKY, CYN],
  refresh: [TEL, SKY], copy: [SKY, IND], link: [CYN, IND], trash: [ROS, ORG],
  edit: [AMB, VIO], search: [SKY, ORG], clean: [CYN, AMB], scissors: [ROS, SKY],
  clock: [SKY, AMB], hourglass: [AMB, IND], calendar: [SKY, ROS], globe: [CYN, EMR],
  monitor: [SKY, IND], smartphone: [CYN, IND], gamepad: [VIO, CYN], radio: [ROS, CYN],
  magnet: [ROS, CYN], bell: [AMB, ORG], check: [EMR, TEL], 'check-circle': [EMR, CYN],
  close: [ROS, ORG], plus: [EMR, CYN], minus: [ROS, AMB], info: [SKY, CYN],
  warning: [AMB, ORG], ban: [ROS, ORG], 'thumbs-up': [EMR, CYN], 'thumbs-down': [ROS, ORG],
  scale: [EMR, AMB], camera: [IND, CYN], image: [SKY, EMR], moon: [IND, AMB],
  sun: [AMB, ORG], lightbulb: [AMB, ORG], eye: [SKY, VIO], droplet: [CYN, SKY],
  square: [IND, VIO], users: [IND, CYN], user: [SKY, IND], chat: [SKY, CYN],
  smile: [AMB, ORG], send: [CYN, SKY], 'paper-plane': [SKY, CYN], pin: [ROS, AMB],
  reply: [CYN, IND], quote: [VIO, SKY], brain: [PNK, VIO], compass: [SKY, ROS],
  book: [EMR, AMB], tag: [ORG, AMB], list: [SKY, CYN], 'list-ordered': [IND, AMB],
  grid: [VIO, CYN], layers: [VIO, EMR], dice: [PNK, AMB], ghost: [IND, CYN],
  sword: [SKY, AMB], target: [ROS, AMB], filter: [CYN, VIO],
  'chevron-left': [SKY, CYN], 'chevron-right': [SKY, CYN],
  'chevron-up': [SKY, CYN], 'chevron-down': [IND, CYN],
  'arrow-right': [CYN, SKY], 'arrow-down': [CYN, SKY],
  'dot-live': [EMR, LIM], 'dot-idle': [IND, SKY], 'dot-error': [ROS, ORG], 'dot-warn': [AMB, ORG]
};

function normPack(p) {
  const k = String(p || 'sculpted_toy_hd').trim();
  return APPROVED_PACK_IDS.indexOf(k) >= 0 ? k : 'sculpted_toy_hd';
}

export function getActiveIconPack() {
  try {
    if (typeof document !== 'undefined') {
      const attr = document.documentElement.getAttribute('data-hyp-icon-pack');
      if (attr) return normPack(attr);
    }
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('storm_hyp_icon_pack');
      if (stored) return normPack(stored);
    }
  } catch (_) { /* ignore storage access error */ void _; }
  return 'sculpted_toy_hd';
}

// Rich STORM MONOLITH studio_3d volumetric multi-layer vector artwork (0 gradients, 100% --ico-*)
const ICON_PATHS = {
  home:
    `<path d="M4.5 11.2 12 5l7.5 6.2V20a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20v-8.8Z" fill="${IND}"/><path d="M12 5l7.5 6.2V20a1.5 1.5 0 0 1-1.5 1.5H12V5Z" fill="${INK}" fill-opacity="0.22"/><path d="M16 4.5h2.6v4.4L16 6.8V4.5Z" fill="${ORG}"/><path d="M2.2 11.4 12 3.2l9.8 8.2-1.5 1.8L12 6.3 3.7 13.2l-1.5-1.8Z" fill="${AMB}"/><path d="M12 3.2l9.8 8.2-1.5 1.8L12 6.3V3.2Z" fill="${ORG}" fill-opacity="0.55"/><path d="M9.3 14.5a2.7 2.7 0 0 1 5.4 0v7H9.3v-7Z" fill="${AMB}"/><circle cx="12" cy="9.4" r="1.6" fill="${SKY}" stroke="${WHT}" stroke-width="0.9"/>`,
  film:
    `<rect x="2.2" y="4" width="19.6" height="16" rx="3" fill="${VIO}"/><rect x="12" y="4" width="9.8" height="16" rx="2.8" fill="${INK}" fill-opacity="0.2"/><rect x="6.8" y="5.6" width="10.4" height="12.8" rx="1.6" fill="${INK}" fill-opacity="0.48"/><rect x="6.8" y="5.6" width="10.4" height="2.4" rx="1" fill="${WHT}" fill-opacity="0.22"/><path d="M9.8 9.2 15.2 12l-5.4 2.8V9.2Z" fill="${AMB}"/><rect x="3.5" y="6.2" width="2" height="2.6" rx="0.6" fill="${WHT}" fill-opacity="0.82"/><rect x="3.5" y="10.7" width="2" height="2.6" rx="0.6" fill="${CYN}"/><rect x="3.5" y="15.2" width="2" height="2.6" rx="0.6" fill="${WHT}" fill-opacity="0.82"/><rect x="18.5" y="6.2" width="2" height="2.6" rx="0.6" fill="${WHT}" fill-opacity="0.82"/><rect x="18.5" y="10.7" width="2" height="2.6" rx="0.6" fill="${CYN}"/><rect x="18.5" y="15.2" width="2" height="2.6" rx="0.6" fill="${WHT}" fill-opacity="0.82"/>`,
  tv:
    `<path d="M8.5 3 12 6.8 15.5 3" stroke="${CYN}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><rect x="2.2" y="6.2" width="19.6" height="13.8" rx="3" fill="${SKY}"/><path d="M12 6.2h6.8a3 3 0 0 1 3 3v7.8a3 3 0 0 1-3 3H12V6.2Z" fill="${INK}" fill-opacity="0.18"/><rect x="4" y="8" width="16" height="9.2" rx="1.8" fill="${INK}" fill-opacity="0.52"/><path d="M4.6 8.6h9l-4.2 8.2H4.6V8.6Z" fill="${WHT}" fill-opacity="0.14"/><polygon points="10.4,10.2 15.2,12.6 10.4,15" fill="${CYN}"/><rect x="7.5" y="20.6" width="9" height="1.8" rx="0.9" fill="${IND}"/>`,
  anime:
    `<path d="M3 6.5h18v2.2H3V6.5Z" fill="${ROS}"/><path d="M5.5 10.5h13v2H5.5v-2Z" fill="${PNK}"/><rect x="6.5" y="6.5" width="2.2" height="14.5" rx="1" fill="${ROS}"/><rect x="15.3" y="6.5" width="2.2" height="14.5" rx="1" fill="${ROS}"/><path d="M12 3.2c-4.4 0-8.2 1.2-9.5 3.3h19c-1.3-2.1-5.1-3.3-9.5-3.3Z" fill="${ORG}"/><rect x="10.9" y="6.5" width="2.2" height="4.8" rx="0.8" fill="${AMB}"/><circle cx="12" cy="16.8" r="2.2" fill="${AMB}" stroke="${WHT}" stroke-width="0.9"/>`,
  theater:
    `<path d="M2.5 5.5c2.6-.9 5.5-.9 8.2 0v6.2c0 3.4-2.2 6.2-4.1 6.8-1.9-.6-4.1-3.4-4.1-6.8V5.5Z" fill="${VIO}"/><path d="M13.3 6.8c2.6-.9 5.5-.9 8.2 0V13c0 3.4-2.2 6.2-4.1 6.8-1.9-.6-4.1-3.4-4.1-6.8V6.8Z" fill="${AMB}"/><path d="M4.8 9.2h1.6M8.2 9.2h1" stroke="${WHT}" stroke-width="1.4" stroke-linecap="round"/><path d="M4.9 13.6c1-1 2.4-1 3.4 0" stroke="${WHT}" stroke-width="1.5" stroke-linecap="round"/><path d="M15.6 10.6h1.4M18.6 10.6h1.1" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/><path d="M15.6 14.2c1.1 1.3 2.5 1.3 3.6 0" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`,
  popcorn:
    `<circle cx="8" cy="7.5" r="2.7" fill="${AMB}"/><circle cx="12" cy="5.8" r="3" fill="${WHT}" fill-opacity="0.94"/><circle cx="16" cy="7.5" r="2.7" fill="${AMB}"/><circle cx="10.2" cy="8.2" r="2.2" fill="${WHT}" fill-opacity="0.88"/><circle cx="13.8" cy="8.2" r="2.2" fill="${AMB}"/><path d="M5.2 9.6h13.6l-1.7 11.2a1.4 1.4 0 0 1-1.4 1.2H8.3a1.4 1.4 0 0 1-1.4-1.2L5.2 9.6Z" fill="${ROS}"/><path d="M9.6 9.6h2.2v12.4H9.4l.2-12.4Z" fill="${WHT}" fill-opacity="0.9"/><path d="M14.2 9.6h2.1L15 22h-1.6l.8-12.4Z" fill="${WHT}" fill-opacity="0.9"/><path d="M5.2 9.6h13.6v2H5.2v-2Z" fill="${INK}" fill-opacity="0.16"/>`,
  galaxy:
    `<circle cx="12" cy="12" r="5.6" fill="${VIO}"/><path d="M12 6.4a5.6 5.6 0 0 1 0 11.2Z" fill="${INK}" fill-opacity="0.22"/><ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(-22 12 12)" stroke="${SKY}" stroke-width="2.2"/><ellipse cx="12" cy="12" rx="9.4" ry="3.2" transform="rotate(-22 12 12)" stroke="${CYN}" stroke-width="0.9" stroke-opacity="0.7"/><circle cx="10.2" cy="10.2" r="1.4" fill="${WHT}" fill-opacity="0.6"/><circle cx="19" cy="5.2" r="1.5" fill="${AMB}"/><circle cx="4.8" cy="18.2" r="1.2" fill="${PNK}"/>`,
  kid:
    `<circle cx="12" cy="13.5" r="7.2" fill="${PNK}"/><path d="M12 6.3a7.2 7.2 0 0 1 0 14.4Z" fill="${INK}" fill-opacity="0.14"/><circle cx="12" cy="5.8" r="2.2" fill="${AMB}"/><ellipse cx="9.2" cy="12.8" rx="1.2" ry="1.4" fill="${INK}"/><ellipse cx="14.8" cy="12.8" rx="1.2" ry="1.4" fill="${INK}"/><circle cx="8.8" cy="12.3" r="0.45" fill="${WHT}"/><circle cx="14.4" cy="12.3" r="0.45" fill="${WHT}"/><path d="M9 16c1.6 1.8 4.4 1.8 6 0" stroke="${WHT}" stroke-width="1.8" stroke-linecap="round"/><circle cx="7.2" cy="15.2" r="1.1" fill="${ROS}"/><circle cx="16.8" cy="15.2" r="1.1" fill="${ROS}"/>`,
  play:
    `<rect x="2.5" y="3.5" width="19" height="17" rx="4.5" fill="${PNK}"/><path d="M12 3.5h5a4.5 4.5 0 0 1 4.5 4.5v8a4.5 4.5 0 0 1-4.5 4.5h-5v-17Z" fill="${INK}" fill-opacity="0.2"/><path d="M4.5 7.5A2.5 2.5 0 0 1 7 5h10a2.5 2.5 0 0 1 2.5 2.5v2H4.5v-2Z" fill="${WHT}" fill-opacity="0.26"/><path d="M9.4 7.8 17.2 12 9.4 16.2V7.8Z" fill="${AMB}"/><path d="M9.4 7.8 17.2 12H9.4V7.8Z" fill="${WHT}" fill-opacity="0.58"/>`,
  pause:
    `<rect x="2.5" y="3.5" width="19" height="17" rx="4.5" fill="${AMB}"/><path d="M12 3.5h5a4.5 4.5 0 0 1 4.5 4.5v8a4.5 4.5 0 0 1-4.5 4.5h-5v-17Z" fill="${ORG}" fill-opacity="0.45"/><path d="M4.5 7.5A2.5 2.5 0 0 1 7 5h10a2.5 2.5 0 0 1 2.5 2.5v2H4.5v-2Z" fill="${WHT}" fill-opacity="0.28"/><rect x="7.8" y="7.5" width="3.2" height="9" rx="1.2" fill="${WHT}"/><rect x="13" y="7.5" width="3.2" height="9" rx="1.2" fill="${WHT}"/>`,
  'play-pause':
    `<rect x="2" y="4" width="20" height="16" rx="4" fill="${EMR}"/><path d="M12 4h6a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-6V4Z" fill="${INK}" fill-opacity="0.2"/><polygon points="5.5,8 12,12 5.5,16" fill="${WHT}"/><rect x="13.4" y="8" width="2.2" height="8" rx="0.9" fill="${AMB}"/><rect x="16.8" y="8" width="2.2" height="8" rx="0.9" fill="${AMB}"/>`,
  'skip-next':
    `<rect x="2.2" y="3.8" width="19.6" height="16.4" rx="4.2" fill="${SKY}"/><path d="M12 3.8h5.6a4.2 4.2 0 0 1 4.2 4.2v8a4.2 4.2 0 0 1-4.2 4.2H12V3.8Z" fill="${INK}" fill-opacity="0.18"/><polygon points="6.2,7.8 13.8,12 6.2,16.2" fill="${WHT}"/><rect x="15.2" y="7.8" width="2.8" height="8.4" rx="1.1" fill="${AMB}"/>`,
  'skip-prev':
    `<rect x="2.2" y="3.8" width="19.6" height="16.4" rx="4.2" fill="${SKY}"/><path d="M12 3.8h5.6a4.2 4.2 0 0 1 4.2 4.2v8a4.2 4.2 0 0 1-4.2 4.2H12V3.8Z" fill="${INK}" fill-opacity="0.18"/><rect x="6" y="7.8" width="2.8" height="8.4" rx="1.1" fill="${AMB}"/><polygon points="17.8,7.8 10.2,12 17.8,16.2" fill="${WHT}"/>`,
  rewind:
    `<circle cx="12" cy="12" r="9.5" fill="${IND}"/><path d="M12 2.5a9.5 9.5 0 0 1 0 19Z" fill="${INK}" fill-opacity="0.18"/><polygon points="12.2,8 6.4,12 12.2,16" fill="${WHT}"/><polygon points="17.4,8 11.6,12 17.4,16" fill="${CYN}"/>`,
  forward:
    `<circle cx="12" cy="12" r="9.5" fill="${IND}"/><path d="M12 2.5a9.5 9.5 0 0 1 0 19Z" fill="${INK}" fill-opacity="0.18"/><polygon points="6.6,8 12.4,12 6.6,16" fill="${CYN}"/><polygon points="11.8,8 17.6,12 11.8,16" fill="${WHT}"/>`,
  volume:
    `<path d="M3 9h4l5.2-4.6v15.2L7 15H3a1.5 1.5 0 0 1-1.5-1.5v-3A1.5 1.5 0 0 1 3 9Z" fill="${SKY}"/><path d="M7 9l5.2-4.6V12H7V9Z" fill="${WHT}" fill-opacity="0.28"/><path d="M15.4 8.6a4.8 4.8 0 0 1 0 6.8" stroke="${CYN}" stroke-width="2.2" stroke-linecap="round"/><path d="M18.4 5.8a8.6 8.6 0 0 1 0 12.4" stroke="${EMR}" stroke-width="2.2" stroke-linecap="round"/>`,
  mute:
    `<path d="M3 9h4l5.2-4.6v15.2L7 15H3a1.5 1.5 0 0 1-1.5-1.5v-3A1.5 1.5 0 0 1 3 9Z" fill="${IND}"/><circle cx="17.8" cy="12" r="4.6" fill="${ROS}"/><path d="M16 10.2l3.6 3.6M19.6 10.2L16 13.8" stroke="${WHT}" stroke-width="2" stroke-linecap="round"/>`,
  mic:
    `<rect x="8.2" y="2.5" width="7.6" height="12" rx="3.8" fill="${PNK}"/><path d="M12 2.5a3.8 3.8 0 0 1 3.8 3.8v4.4a3.8 3.8 0 0 1-3.8 3.8V2.5Z" fill="${INK}" fill-opacity="0.2"/><rect x="9.6" y="4.5" width="2.2" height="6.2" rx="1.1" fill="${WHT}" fill-opacity="0.45"/><path d="M5.5 11.2a6.5 6.5 0 0 0 13 0" stroke="${CYN}" stroke-width="2.2" stroke-linecap="round"/><path d="M12 17.7v3.6M8.5 21.3h7" stroke="${SKY}" stroke-width="2.2" stroke-linecap="round"/>`,
  headphones:
    `<path d="M4.2 13.5V12a7.8 7.8 0 0 1 15.6 0v1.5" stroke="${IND}" stroke-width="2.8" stroke-linecap="round"/><rect x="2.6" y="12.2" width="4.8" height="7.6" rx="2.2" fill="${PNK}"/><rect x="16.6" y="12.2" width="4.8" height="7.6" rx="2.2" fill="${CYN}"/><rect x="3.8" y="13.8" width="1.5" height="3.2" rx="0.7" fill="${WHT}" fill-opacity="0.55"/><rect x="17.8" y="13.8" width="1.5" height="3.2" rx="0.7" fill="${WHT}" fill-opacity="0.55"/>`,
  music:
    `<path d="M5 13.2V11a7 7 0 0 1 14 0v2.2" stroke="${CYN}" stroke-width="2.4" stroke-linecap="round"/><rect x="3.2" y="12.4" width="4" height="6.8" rx="1.6" fill="${PNK}"/><rect x="16.8" y="12.4" width="4" height="6.8" rx="1.6" fill="${PNK}"/><rect x="9.4" y="13" width="2" height="5.5" rx="1" fill="${AMB}"/><rect x="12.6" y="10.2" width="2" height="8.3" rx="1" fill="${EMR}"/>`,
  sliders:
    `<rect x="2.5" y="3.2" width="19" height="17.6" rx="3.4" fill="${INK}" fill-opacity="0.55" stroke="${IND}" stroke-width="1.2"/><path d="M6.8 6.5v11M12 6.5v11M17.2 6.5v11" stroke="${SKY}" stroke-width="2" stroke-linecap="round"/><circle cx="6.8" cy="14" r="2.5" fill="${AMB}" stroke="${WHT}" stroke-width="0.9"/><circle cx="12" cy="9.4" r="2.5" fill="${PNK}" stroke="${WHT}" stroke-width="0.9"/><circle cx="17.2" cy="13.2" r="2.5" fill="${EMR}" stroke="${WHT}" stroke-width="0.9"/>`,
  pip:
    `<rect x="2.2" y="4" width="19.6" height="16" rx="3" fill="${IND}"/><rect x="4" y="6" width="16" height="12" rx="1.8" fill="${INK}" fill-opacity="0.45"/><rect x="11.2" y="10.8" width="8.6" height="6.8" rx="1.6" fill="${CYN}" stroke="${WHT}" stroke-width="1"/><path d="M6 8.2l3.8 3.6M9.8 8.8v3h-3" stroke="${AMB}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  expand:
    `<rect x="2.5" y="2.5" width="19" height="19" rx="4" fill="${INK}" fill-opacity="0.45" stroke="${IND}" stroke-width="1.3"/><path d="M6 10V6h4M18 10V6h-4M6 14v4h4M18 14v4h-4" stroke="${CYN}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><rect x="9.6" y="9.6" width="4.8" height="4.8" rx="1.2" fill="${AMB}"/>`,
  minimize:
    `<rect x="2.5" y="2.5" width="19" height="19" rx="4" fill="${INK}" fill-opacity="0.45" stroke="${IND}" stroke-width="1.3"/><path d="M9.5 5.5v4h-4M14.5 5.5v4h4M9.5 18.5v-4h-4M14.5 18.5v-4h4" stroke="${SKY}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2" fill="${AMB}"/>`,
  cast:
    `<rect x="2.2" y="4.2" width="19.6" height="15.6" rx="3" fill="${SKY}"/><path d="M12 4.2h6.8a3 3 0 0 1 3 3v9.6a3 3 0 0 1-3 3H12V4.2Z" fill="${INK}" fill-opacity="0.18"/><rect x="4" y="6" width="16" height="12" rx="1.8" fill="${INK}" fill-opacity="0.5"/><path d="M4.2 15.2a3.2 3.2 0 0 1 3.2 3.2" stroke="${AMB}" stroke-width="2.1" stroke-linecap="round"/><path d="M4.2 11.4a7 7 0 0 1 7 7" stroke="${CYN}" stroke-width="2.1" stroke-linecap="round"/><circle cx="4.8" cy="17.8" r="1.3" fill="${EMR}"/>`,
  crown:
    `<path d="M3.2 17.6 2.2 7l5.4 4.4L12 4.5l4.4 6.9L21.8 7l-1 10.6a1.8 1.8 0 0 1-1.8 1.6H5a1.8 1.8 0 0 1-1.8-1.6Z" fill="${AMB}"/><path d="M12 4.5l4.4 6.9L21.8 7l-1 10.6a1.8 1.8 0 0 1-1.8 1.6H12V4.5Z" fill="${ORG}" fill-opacity="0.45"/><rect x="4" y="18.2" width="16" height="2.4" rx="1.2" fill="${ORG}"/><circle cx="12" cy="13.5" r="1.7" fill="${CYN}" stroke="${WHT}" stroke-width="0.8"/><circle cx="7.4" cy="14.5" r="1.2" fill="${ROS}"/><circle cx="16.6" cy="14.5" r="1.2" fill="${EMR}"/>`,
  trophy:
    `<path d="M6.2 5.2H3.5v2.6a3.5 3.5 0 0 0 3.2 3.5M17.8 5.2h2.7v2.6a3.5 3.5 0 0 1-3.2 3.5" stroke="${ORG}" stroke-width="2" stroke-linecap="round"/><path d="M6.5 3.5h11v6.2a5.5 5.5 0 0 1-11 0V3.5Z" fill="${AMB}"/><path d="M12 3.5h5.5v6.2a5.5 5.5 0 0 1-5.5 5.5V3.5Z" fill="${ORG}" fill-opacity="0.42"/><rect x="8.2" y="4.8" width="2.2" height="5.2" rx="1.1" fill="${WHT}" fill-opacity="0.5"/><rect x="10.4" y="14.8" width="3.2" height="3.6" fill="${ORG}"/><rect x="7" y="18.2" width="10" height="2.8" rx="1.2" fill="${AMB}"/>`,
  star:
    `<path d="M12 2.4 14.9 8.3l6.5.9-4.7 4.6 1.1 6.5L12 17.2l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.4Z" fill="${AMB}"/><path d="M12 2.4 14.9 8.3l6.5.9-4.7 4.6 1.1 6.5L12 17.2V2.4Z" fill="${ORG}" fill-opacity="0.38"/><path d="M12 4.8l-1.9 3.9-4.2.6 2.8 1.4L12 7V4.8Z" fill="${WHT}" fill-opacity="0.52"/>`,
  heart:
    `<path d="M12 20.6C7 17.2 2.5 13.6 2.5 8.8A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 9.5 2.2c0 4.8-4.5 8.4-9.5 11.8Z" fill="${ROS}"/><path d="M12 6.6a4.8 4.8 0 0 1 9.5 2.2c0 4.8-4.5 8.4-9.5 11.8V6.6Z" fill="${INK}" fill-opacity="0.16"/><ellipse cx="7.8" cy="8.6" rx="2.1" ry="1.3" transform="rotate(-25 7.8 8.6)" fill="${WHT}" fill-opacity="0.58"/>`,
  bookmark:
    `<path d="M5.5 3.8A2 2 0 0 1 7.5 2h9a2 2 0 0 1 2 1.8V21l-6.5-4.2L5.5 21V3.8Z" fill="${VIO}"/><path d="M12 2h4.5a2 2 0 0 1 2 1.8V21L12 16.8V2Z" fill="${INK}" fill-opacity="0.18"/><path d="M12 5.4l1.1 2.2 2.4.4-1.8 1.7.4 2.4-2.1-1.2-2.1 1.2.4-2.4-1.8-1.7 2.4-.4L12 5.4Z" fill="${AMB}"/>`,
  flame:
    `<path d="M12.4 2.2c.6 3.5 5.4 5.8 5.4 11.4a6.4 6.4 0 0 1-12.8 0c0-2.6 1.4-5.2 3-6.6-.1 1.8 1 3 2 3.2-1-3.2 1-5.8 2.4-8Z" fill="${ORG}"/><path d="M12 10.6c1.5 1.8 3.2 3.2 3.2 5.6a3.4 3.4 0 0 1-6.8 0c0-1.9 1.4-3.7 3.6-5.6Z" fill="${AMB}"/><circle cx="11.6" cy="17.2" r="1.5" fill="${WHT}" fill-opacity="0.72"/>`,
  bolt:
    `<path d="M13.6 2 4.2 13.4h6.4L9.2 22l10.6-12h-6.4L13.6 2Z" fill="${AMB}"/><path d="M13.6 2l-.2 8h6.4L9.2 22l1.4-8.6" fill="${ORG}" fill-opacity="0.48"/><path d="M12.2 4.8 6.8 12h3.4l2-7.2Z" fill="${WHT}" fill-opacity="0.52"/>`,
  sparkle:
    `<path d="M11 2.8 13.3 9l6.2 2.3-6.2 2.3L11 19.8 8.7 13.6 2.5 11.3 8.7 9 11 2.8Z" fill="${PNK}"/><path d="M11 2.8 13.3 9l6.2 2.3L11 11.3V2.8Z" fill="${AMB}" fill-opacity="0.78"/><path d="M18.2 14.8l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1 1-2.4Z" fill="${CYN}"/><circle cx="11" cy="11.3" r="1.7" fill="${WHT}" fill-opacity="0.88"/>`,
  gem:
    `<polygon points="6,3.5 18,3.5 21.8,9 12,21 2.2,9" fill="${CYN}"/><polygon points="12,3.5 18,3.5 21.8,9 12,21" fill="${SKY}" fill-opacity="0.55"/><polygon points="6,3.5 18,3.5 15.2,9 8.8,9" fill="${WHT}" fill-opacity="0.42"/><polygon points="8.8,9 15.2,9 12,21" fill="${WHT}" fill-opacity="0.22"/><path d="M2.2 9h19.6" stroke="${WHT}" stroke-opacity="0.5" stroke-width="0.9"/>`,
  rocket:
    `<path d="M15 3.8c3.2-.2 5.4.8 5.4 5.4-1.6 3.1-4.3 5.8-7.4 7.4L7.4 11c1.6-3.1 4.3-5.8 7.6-7.2Z" fill="${SKY}"/><path d="M15 3.8c3.2-.2 5.4.8 5.4 5.4l-5.4 1.8V3.8Z" fill="${WHT}" fill-opacity="0.32"/><circle cx="14.5" cy="9.6" r="2.1" fill="${IND}" stroke="${WHT}" stroke-width="1"/><path d="M7.4 11 4 11.6l2.8 2.8.6-3.4Zm5.6 5.6-.6 3.4-2.8-2.8 3.4-.6Z" fill="${ROS}"/><path d="M7 16.8c-2 .5-3 1.7-3.2 3.8 2.1-.2 3.3-1.2 3.8-3.2L7 16.8Z" fill="${AMB}"/>`,
  flag:
    `<rect x="4.5" y="2.5" width="2.4" height="19" rx="1.2" fill="${IND}"/><path d="M6.9 4h12.8l-2.6 4.8 2.6 4.8H6.9V4Z" fill="${ROS}"/><path d="M6.9 4h12.8l-2.6 4.8H6.9V4Z" fill="${WHT}" fill-opacity="0.2"/><rect x="8.8" y="6.2" width="6" height="1.5" rx="0.7" fill="${AMB}"/>`,
  ticket:
    `<path d="M2.5 7.5A2 2 0 0 1 4.5 5.5h15a2 2 0 0 1 2 2V10a2 2 0 0 0 0 4v2.5a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V14a2 2 0 0 0 0-4V7.5Z" fill="${AMB}"/><path d="M14.5 5.5h5a2 2 0 0 1 2 2V10a2 2 0 0 0 0 4v2.5a2 2 0 0 1-2 2h-5v-13Z" fill="${ORG}" fill-opacity="0.45"/><path d="M14.5 6.8v10.4" stroke="${WHT}" stroke-width="1.3" stroke-dasharray="2 2"/><path d="M8.6 9.5l.8 1.7 1.8.3-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.3.8-1.7Z" fill="${WHT}"/>`,
  shield:
    `<path d="M12 2.2 4 5.5v6c0 5.2 3.4 9.4 8 10.8 4.6-1.4 8-5.6 8-10.8v-6L12 2.2Z" fill="${EMR}"/><path d="M12 2.2v20.1c4.6-1.4 8-5.6 8-10.8v-6L12 2.2Z" fill="${INK}" fill-opacity="0.18"/><path d="M12 2.2 4 5.5v1.8L12 4l8 3.3V5.5L12 2.2Z" fill="${AMB}"/><path d="m8.3 12.1 2.6 2.6 5.1-5.3" stroke="${WHT}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  lock:
    `<path d="M7.8 10.5V7.8a4.2 4.2 0 1 1 8.4 0v2.7" stroke="${AMB}" stroke-width="2.6" stroke-linecap="round"/><rect x="4.4" y="10" width="15.2" height="11.2" rx="2.8" fill="${IND}"/><path d="M12 10h4.8a2.8 2.8 0 0 1 2.8 2.8v5.6a2.8 2.8 0 0 1-2.8 2.8H12V10Z" fill="${INK}" fill-opacity="0.2"/><rect x="4.4" y="10" width="15.2" height="2.4" rx="1.2" fill="${WHT}" fill-opacity="0.28"/><circle cx="12" cy="14.8" r="1.8" fill="${AMB}"/><path d="M12 16.2v2.4" stroke="${AMB}" stroke-width="1.9" stroke-linecap="round"/>`,
  unlock:
    `<path d="M7.8 10.5V7.6a4.2 4.2 0 0 1 8.2-1.1" stroke="${AMB}" stroke-width="2.6" stroke-linecap="round"/><rect x="4.4" y="10" width="15.2" height="11.2" rx="2.8" fill="${EMR}"/><path d="M12 10h4.8a2.8 2.8 0 0 1 2.8 2.8v5.6a2.8 2.8 0 0 1-2.8 2.8H12V10Z" fill="${INK}" fill-opacity="0.18"/><rect x="4.4" y="10" width="15.2" height="2.4" rx="1.2" fill="${WHT}" fill-opacity="0.28"/><circle cx="12" cy="14.8" r="1.8" fill="${WHT}"/><path d="M12 16.2v2.4" stroke="${WHT}" stroke-width="1.9" stroke-linecap="round"/>`,
  key:
    `<circle cx="8" cy="12" r="5" fill="${AMB}"/><path d="M8 7a5 5 0 0 1 0 10V7Z" fill="${ORG}" fill-opacity="0.35"/><circle cx="8" cy="12" r="1.9" fill="${INK}" fill-opacity="0.55"/><rect x="12.2" y="10.4" width="9.2" height="3.2" rx="1.3" fill="${AMB}"/><rect x="16" y="13" width="2.2" height="3.2" rx="0.8" fill="${ORG}"/><rect x="19" y="13" width="2.2" height="2.4" rx="0.8" fill="${ORG}"/>`,
  gear:
    `<path d="M10.2 2.4h3.6l.6 2.5a7.2 7.2 0 0 1 1.8.8l2.2-1.3 2.5 2.5-1.3 2.2c.3.6.6 1.2.8 1.8l2.5.6v3.6l-2.5.6a7.2 7.2 0 0 1-.8 1.8l1.3 2.2-2.5 2.5-2.2-1.3a7.2 7.2 0 0 1-1.8.8l-.6 2.5h-3.6l-.6-2.5a7.2 7.2 0 0 1-1.8-.8l-2.2 1.3-2.5-2.5 1.3-2.2a7.2 7.2 0 0 1-.8-1.8l-2.5-.6v-3.6l2.5-.6a7.2 7.2 0 0 1 .8-1.8L3.1 6.9l2.5-2.5 2.2 1.3a7.2 7.2 0 0 1 1.8-.8l.6-2.5Z" fill="${IND}"/><circle cx="12" cy="12" r="5.4" fill="${SKY}"/><circle cx="12" cy="12" r="3.6" fill="${AMB}"/><circle cx="12" cy="12" r="1.8" fill="${WHT}"/>`,
  chart:
    `<rect x="2.4" y="3.4" width="19.2" height="17.2" rx="3" fill="${INK}" fill-opacity="0.65" stroke="${IND}" stroke-width="1.2"/><rect x="5.2" y="12.4" width="2.8" height="5.6" rx="0.9" fill="${SKY}"/><rect x="9.5" y="9" width="2.8" height="9" rx="0.9" fill="${AMB}"/><rect x="13.8" y="10.8" width="2.8" height="7.2" rx="0.9" fill="${VIO}"/><rect x="17.4" y="6.8" width="2.2" height="11.2" rx="0.9" fill="${EMR}"/><path d="M5.4 11.4 10.4 7.6l4 2.4 4.2-4" stroke="${ROS}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="18.6" cy="6" r="1.6" fill="${AMB}" stroke="${WHT}" stroke-width="0.8"/>`,
  palette:
    `<path d="M12 2.8a9.2 9.2 0 1 0 0 18.4h1.6a2.2 2.2 0 0 0 0-4.4h-.8a1.7 1.7 0 0 1 0-3.4h2.5a5.8 5.8 0 0 0 5.9-5.8A4.8 4.8 0 0 0 12 2.8Z" fill="${AMB}"/><path d="M12 2.8a9.2 9.2 0 0 0-8.6 6h17.5a5.4 5.4 0 0 0-8.9-6Z" fill="${WHT}" fill-opacity="0.28"/><circle cx="7.6" cy="11.2" r="1.8" fill="${ROS}" stroke="${WHT}" stroke-width="0.7"/><circle cx="10.4" cy="7.2" r="1.8" fill="${SKY}" stroke="${WHT}" stroke-width="0.7"/><circle cx="15.2" cy="7.6" r="1.8" fill="${EMR}" stroke="${WHT}" stroke-width="0.7"/><circle cx="8.2" cy="15.6" r="1.6" fill="${VIO}" stroke="${WHT}" stroke-width="0.7"/>`,
  power:
    `<circle cx="12" cy="12" r="9.4" fill="${ROS}"/><path d="M12 2.6a9.4 9.4 0 0 1 0 18.8Z" fill="${INK}" fill-opacity="0.2"/><path d="M12 6.2v5.4" stroke="${WHT}" stroke-width="2.5" stroke-linecap="round"/><path d="M8 8.6a5.4 5.4 0 1 0 8 0" stroke="${WHT}" stroke-width="2.3" stroke-linecap="round"/>`,
  folder:
    `<path d="M2.5 6.5A2 2 0 0 1 4.5 4.5h4.8l2.2 2.2h8a2 2 0 0 1 2 2v9.8a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-12Z" fill="${ORG}"/><rect x="5" y="7.5" width="14" height="5" rx="1.2" fill="${WHT}" fill-opacity="0.92"/><path d="M2.5 10.2h19v8.3a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-8.3Z" fill="${AMB}"/><path d="M2.5 10.2h19v2.1h-19v-2.1Z" fill="${WHT}" fill-opacity="0.34"/><rect x="8.8" y="13.8" width="6.4" height="2.4" rx="1.2" fill="${SKY}"/>`,
  'folder-open':
    `<path d="M2.5 6.5A2 2 0 0 1 4.5 4.5h4.8l2 2h7.7a2 2 0 0 1 2 2V11H2.5V6.5Z" fill="${ORG}"/><rect x="5" y="7.2" width="14" height="4.8" rx="1.2" fill="${WHT}" fill-opacity="0.92"/><path d="M2.2 11.2h19.6l-2 8.2a2 2 0 0 1-1.9 1.6H6.1a2 2 0 0 1-1.9-1.6l-2-8.2Z" fill="${AMB}"/><path d="M2.2 11.2h19.6l-.5 2H2.7l-.5-2Z" fill="${WHT}" fill-opacity="0.35"/><rect x="8.8" y="14.6" width="6.4" height="2.2" rx="1.1" fill="${CYN}"/>`,
  save:
    `<path d="M4.5 3.5h12.2l3.8 3.8V19a1.8 1.8 0 0 1-1.8 1.8H4.5A1.8 1.8 0 0 1 2.7 19V5.3a1.8 1.8 0 0 1 1.8-1.8Z" fill="${IND}"/><rect x="6.5" y="3.5" width="9" height="5.6" rx="1" fill="${WHT}" fill-opacity="0.92"/><rect x="11.8" y="4.6" width="2.2" height="3.2" rx="0.6" fill="${IND}"/><rect x="6" y="12.6" width="12" height="8.2" rx="1.4" fill="${EMR}"/><path d="M8.2 15.6h7.6M8.2 18h5.2" stroke="${WHT}" stroke-width="1.4" stroke-linecap="round"/>`,
  package:
    `<path d="M12 2.4 20.6 7v10L12 21.6 3.4 17V7L12 2.4Z" fill="${ORG}"/><path d="M12 2.4 20.6 7 12 11.6 3.4 7 12 2.4Z" fill="${AMB}"/><path d="M12 11.6 20.6 7v10L12 21.6v-10Z" fill="${INK}" fill-opacity="0.22"/><path d="M7.8 4.7 16.4 9.3v4.4l-2.1 1.1v-4.4L5.7 5.8l2.1-1.1Z" fill="${WHT}" fill-opacity="0.78"/>`,
  download:
    `<rect x="3" y="15.8" width="18" height="5" rx="2" fill="${IND}"/><rect x="4.5" y="16.8" width="15" height="1.2" rx="0.6" fill="${WHT}" fill-opacity="0.32"/><circle cx="17.8" cy="18.3" r="1" fill="${EMR}"/><path d="M9.6 3.4h4.8v6.8h3.4L12 16l-5.8-5.8h3.4V3.4Z" fill="${EMR}"/><path d="M12 3.4h2.4v6.8h3.4L12 16V3.4Z" fill="${CYN}" fill-opacity="0.55"/>`,
  upload:
    `<rect x="3" y="15.8" width="18" height="5" rx="2" fill="${IND}"/><rect x="4.5" y="16.8" width="15" height="1.2" rx="0.6" fill="${WHT}" fill-opacity="0.32"/><circle cx="17.8" cy="18.3" r="1" fill="${CYN}"/><path d="M9.6 15.6h4.8V8.8h3.4L12 3 6.2 8.8h3.4v6.8Z" fill="${SKY}"/><path d="M12 3l5.8 5.8h-3.4v6.8H12V3Z" fill="${CYN}" fill-opacity="0.55"/>`,
  refresh:
    `<circle cx="12" cy="12" r="9.4" fill="${TEL}" fill-opacity="0.22"/><path d="M5.6 10.6A6.8 6.8 0 0 1 17.6 7.4" stroke="${EMR}" stroke-width="2.5" stroke-linecap="round"/><path d="M15 7.4h3.5V3.9" stroke="${EMR}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M18.4 13.4A6.8 6.8 0 0 1 6.4 16.6" stroke="${SKY}" stroke-width="2.5" stroke-linecap="round"/><path d="M9 16.6H5.5v3.5" stroke="${SKY}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.1" fill="${AMB}"/>`,
  copy:
    `<rect x="3.5" y="3.2" width="11.5" height="13.5" rx="2.4" fill="${IND}"/><rect x="8.8" y="7.2" width="11.5" height="13.6" rx="2.4" fill="${SKY}" stroke="${WHT}" stroke-width="0.9"/><path d="M11.6 11.4h6M11.6 14.4h6M11.6 17.4h4" stroke="${WHT}" stroke-width="1.6" stroke-linecap="round"/>`,
  link:
    `<rect x="2.2" y="8" width="10.8" height="8" rx="4" fill="none" stroke="${CYN}" stroke-width="2.8"/><rect x="11" y="8" width="10.8" height="8" rx="4" fill="none" stroke="${IND}" stroke-width="2.8"/><rect x="7.8" y="10.6" width="8.4" height="2.8" rx="1.4" fill="${AMB}"/>`,
  trash:
    `<path d="M4.6 6.8h14.8v1.6a1 1 0 0 1-1 1H5.6a1 1 0 0 1-1-1V6.8Z" fill="${ROS}"/><path d="M8.8 6.8V4.6a1.4 1.4 0 0 1 1.4-1.4h3.6a1.4 1.4 0 0 1 1.4 1.4v2.2" stroke="${ROS}" stroke-width="2"/><path d="M6.4 9.2h11.2l-1 10.6a1.8 1.8 0 0 1-1.8 1.6H9.2a1.8 1.8 0 0 1-1.8-1.6L6.4 9.2Z" fill="${IND}"/><path d="M12 9.2h5.6l-1 10.6a1.8 1.8 0 0 1-1.8 1.6H12V9.2Z" fill="${INK}" fill-opacity="0.22"/><path d="M10 12.2v6M14 12.2v6" stroke="${WHT}" stroke-width="1.6" stroke-linecap="round"/>`,
  edit:
    `<path d="M4 20l1.2-4.8L15.6 4.8a2.2 2.2 0 0 1 3.1 0l.5.5a2.2 2.2 0 0 1 0 3.1L8.8 18.8 4 20Z" fill="${AMB}"/><path d="M14.2 6.2l3.6 3.6 1.4-1.4a2.2 2.2 0 0 0 0-3.1l-.5-.5a2.2 2.2 0 0 0-3.1 0l-1.4 1.4Z" fill="${ROS}"/><path d="M5.2 15.2l3.6 3.6L4 20l1.2-4.8Z" fill="${WHT}" fill-opacity="0.9"/><path d="M12.6 7.8l3.6 3.6" stroke="${WHT}" stroke-opacity="0.5" stroke-width="1.4"/>`,
  search:
    `<path d="m14.8 14.8 6.4 6.4-2.2 2.2-6.4-6.4 2.2-2.2Z" fill="${ORG}"/><circle cx="10.4" cy="10.4" r="7.4" fill="${SKY}"/><circle cx="10.4" cy="10.4" r="5" fill="${WHT}" fill-opacity="0.88"/><path d="M7.6 8.2a3.6 3.6 0 0 1 4.6-1.1" stroke="${CYN}" stroke-width="1.7" stroke-linecap="round"/>`,
  clean:
    `<path d="M12 2.8 14.2 8.4 20 10.6l-5.8 2.2L12 18.4l-2.2-5.6L4 10.6l5.8-2.2L12 2.8Z" fill="${CYN}"/><path d="M12 2.8 14.2 8.4 20 10.6H12V2.8Z" fill="${WHT}" fill-opacity="0.35"/><circle cx="18.6" cy="17.8" r="2.2" fill="${AMB}"/><circle cx="5.2" cy="18.6" r="1.5" fill="${EMR}"/>`,
  scissors:
    `<circle cx="6.2" cy="6.8" r="3.4" fill="none" stroke="${ROS}" stroke-width="2.4"/><circle cx="6.2" cy="17.2" r="3.4" fill="none" stroke="${PNK}" stroke-width="2.4"/><path d="M8.8 8.8 20.4 17.8M8.8 15.2 20.4 6.2" stroke="${SKY}" stroke-width="2.6" stroke-linecap="round"/><circle cx="12.2" cy="12" r="1.6" fill="${AMB}"/>`,
  clock:
    `<circle cx="12" cy="12" r="9.6" fill="${SKY}"/><circle cx="12" cy="12" r="7.4" fill="${WHT}" fill-opacity="0.92"/><path d="M12 7v5.2l3.8 2.2" stroke="${IND}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="1.5" fill="${ROS}"/>`,
  hourglass:
    `<rect x="5" y="2.6" width="14" height="2.4" rx="1.2" fill="${IND}"/><rect x="5" y="19" width="14" height="2.4" rx="1.2" fill="${IND}"/><path d="M6.8 5h10.4c0 3.8-2.4 5.8-5.2 7-2.8-1.2-5.2-3.2-5.2-7Z" fill="${SKY}" fill-opacity="0.45" stroke="${SKY}" stroke-width="1"/><path d="M6.8 19h10.4c0-3.8-2.4-5.8-5.2-7-2.8 1.2-5.2 3.2-5.2 7Z" fill="${AMB}"/><path d="M8.6 7.4h6.8c-.4 1.6-1.8 2.8-3.4 3.4-1.6-.6-3-1.8-3.4-3.4Z" fill="${AMB}"/>`,
  calendar:
    `<rect x="2.6" y="5" width="18.8" height="16.2" rx="3" fill="${WHT}" fill-opacity="0.92"/><path d="M2.6 8a3 3 0 0 1 3-3h12.8a3 3 0 0 1 3 3v2.6H2.6V8Z" fill="${ROS}"/><rect x="7" y="2.8" width="2.4" height="4.4" rx="1.2" fill="${IND}"/><rect x="14.6" y="2.8" width="2.4" height="4.4" rx="1.2" fill="${IND}"/><rect x="6" y="12.8" width="3" height="2.6" rx="0.7" fill="${SKY}"/><rect x="10.5" y="12.8" width="3" height="2.6" rx="0.7" fill="${AMB}"/><rect x="15" y="12.8" width="3" height="2.6" rx="0.7" fill="${EMR}"/><rect x="6" y="16.6" width="3" height="2.6" rx="0.7" fill="${VIO}"/><rect x="10.5" y="16.6" width="3" height="2.6" rx="0.7" fill="${SKY}"/>`,
  globe:
    `<circle cx="12" cy="12" r="9.4" fill="${SKY}"/><path d="M12 2.6a9.4 9.4 0 0 1 0 18.8Z" fill="${INK}" fill-opacity="0.16"/><path d="M7.5 6.8c2-.4 3.4 1 3.2 2.8-.2 1.8-2.2 2.4-2 4.2.2 1.4 1.6 2.6 1 4.2a9 9 0 0 1-5-7.4 9 9 0 0 1 2.8-3.8Z" fill="${EMR}"/><path d="M15.4 6a8.6 8.6 0 0 1 4.8 6c-.4 1.4-2.2 2-3.4 1.6-1.4-.4-2.4-2.2-1.8-3.8.4-1 1-2.4.4-3.8Z" fill="${EMR}"/><ellipse cx="12" cy="12" rx="9.4" ry="4" stroke="${WHT}" stroke-opacity="0.45" stroke-width="1"/>`,
  monitor:
    `<rect x="2.2" y="3.8" width="19.6" height="13.4" rx="2.6" fill="${IND}"/><rect x="4" y="5.6" width="16" height="9.8" rx="1.5" fill="${SKY}"/><path d="M4 5.6h9l-4.5 9.8H4V5.6Z" fill="${WHT}" fill-opacity="0.28"/><rect x="10.2" y="17.2" width="3.6" height="2.8" fill="${IND}"/><rect x="6.8" y="19.6" width="10.4" height="2" rx="1" fill="${CYN}"/>`,
  smartphone:
    `<rect x="5.8" y="2.2" width="12.4" height="19.6" rx="2.8" fill="${IND}"/><rect x="7.4" y="4.2" width="9.2" height="14.2" rx="1.4" fill="${CYN}"/><path d="M7.4 4.2h5.2l-3.4 14.2H7.4V4.2Z" fill="${WHT}" fill-opacity="0.28"/><circle cx="12" cy="19.8" r="1" fill="${AMB}"/>`,
  gamepad:
    `<rect x="2" y="6.8" width="20" height="11.2" rx="5.6" fill="${VIO}"/><path d="M12 6.8h4.4a5.6 5.6 0 0 1 0 11.2H12V6.8Z" fill="${INK}" fill-opacity="0.18"/><path d="M7.8 9.8v5.2M5.2 12.4h5.2" stroke="${WHT}" stroke-width="2.1" stroke-linecap="round"/><circle cx="15.8" cy="10.8" r="1.3" fill="${AMB}"/><circle cx="18.2" cy="13.2" r="1.3" fill="${EMR}"/><circle cx="14.6" cy="13.8" r="1.1" fill="${CYN}"/>`,
  radio:
    `<circle cx="12" cy="12" r="2.8" fill="${ROS}"/><path d="M8 8a5.6 5.6 0 0 0 0 8M16 8a5.6 5.6 0 0 1 0 8" stroke="${AMB}" stroke-width="2.2" stroke-linecap="round"/><path d="M4.8 4.8a10 10 0 0 0 0 14.4M19.2 4.8a10 10 0 0 1 0 14.4" stroke="${CYN}" stroke-width="2.2" stroke-linecap="round"/>`,
  magnet:
    `<path d="M5.5 4.5v7a6.5 6.5 0 0 0 13 0v-7" fill="none" stroke="${ROS}" stroke-width="4.4" stroke-linecap="butt"/><rect x="3.3" y="3.5" width="4.4" height="3.8" rx="0.9" fill="${WHT}" fill-opacity="0.92"/><rect x="16.3" y="3.5" width="4.4" height="3.8" rx="0.9" fill="${CYN}"/>`,
  bell:
    `<path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6Z" fill="${AMB}"/><path d="M12 3a6 6 0 0 1 6 6v4l2 3h-8V3Z" fill="${ORG}" fill-opacity="0.4"/><path d="M9.4 6.2a3.2 3.2 0 0 0-1.6 3v2.4" stroke="${WHT}" stroke-opacity="0.58" stroke-width="1.5" stroke-linecap="round"/><circle cx="12" cy="18.6" r="2.5" fill="${ORG}"/>`,
  check:
    `<circle cx="12" cy="12" r="9.4" fill="${EMR}" fill-opacity="0.22"/><path d="m5.6 12.6 4.2 4.2 8.6-9" stroke="${EMR}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="m5.6 12.2 4.2 4.2 8.6-9" stroke="${WHT}" stroke-opacity="0.42" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`,
  'check-circle':
    `<circle cx="12" cy="12" r="9.6" fill="${EMR}"/><path d="M12 2.4a9.6 9.6 0 0 1 0 19.2Z" fill="${INK}" fill-opacity="0.16"/><path d="M7.6 12.4l3 3 5.8-6.2" stroke="${WHT}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  close:
    `<circle cx="12" cy="12" r="9.4" fill="${ROS}" fill-opacity="0.22"/><path d="M7.2 7.2l9.6 9.6M16.8 7.2l-9.6 9.6" stroke="${ROS}" stroke-width="3" stroke-linecap="round"/><path d="M7.2 7.2l9.6 9.6" stroke="${AMB}" stroke-opacity="0.5" stroke-width="1.1" stroke-linecap="round"/>`,
  plus:
    `<circle cx="12" cy="12" r="9.6" fill="${EMR}"/><path d="M12 2.4a9.6 9.6 0 0 1 0 19.2Z" fill="${INK}" fill-opacity="0.16"/><path d="M12 7v10M7 12h10" stroke="${WHT}" stroke-width="2.8" stroke-linecap="round"/>`,
  minus:
    `<circle cx="12" cy="12" r="9.6" fill="${ROS}"/><path d="M12 2.4a9.6 9.6 0 0 1 0 19.2Z" fill="${INK}" fill-opacity="0.16"/><path d="M7 12h10" stroke="${WHT}" stroke-width="2.8" stroke-linecap="round"/>`,
  info:
    `<circle cx="12" cy="12" r="9.6" fill="${SKY}"/><path d="M12 2.4a9.6 9.6 0 0 1 0 19.2Z" fill="${INK}" fill-opacity="0.18"/><circle cx="12" cy="7.6" r="1.5" fill="${WHT}"/><rect x="10.7" y="10.6" width="2.6" height="6.6" rx="1.3" fill="${WHT}"/>`,
  warning:
    `<path d="M12 2.8 21.6 19.8a1.4 1.4 0 0 1-1.2 2H3.6a1.4 1.4 0 0 1-1.2-2L12 2.8Z" fill="${AMB}"/><path d="M12 2.8 21.6 19.8a1.4 1.4 0 0 1-1.2 2H12V2.8Z" fill="${ORG}" fill-opacity="0.42"/><rect x="10.7" y="8.8" width="2.6" height="6.2" rx="1.3" fill="${INK}"/><circle cx="12" cy="17.8" r="1.4" fill="${INK}"/>`,
  ban:
    `<circle cx="12" cy="12" r="9.6" fill="${ROS}" fill-opacity="0.24" stroke="${ROS}" stroke-width="2.6"/><path d="M5.6 5.6l12.8 12.8" stroke="${ROS}" stroke-width="2.8" stroke-linecap="round"/>`,
  'thumbs-up':
    `<rect x="2.6" y="10.5" width="4.4" height="10" rx="1.4" fill="${IND}"/><path d="M7.5 11.4 11.2 4a2 2 0 0 1 3.6 1.2V9h4.6a2 2 0 0 1 1.9 2.5l-1.5 7.2a2 2 0 0 1-2 1.6H7.5v-8.9Z" fill="${EMR}"/><path d="M7.5 11.4h12v1.8h-12v-1.8Z" fill="${WHT}" fill-opacity="0.28"/>`,
  'thumbs-down':
    `<rect x="17" y="3.5" width="4.4" height="10" rx="1.4" fill="${IND}"/><path d="M16.5 12.6 12.8 20a2 2 0 0 1-3.6-1.2V15H4.6a2 2 0 0 1-1.9-2.5l1.5-7.2a2 2 0 0 1 2-1.6h10.3v8.9Z" fill="${ROS}"/><path d="M4.5 11.4h12v1.8h-12v-1.8Z" fill="${INK}" fill-opacity="0.16"/>`,
  scale:
    `<path d="M12 3.8v16M7.4 20.2h9.2M4.4 7.6h15.2" stroke="${AMB}" stroke-width="2.2" stroke-linecap="round"/><path d="M5.6 7.6 3.2 13.4a2.6 2.6 0 0 0 4.8 0L5.6 7.6Z" fill="${EMR}"/><path d="M18.4 7.6 16 13.4a2.6 2.6 0 0 0 4.8 0L18.4 7.6Z" fill="${SKY}"/><circle cx="12" cy="4.2" r="1.7" fill="${AMB}"/>`,
  camera:
    `<path d="M8.5 4.8h7l1.6 2.2h3.1a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3.8a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3.1l1.6-2.2Z" fill="${IND}"/><path d="M12 4.8h3.5l1.6 2.2h3.1a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H12V4.8Z" fill="${INK}" fill-opacity="0.2"/><circle cx="12" cy="13.2" r="4.6" fill="${SKY}" stroke="${WHT}" stroke-width="1.2"/><circle cx="12" cy="13.2" r="2.2" fill="${INK}" fill-opacity="0.6"/><circle cx="18.2" cy="9.8" r="1" fill="${AMB}"/>`,
  image:
    `<rect x="2.6" y="4" width="18.8" height="16" rx="3" fill="${SKY}"/><path d="M2.6 16.4l5.4-5.4 4.2 4.2 3.2-3 6 5.8v.6a1.4 1.4 0 0 1-1.4 1.4H4a1.4 1.4 0 0 1-1.4-1.4v-2.2Z" fill="${EMR}"/><circle cx="8.2" cy="8.8" r="2.1" fill="${AMB}"/>`,
  moon:
    `<path d="M18.6 14.8A8.2 8.2 0 0 1 9.2 5.4a8.2 8.2 0 1 0 9.4 9.4Z" fill="${IND}"/><circle cx="17.2" cy="6.6" r="1.4" fill="${AMB}"/><circle cx="14.2" cy="9.6" r="1" fill="${CYN}"/>`,
  sun:
    `<circle cx="12" cy="12" r="5.4" fill="${AMB}"/><path d="M12 6.6a5.4 5.4 0 0 1 0 10.8Z" fill="${ORG}" fill-opacity="0.38"/><path d="M12 2.2v2.4M12 19.4v2.4M2.2 12h2.4M19.4 12h2.4M5.1 5.1l1.7 1.7M17.2 17.2l1.7 1.7M18.9 5.1l-1.7 1.7M6.8 17.2l-1.7 1.7" stroke="${ORG}" stroke-width="2.2" stroke-linecap="round"/>`,
  lightbulb:
    `<path d="M12 2.6a6.6 6.6 0 0 0-4.2 11.7c.8.7 1.2 1.6 1.3 2.7h5.8c.1-1.1.5-2 1.3-2.7A6.6 6.6 0 0 0 12 2.6Z" fill="${AMB}"/><path d="M12 2.6a6.6 6.6 0 0 1 4.2 11.7c-.8.7-1.2 1.6-1.3 2.7H12V2.6Z" fill="${ORG}" fill-opacity="0.32"/><rect x="9" y="17.4" width="6" height="2" rx="1" fill="${IND}"/><rect x="9.8" y="20" width="4.4" height="1.8" rx="0.9" fill="${SKY}"/><path d="M9.6 7.4a2.8 2.8 0 0 1 2.4-1.6" stroke="${WHT}" stroke-width="1.4" stroke-linecap="round"/>`,
  eye:
    `<path d="M2 12s3.8-6.8 10-6.8S22 12 22 12s-3.8 6.8-10 6.8S2 12 2 12Z" fill="${SKY}"/><path d="M2 12s3.8-6.8 10-6.8S22 12 22 12" fill="${WHT}" fill-opacity="0.22"/><circle cx="12" cy="12" r="4.2" fill="${VIO}" stroke="${WHT}" stroke-width="1"/><circle cx="12" cy="12" r="2" fill="${INK}"/><circle cx="13.2" cy="10.8" r="0.85" fill="${WHT}"/>`,
  droplet:
    `<path d="M12 2.6s7 7.6 7 12.2a7 7 0 0 1-14 0C5 10.2 12 2.6 12 2.6Z" fill="${CYN}"/><path d="M12 2.6s7 7.6 7 12.2a7 7 0 0 1-7 7V2.6Z" fill="${SKY}" fill-opacity="0.45"/><path d="M9 13.8a3.2 3.2 0 0 0 1.8 3.2" stroke="${WHT}" stroke-opacity="0.72" stroke-width="1.6" stroke-linecap="round"/>`,
  square:
    `<rect x="3.2" y="3.2" width="17.6" height="17.6" rx="3.4" fill="${IND}"/><path d="M12 3.2h5.4a3.4 3.4 0 0 1 3.4 3.4v10.8a3.4 3.4 0 0 1-3.4 3.4H12V3.2Z" fill="${INK}" fill-opacity="0.18"/><rect x="5" y="5" width="14" height="3.2" rx="1.4" fill="${WHT}" fill-opacity="0.26"/>`,
  users:
    `<circle cx="16.4" cy="8.8" r="3" fill="${CYN}"/><path d="M14.2 19.6c0-3 2-5.2 4.6-5.2 1.8 0 3 1.2 3 3.2v2h-7.6Z" fill="${CYN}"/><circle cx="9.6" cy="8.2" r="3.8" fill="${IND}"/><path d="M2.6 19.8c0-3.8 3.1-6.4 7-6.4s7 2.6 7 6.4H2.6Z" fill="${IND}"/><path d="M9.6 13.4c3.9 0 7 2.6 7 6.4H9.6v-6.4Z" fill="${INK}" fill-opacity="0.18"/>`,
  user:
    `<circle cx="12" cy="7.8" r="4.4" fill="${SKY}"/><path d="M12 3.4a4.4 4.4 0 0 1 0 8.8V3.4Z" fill="${INK}" fill-opacity="0.16"/><path d="M4.2 20.4c0-4.2 3.5-7 7.8-7s7.8 2.8 7.8 7H4.2Z" fill="${IND}"/><path d="M12 13.4c4.3 0 7.8 2.8 7.8 7H12v-7Z" fill="${INK}" fill-opacity="0.18"/><circle cx="10.4" cy="6.6" r="1.2" fill="${WHT}" fill-opacity="0.5"/>`,
  chat:
    `<path d="M4.5 4.2h15a2.5 2.5 0 0 1 2.5 2.5v8.8a2.5 2.5 0 0 1-2.5 2.5H9.2L4 21.4V18a2 2 0 0 1-2-2V6.7a2.5 2.5 0 0 1 2.5-2.5Z" fill="${SKY}"/><path d="M12 4.2h7.5A2.5 2.5 0 0 1 22 6.7v8.8a2.5 2.5 0 0 1-2.5 2.5H12V4.2Z" fill="${INK}" fill-opacity="0.14"/><circle cx="8" cy="11.1" r="1.5" fill="${WHT}"/><circle cx="12" cy="11.1" r="1.5" fill="${AMB}"/><circle cx="16" cy="11.1" r="1.5" fill="${WHT}"/>`,
  smile:
    `<circle cx="12" cy="12" r="9.6" fill="${AMB}"/><path d="M12 2.4a9.6 9.6 0 0 1 0 19.2Z" fill="${ORG}" fill-opacity="0.32"/><circle cx="8.6" cy="9.8" r="1.5" fill="${INK}"/><circle cx="15.4" cy="9.8" r="1.5" fill="${INK}"/><path d="M7.8 14.2a4.8 4.8 0 0 0 8.4 0" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`,
  send:
    `<path d="M2.6 10.6 21.2 3.2 14.4 21.4l-3.6-7.6-8.2-3.2Z" fill="${CYN}"/><path d="M21.2 3.2 10.8 13.8l3.6 7.6 6.8-18.2Z" fill="${SKY}" fill-opacity="0.6"/><path d="M21.2 3.2 10.8 13.8" stroke="${WHT}" stroke-width="1.3"/>`,
  'paper-plane':
    `<path d="M2.6 10.6 21.2 3.2 14.4 21.4l-3.6-7.6-8.2-3.2Z" fill="${SKY}"/><path d="M21.2 3.2 10.8 13.8l3.6 7.6 6.8-18.2Z" fill="${IND}" fill-opacity="0.45"/><path d="M21.2 3.2 10.8 13.8" stroke="${WHT}" stroke-width="1.3"/>`,
  pin:
    `<path d="M12 2.4a7.4 7.4 0 0 0-7.4 7.4c0 5.4 7.4 12.2 7.4 12.2s7.4-6.8 7.4-12.2A7.4 7.4 0 0 0 12 2.4Z" fill="${ROS}"/><path d="M12 2.4a7.4 7.4 0 0 1 7.4 7.4c0 5.4-7.4 12.2-7.4 12.2V2.4Z" fill="${INK}" fill-opacity="0.18"/><circle cx="12" cy="9.6" r="3" fill="${WHT}"/>`,
  reply:
    `<path d="M9.6 5.2 2.8 11.4l6.8 6.2v-3.8c5.2 0 8.8 1.6 11.6 5-.8-6.4-4.6-10.2-11.6-10.2V5.2Z" fill="${CYN}"/><path d="M9.6 5.2 2.8 11.4h6.8V5.2Z" fill="${WHT}" fill-opacity="0.3"/>`,
  quote:
    `<path d="M4.2 8.2A3.6 3.6 0 0 1 7.8 4.6h3v6.2l-2.6 8.4H5.2l2.2-7.4H4.2V8.2Z" fill="${VIO}"/><path d="M13.2 8.2a3.6 3.6 0 0 1 3.6-3.6h3v6.2l-2.6 8.4h-3l2.2-7.4h-3.2V8.2Z" fill="${SKY}"/>`,
  brain:
    `<path d="M9.2 3.8a3.2 3.2 0 0 0-3 2.2 3.4 3.4 0 0 0-2.6 3.3 3.4 3.4 0 0 0 .8 2.2 3.5 3.5 0 0 0 .6 6.2 3.4 3.4 0 0 0 3.2 2.5h3.2V3.8H9.2Z" fill="${PNK}"/><path d="M14.8 3.8a3.2 3.2 0 0 1 3 2.2 3.4 3.4 0 0 1 2.6 3.3 3.4 3.4 0 0 1-.8 2.2 3.5 3.5 0 0 1-.6 6.2 3.4 3.4 0 0 1-3.2 2.5h-3.2V3.8h2.2Z" fill="${VIO}"/><path d="M8.6 9.6c1 0 1.8.8 1.8 1.8M15.4 9.6c-1 0-1.8.8-1.8 1.8M8.8 15c1.2 0 2-.7 2.2-1.8M15.2 15c-1.2 0-2-.7-2.2-1.8" stroke="${WHT}" stroke-opacity="0.7" stroke-width="1.3" stroke-linecap="round"/>`,
  compass:
    `<circle cx="12" cy="12" r="9.6" fill="${SKY}"/><circle cx="12" cy="12" r="7.4" fill="${INK}" fill-opacity="0.45"/><polygon points="16.4,7.6 13.8,13.8 7.6,16.4 10.2,10.2" fill="${ROS}"/><polygon points="16.4,7.6 13.8,13.8 10.2,10.2" fill="${AMB}"/><circle cx="12" cy="12" r="1.4" fill="${WHT}"/>`,
  book:
    `<path d="M3.2 5.4C6.4 4.2 9.4 4.6 12 6.4v13.4C9.4 18 6.4 17.6 3.2 18.8V5.4Z" fill="${EMR}"/><path d="M20.8 5.4c-3.2-1.2-6.2-.8-8.8 1v13.4c2.6-1.8 5.6-2.2 8.8-1V5.4Z" fill="${SKY}"/><path d="M12 6.4v13.4" stroke="${AMB}" stroke-width="1.8"/><path d="M5.8 9.2h4M5.8 12.2h3.4M14.2 9.2h4M14.2 12.2h3.4" stroke="${WHT}" stroke-width="1.4" stroke-linecap="round"/>`,
  tag:
    `<path d="M3.4 11.8 11.8 3.4H20a.8.8 0 0 1 .8.8v8.2l-8.4 8.4a1.8 1.8 0 0 1-2.5 0l-6.5-6.5a1.8 1.8 0 0 1 0-2.5Z" fill="${ORG}"/><path d="M11.8 3.4H20a.8.8 0 0 1 .8.8v8.2l-8.4 8.4V3.4Z" fill="${INK}" fill-opacity="0.16"/><circle cx="16.4" cy="7.8" r="2.1" fill="${AMB}" stroke="${WHT}" stroke-width="0.9"/>`,
  list:
    `<rect x="2.6" y="4.2" width="3.8" height="3.8" rx="1.2" fill="${AMB}"/><rect x="8.2" y="4.8" width="13.2" height="2.6" rx="1.3" fill="${SKY}"/><rect x="2.6" y="10.1" width="3.8" height="3.8" rx="1.2" fill="${CYN}"/><rect x="8.2" y="10.7" width="13.2" height="2.6" rx="1.3" fill="${IND}"/><rect x="2.6" y="16" width="3.8" height="3.8" rx="1.2" fill="${EMR}"/><rect x="8.2" y="16.6" width="13.2" height="2.6" rx="1.3" fill="${VIO}"/>`,
  'list-ordered':
    `<circle cx="4.8" cy="6.2" r="2.4" fill="${AMB}"/><rect x="9" y="4.8" width="12.4" height="2.6" rx="1.3" fill="${SKY}"/><circle cx="4.8" cy="12" r="2.4" fill="${EMR}"/><rect x="9" y="10.7" width="12.4" height="2.6" rx="1.3" fill="${IND}"/><circle cx="4.8" cy="17.8" r="2.4" fill="${ROS}"/><rect x="9" y="16.6" width="12.4" height="2.6" rx="1.3" fill="${VIO}"/>`,
  grid:
    `<rect x="3" y="3" width="8" height="8" rx="2.2" fill="${VIO}"/><rect x="13" y="3" width="8" height="8" rx="2.2" fill="${SKY}"/><rect x="3" y="13" width="8" height="8" rx="2.2" fill="${EMR}"/><rect x="13" y="13" width="8" height="8" rx="2.2" fill="${AMB}"/><rect x="4.6" y="4.6" width="4.8" height="1.6" rx="0.8" fill="${WHT}" fill-opacity="0.38"/><rect x="14.6" y="4.6" width="4.8" height="1.6" rx="0.8" fill="${WHT}" fill-opacity="0.38"/>`,
  layers:
    `<path d="m12 13.8 9.2-4.6v2.2L12 16l-9.2-4.6V9.2l9.2 4.6Z" fill="${TEL}"/><path d="m12 17.8 9.2-4.6v2.2L12 20l-9.2-4.6v-2.2l9.2 4.6Z" fill="${EMR}"/><path d="m12 10.6 9.2-4.5L12 2 2.8 6.1 12 10.6Z" fill="${VIO}"/><path d="m12 10.6 9.2-4.5L12 2v8.6Z" fill="${INK}" fill-opacity="0.22"/><path d="m12 14.4 9.2-4.5-2.6-1.3L12 11.9 5.4 8.6 2.8 9.9 12 14.4Z" fill="${SKY}"/>`,
  dice:
    `<rect x="3" y="3" width="18" height="18" rx="4" fill="${PNK}"/><path d="M12 3h5a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-5V3Z" fill="${INK}" fill-opacity="0.16"/><circle cx="8" cy="8" r="1.7" fill="${WHT}"/><circle cx="16" cy="8" r="1.7" fill="${WHT}"/><circle cx="12" cy="12" r="1.8" fill="${AMB}"/><circle cx="8" cy="16" r="1.7" fill="${WHT}"/><circle cx="16" cy="16" r="1.7" fill="${WHT}"/>`,
  ghost:
    `<path d="M12 2.6a7.6 7.6 0 0 0-7.6 7.6v9.8l2.5-2.2 2.6 2.2 2.5-2.2 2.5 2.2 2.6-2.2 2.5 2.2v-9.8A7.6 7.6 0 0 0 12 2.6Z" fill="${IND}"/><path d="M12 2.6a7.6 7.6 0 0 1 7.6 7.6v9.8l-2.5-2.2-2.6 2.2L12 17.8V2.6Z" fill="${INK}" fill-opacity="0.16"/><circle cx="9.2" cy="10.4" r="1.7" fill="${WHT}"/><circle cx="14.8" cy="10.4" r="1.7" fill="${WHT}"/><circle cx="9.2" cy="10.4" r="0.8" fill="${INK}"/><circle cx="14.8" cy="10.4" r="0.8" fill="${INK}"/>`,
  sword:
    `<path d="M19.8 3.2l-9.2 9.2-2-2 9.2-9.2h2v2Z" fill="${SKY}"/><path d="M19.8 3.2l-9.2 9.2 1 1 8.2-8.2v-2Z" fill="${WHT}" fill-opacity="0.5"/><path d="M6.4 10.6l7 7-1.8 1.8-7-7 1.8-1.8Z" fill="${AMB}"/><path d="M4.2 18.2l3.2-3.2 1.8 1.8-3.2 3.2-2.6.8.8-2.6Z" fill="${ORG}"/>`,
  target:
    `<circle cx="12" cy="12" r="9.6" fill="${ROS}"/><circle cx="12" cy="12" r="6.4" fill="${WHT}"/><circle cx="12" cy="12" r="3.6" fill="${ROS}"/><circle cx="12" cy="12" r="1.4" fill="${AMB}"/>`,
  filter:
    `<path d="M2.6 4.4A1.2 1.2 0 0 1 3.8 3h16.4a1.2 1.2 0 0 1 .9 2l-6.5 7.4v6.6a1 1 0 0 1-.5.9l-3.4 1.9a1 1 0 0 1-1.5-.9v-8.5L2.9 5a1.2 1.2 0 0 1-.3-.6Z" fill="${CYN}"/><path d="M12 3h8.2a1.2 1.2 0 0 1 .9 2l-6.5 7.4v6.6a1 1 0 0 1-.5.9L12 21V3Z" fill="${VIO}" fill-opacity="0.42"/><rect x="4.5" y="4.2" width="15" height="1.8" rx="0.9" fill="${WHT}" fill-opacity="0.45"/>`,
  'chevron-left':
    `<path d="M15 5l-7 7 7 7" stroke="${SKY}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  'chevron-right':
    `<path d="M9 5l7 7-7 7" stroke="${SKY}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  'chevron-up':
    `<path d="M5 15l7-7 7 7" stroke="${SKY}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  'chevron-down':
    `<path d="M5 9l7 7 7-7" stroke="${IND}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  'arrow-right':
    `<rect x="3.2" y="10.4" width="11.6" height="3.2" rx="1.6" fill="${CYN}"/><path d="M12.6 5.6 20.4 12l-7.8 6.4V5.6Z" fill="${SKY}"/>`,
  'arrow-down':
    `<rect x="10.4" y="3.2" width="3.2" height="11.6" rx="1.6" fill="${CYN}"/><path d="M5.6 12.6 12 20.4l6.4-7.8H5.6Z" fill="${SKY}"/>`,
  'dot-live':
    `<circle cx="12" cy="12" r="9.4" fill="${EMR}" fill-opacity="0.28"/><circle cx="12" cy="12" r="5.6" fill="${EMR}"/><circle cx="10.2" cy="10.2" r="1.8" fill="${WHT}" fill-opacity="0.68"/>`,
  'dot-idle':
    `<circle cx="12" cy="12" r="9" fill="${IND}" fill-opacity="0.24"/><circle cx="12" cy="12" r="5.2" fill="${IND}"/><circle cx="10.4" cy="10.4" r="1.5" fill="${WHT}" fill-opacity="0.5"/>`,
  'dot-error':
    `<circle cx="12" cy="12" r="9.4" fill="${ROS}" fill-opacity="0.28"/><circle cx="12" cy="12" r="5.6" fill="${ROS}"/><circle cx="10.2" cy="10.2" r="1.8" fill="${WHT}" fill-opacity="0.68"/>`,
  'dot-warn':
    `<circle cx="12" cy="12" r="9.4" fill="${AMB}" fill-opacity="0.28"/><circle cx="12" cy="12" r="5.6" fill="${AMB}"/><circle cx="10.2" cy="10.2" r="1.8" fill="${WHT}" fill-opacity="0.68"/>`
};

const ICON_ALIASES = {
  movies: 'film',
  movie: 'film',
  series: 'tv',
  settings: 'gear',
  cog: 'gear',
  stats: 'chart',
  analytics: 'chart',
  sparkles: 'sparkle',
  magic: 'sparkle',
  ai: 'brain',
  neural: 'brain',
  sync: 'refresh',
  reload: 'refresh',
  backup: 'save',
  disk: 'save',
  delete: 'trash',
  remove: 'trash',
  pen: 'edit',
  write: 'edit',
  review: 'edit',
  comment: 'chat',
  comments: 'chat',
  subtitles: 'chat',
  volume_on: 'volume',
  volume_off: 'mute',
  audio: 'volume',
  sound: 'volume',
  eq: 'sliders',
  equalizer: 'sliders',
  desktop: 'monitor',
  pc: 'monitor',
  mobile: 'smartphone',
  phone: 'smartphone',
  remote: 'smartphone',
  controller: 'gamepad',
  alert: 'warning',
  error: 'ban',
  success: 'check-circle',
  cancel: 'close',
  x: 'close',
  torrent: 'magnet',
  p2p: 'magnet',
  broadcast: 'radio',
  live: 'dot-live',
  offline: 'dot-idle',
  night: 'moon',
  day: 'sun',
  light: 'lightbulb',
  idea: 'lightbulb',
  tip: 'lightbulb',
  mask: 'scissors',
  aim: 'target',
  cleanview: 'shield',
  adshield: 'shield',
  wait: 'hourglass',
  loading: 'hourglass',
  timer: 'clock',
  time: 'clock',
  schedule: 'calendar',
  date: 'calendar',
  world: 'globe',
  language: 'globe',
  web: 'globe',
  voice: 'mic',
  dub: 'mic',
  studio: 'mic',
  family: 'users',
  friends: 'users',
  room: 'users',
  host: 'crown',
  admin: 'crown',
  critic: 'trophy',
  award: 'trophy',
  rating: 'star',
  favorite: 'heart',
  love: 'heart',
  hot: 'flame',
  action: 'flame',
  fast: 'bolt',
  flash: 'bolt',
  auto: 'bolt',
  uhd: 'gem',
  '4k': 'gem',
  update: 'rocket',
  scifi: 'rocket',
  space: 'galaxy',
  kids: 'kid',
  cartoon: 'kid',
  comedy: 'smile',
  horror: 'ghost',
  fantasy: 'sword',
  drama: 'theater',
  detective: 'search',
  bookmarked: 'bookmark',
  collection: 'folder',
  archive: 'package',
  apk: 'package',
  blur: 'droplet',
  blackout: 'square'
};

function renderPrismBody(resolved, packId) {
  const pk = normPack(packId);
  const raw = ICON_PATHS[resolved] || ICON_PATHS.sparkle;
  const pair = ICON_COLORS[resolved] || [IND, AMB];
  const c1 = pair[0];
  const c2 = pair[1];
  if (pk === 'ultra_gloss_3d') {
    return `<g class="si-ug3d">${raw}<path d="M5.5 5.5h5.2" stroke="${WHT}" stroke-opacity="0.72" stroke-width="1.1" stroke-linecap="round"/></g>`;
  }
  if (pk === 'jewel_enamel_chrome') {
    return `<g class="si-jec" stroke="#e2e8f0" stroke-width="0.65" stroke-linejoin="round">${raw}</g>`;
  }
  if (pk === 'hyper_vector_25d') {
    return `<g class="si-hv25"><g transform="translate(0.6,0.7)" opacity="0.28">${raw}</g><g>${raw}</g></g>`;
  }
  if (pk === 'studio_cel_vivid') {
    return `<g class="si-scv" stroke="${INK}" stroke-width="0.9" stroke-linejoin="round">${raw}</g>`;
  }
  if (pk === 'anodized_neon_precision') {
    const anp = raw.replace(/fill="var\(--ico-[^"]+\)"/g, `fill="${INK}" fill-opacity="0.68" stroke="${c1}" stroke-width="1.25"`);
    return `<g class="si-anp">${anp}</g>`;
  }
  if (pk === 'crisp_optical_glass') {
    const cog = raw.replace(/fill="var\(--ico-[^"]+\)"/g, `fill="${c1}" fill-opacity="0.72" stroke="${WHT}" stroke-opacity="0.55" stroke-width="0.55"`);
    return `<g class="si-cog">${cog}</g>`;
  }
  if (pk === 'vivid_porcelain_3d') {
    return `<g class="si-vp3d">${raw}<circle cx="8" cy="6.2" r="0.9" fill="${WHT}" fill-opacity="0.82"/></g>`;
  }
  if (pk === 'premium_ink_vivid') {
    return `<g class="si-piv" stroke="#1e1b4b" stroke-width="0.75" stroke-linejoin="round">${raw}</g>`;
  }
  if (pk === 'luxe_electro_3d') {
    const le3 = raw.replace(/fill="var\(--ico-[^"]+\)"/g, `fill="${c2}" stroke="${AMB}" stroke-width="0.55"`);
    return `<g class="si-le3d">${le3}</g>`;
  }
  return raw;
}

export function stormIcon(name, size = 15, className = '', packOverride = '') {
  const key = String(name || 'sparkle').trim().toLowerCase();
  const resolved = ICON_PATHS[key] ? key : (ICON_ALIASES[key] || 'sparkle');
  const pk = normPack(packOverride || getActiveIconPack());
  const px = Number.isFinite(Number(size)) && Number(size) > 0 ? Math.round(Number(size)) : 15;
  const extra = className ? ` ${String(className).replace(/[^a-zA-Z0-9 _-]/g, '').trim()}` : '';
  const prismKey = Object.prototype.hasOwnProperty.call(PRISM_KEY_MAP, resolved) ? PRISM_KEY_MAP[resolved] : '';
  if (prismKey && typeof window !== 'undefined' && window.StormPrismIcons && typeof window.StormPrismIcons.render === 'function') {
    let rendered = window.StormPrismIcons.render(prismKey, px, pk);
    rendered = rendered.replace(/data-storm-icon="[^"]*"/, `data-storm-icon="${resolved}"`);
    if (!/shape-rendering=/i.test(rendered)) {
      rendered = rendered.replace(/<svg\s+/, '<svg shape-rendering="geometricPrecision" ');
    }
    if (extra) {
      rendered = rendered.replace(/class="storm-ico\s+([^"]*)"/, `class="storm-ico $1${extra}"`);
    }
    return rendered;
  }
  const body = renderPrismBody(resolved, pk);
  return `<svg class="storm-ico si-pack-${pk}${extra}" data-storm-icon="${resolved}" data-storm-pack="${pk}" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" shape-rendering="geometricPrecision" style="flex-shrink:0;display:block" aria-hidden="true">${body}</svg>`;
}

export function syncDomIcons(packOverride = '') {
  if (typeof document === 'undefined') return 0;
  const pk = normPack(packOverride || getActiveIconPack());
  const nodes = document.querySelectorAll('svg[data-storm-icon]');
  let updated = 0;
  for (let i = 0; i < nodes.length; i += 1) {
    const svg = nodes[i];
    if (svg.closest && svg.closest('.hyp-choice-pack, #hypLivePreview, [data-storm-pack-locked="1"]')) continue;
    const rawKey = String(svg.getAttribute('data-storm-icon') || '').trim().toLowerCase();
    if (!rawKey) continue;
    const resolved = ICON_PATHS[rawKey] ? rawKey : (ICON_ALIASES[rawKey] || '');
    if (!resolved) continue;
    const prismKey = Object.prototype.hasOwnProperty.call(PRISM_KEY_MAP, resolved) ? PRISM_KEY_MAP[resolved] : '';
    const targetVb = (prismKey && typeof window !== 'undefined' && window.StormPrismIcons && typeof window.StormPrismIcons.render === 'function')
      ? '0 0 32 32'
      : '0 0 24 24';
    if (svg.getAttribute('data-storm-pack') === pk && svg.getAttribute('viewBox') === targetVb) continue;
    if (targetVb === '0 0 32 32') {
      const sz = parseInt(svg.getAttribute('width') || '16', 10) || 16;
      const tmp = window.StormPrismIcons.render(prismKey, sz, pk);
      const innerStart = tmp.indexOf('>');
      const innerEnd = tmp.lastIndexOf('</svg>');
      if (innerStart >= 0 && innerEnd > innerStart) {
        svg.innerHTML = tmp.slice(innerStart + 1, innerEnd);
      }
    } else {
      svg.innerHTML = renderPrismBody(resolved, pk);
    }
    svg.setAttribute('viewBox', targetVb);
    svg.setAttribute('shape-rendering', 'geometricPrecision');
    svg.setAttribute('data-storm-pack', pk);
    for (let j = 0; j < LEGACY_PACK_CLASSES.length; j += 1) {
      svg.classList.remove(`si-pack-${LEGACY_PACK_CLASSES[j]}`);
    }
    for (let j = 0; j < APPROVED_PACK_IDS.length; j += 1) {
      svg.classList.remove(`si-pack-${APPROVED_PACK_IDS[j]}`);
    }
    svg.classList.add(`si-pack-${pk}`);
    updated += 1;
  }
  return updated;
}

export function stripLeadingEmoji(text) {
  if (text === null || text === undefined) return '';
  let str = String(text);
  // Strip leading emoji/pictographs, regional indicator flags, variation selectors, ZWJ, and geometric/arrow prefixes
  const leadingRe = /^(?:[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]|\s)+/u;
  str = str.replace(leadingRe, '');
  return str.trim();
}

const GENRE_ICON_RULES = [
  { re: /аниме|anime|манга|отаку|сёнэн|сёдзё|исэкай/i, icon: 'anime' },
  { re: /боевик|экшн|экшен|action|битв|драк|единоборств/i, icon: 'flame' },
  { re: /фантастик|sci-?fi|science|космос|киберпанк|cyberpunk|будущ/i, icon: 'rocket' },
  { re: /фэнтези|fantasy|маги|сказк|fairy|меч/i, icon: 'sword' },
  { re: /комеди|comedy|юмор|ситком|пароди/i, icon: 'smile' },
  { re: /ужас|хоррор|horror|мистик|supernatural|вампир|зомби/i, icon: 'ghost' },
  { re: /триллер|thriller|саспенс|нуар|noir/i, icon: 'bolt' },
  { re: /детектив|detective|mystery|расследован|загадк/i, icon: 'search' },
  { re: /драм|drama|трагеди/i, icon: 'theater' },
  { re: /мелодрам|романтик|romance|любов/i, icon: 'heart' },
  { re: /приключен|adventure|путешеств/i, icon: 'compass' },
  { re: /мульт|animation|cartoon|детск|kids/i, icon: 'kid' },
  { re: /семейн|family/i, icon: 'users' },
  { re: /криминал|crime|мафи|гангстер/i, icon: 'lock' },
  { re: /военн|war|батальн/i, icon: 'shield' },
  { re: /документал|documentary|научпоп/i, icon: 'camera' },
  { re: /истори|history|биограф|biography/i, icon: 'book' },
  { re: /спорт|киберспорт|sport|гонк/i, icon: 'trophy' },
  { re: /музык|мюзикл|music|musical|концерт/i, icon: 'music' },
  { re: /вестерн|western/i, icon: 'star' },
  { re: /короткометраж|short/i, icon: 'clock' },
  { re: /телепередач|ток-шоу|реалити|шоу|tv|сериал/i, icon: 'tv' },
  { re: /игр|game/i, icon: 'gamepad' }
];

export function getGenreIconSvg(genre, size = 14) {
  const raw = stripLeadingEmoji(genre || '').toLowerCase();
  if (!raw || raw === 'все' || raw === 'all') {
    return stormIcon('tag', size);
  }
  for (const rule of GENRE_ICON_RULES) {
    if (rule.re.test(raw)) {
      return stormIcon(rule.icon, size);
    }
  }
  return stormIcon('film', size);
}

const COUNTRY_ISO_MAP = [
  { re: /^(?:ru|rus|росси|рф|ссср|russia|ussr)/i, code: 'RU' },
  { re: /^(?:us|usa|сша|америк|united\s+states)/i, code: 'US' },
  { re: /^(?:gb|uk|великобритан|англи|британ|united\s+kingdom|britain|england)/i, code: 'GB' },
  { re: /^(?:fr|fra|франц|france)/i, code: 'FR' },
  { re: /^(?:kr|kor|южн.*коре|коре|korea|south\s+korea)/i, code: 'KR' },
  { re: /^(?:jp|jpn|япон|japan)/i, code: 'JP' },
  { re: /^(?:tr|tur|турц|turkey|turkiye)/i, code: 'TR' },
  { re: /^(?:de|ger|deu|герман|фрг|germany)/i, code: 'DE' },
  { re: /^(?:it|ita|итал|italy)/i, code: 'IT' },
  { re: /^(?:es|esp|испан|spain)/i, code: 'ES' },
  { re: /^(?:cn|chn|кита|гонконг|china|hong\s+kong)/i, code: 'CN' },
  { re: /^(?:ca|can|канад|canada)/i, code: 'CA' },
  { re: /^(?:in|ind|инди|india)/i, code: 'IN' },
  { re: /^(?:by|blr|беларус|belarus)/i, code: 'BY' },
  { re: /^(?:ua|ukr|украин|ukraine)/i, code: 'UA' },
  { re: /^(?:kz|kaz|казахстан|kazakhstan)/i, code: 'KZ' },
  { re: /^(?:pl|pol|польш|poland)/i, code: 'PL' },
  { re: /^(?:se|swe|швец|sweden)/i, code: 'SE' },
  { re: /^(?:no|nor|норвег|norway)/i, code: 'NO' },
  { re: /^(?:dk|dnk|дани|denmark)/i, code: 'DK' },
  { re: /^(?:au|aus|австрал|australia)/i, code: 'AU' },
  { re: /^(?:br|bra|бразил|brazil)/i, code: 'BR' },
  { re: /^(?:mx|mex|мексик|mexico)/i, code: 'MX' },
  { re: /^(?:tw|twn|тайван|taiwan)/i, code: 'TW' },
  { re: /^(?:th|tha|таиланд|thailand)/i, code: 'TH' }
];

export function getCountryIconSvg(country, size = 14) {
  const clean = stripLeadingEmoji(country || '').trim();
  const low = clean.toLowerCase();
  if (!low || /^(?:all|world|foreign|все|мир|зарубежн|иностран)/i.test(low)) {
    return stormIcon('globe', size);
  }
  for (const entry of COUNTRY_ISO_MAP) {
    if (entry.re.test(low)) {
      return `<span class="storm-iso-badge" aria-hidden="true">${entry.code}</span>`;
    }
  }
  if (/^[a-z]{2}$/i.test(clean)) {
    return `<span class="storm-iso-badge" aria-hidden="true">${clean.toUpperCase()}</span>`;
  }
  return stormIcon('globe', size);
}

const SOURCE_ICON_MAP = {
  all: 'layers',
  lift: 'bolt',
  fanfilm4k: 'gem',
  fanfilm: 'gem',
  anilibria: 'mic',
  anixart: 'anime',
  shikimori: 'sparkle',
  tmdb: 'film',
  kinobox: 'tv',
  collaps: 'play',
  alloha: 'flame',
  hdrezka: 'popcorn',
  videocdn: 'cast',
  kodik: 'anime',
  bazon: 'theater',
  lumex: 'sun',
  webtorrent: 'magnet',
  torrserver: 'magnet',
  acestream: 'radio',
  lostfilm: 'mic',
  tvmaze: 'globe',
  kinopoisk: 'star',
  kp: 'star',
  rutube: 'play',
  local: 'folder-open'
};

export function getSourceIconSvg(sourceId, size = 14) {
  const raw = String(sourceId || 'all').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (SOURCE_ICON_MAP[raw]) {
    return stormIcon(SOURCE_ICON_MAP[raw], size);
  }
  for (const [k, icon] of Object.entries(SOURCE_ICON_MAP)) {
    if (raw.includes(k)) return stormIcon(icon, size);
  }
  return stormIcon('globe', size);
}

// Unicode-escaped lookup map so legacy emojis resolve cleanly without raw emoji literals
const LEGACY_EMOJI_MAP = new Map([
  ['\u{1F3AC}', 'film'],
  ['\u{1F39E}', 'film'],
  ['\u{1F4FD}', 'film'],
  ['\u{1F3A5}', 'camera'],
  ['\u{1F4FA}', 'tv'],
  ['\u{1F3C6}', 'trophy'],
  ['\u{1F451}', 'crown'],
  ['\u{1F525}', 'flame'],
  ['\u{2B50}', 'star'],
  ['\u{1F31F}', 'star'],
  ['\u{2605}', 'star'],
  ['\u{26A1}', 'bolt'],
  ['\u{1F4A5}', 'bolt'],
  ['\u{1F3A8}', 'palette'],
  ['\u{1F6E1}', 'shield'],
  ['\u{1F512}', 'lock'],
  ['\u{1F513}', 'unlock'],
  ['\u{1F511}', 'key'],
  ['\u{1F4C1}', 'folder'],
  ['\u{1F4C2}', 'folder-open'],
  ['\u{1F4BE}', 'save'],
  ['\u{1F4E5}', 'download'],
  ['\u{2B07}', 'download'],
  ['\u{1F4E4}', 'upload'],
  ['\u{2B06}', 'upload'],
  ['\u{1F504}', 'refresh'],
  ['\u{21BB}', 'refresh'],
  ['\u{21BA}', 'refresh'],
  ['\u{1F5D1}', 'trash'],
  ['\u{270F}', 'edit'],
  ['\u{270D}', 'edit'],
  ['\u{1F4DD}', 'edit'],
  ['\u{2712}', 'edit'],
  ['\u{1F517}', 'link'],
  ['\u{1F4CC}', 'pin'],
  ['\u{1F4AC}', 'chat'],
  ['\u{1F399}', 'mic'],
  ['\u{1F9F2}', 'magnet'],
  ['\u{1F680}', 'rocket'],
  ['\u{1F48E}', 'gem'],
  ['\u{2728}', 'sparkle'],
  ['\u{1F4C5}', 'calendar'],
  ['\u{1F5D3}', 'calendar'],
  ['\u{23F1}', 'clock'],
  ['\u{1F552}', 'clock'],
  ['\u{1F570}', 'clock'],
  ['\u{23F3}', 'hourglass'],
  ['\u{231B}', 'hourglass'],
  ['\u{1F310}', 'globe'],
  ['\u{1F5A5}', 'monitor'],
  ['\u{1F4F1}', 'smartphone'],
  ['\u{1F4F2}', 'smartphone'],
  ['\u{1F3AE}', 'gamepad'],
  ['\u{2705}', 'check-circle'],
  ['\u{2713}', 'check'],
  ['\u{26A0}', 'warning'],
  ['\u{274C}', 'close'],
  ['\u{2715}', 'close'],
  ['\u{1F6AB}', 'ban'],
  ['\u{2795}', 'plus'],
  ['\u{2796}', 'minus'],
  ['\u{1F4CA}', 'chart'],
  ['\u{1F3AD}', 'theater'],
  ['\u{1F37F}', 'popcorn'],
  ['\u{26E9}', 'anime'],
  ['\u{1F338}', 'anime'],
  ['\u{1F359}', 'anime'],
  ['\u{1F9E0}', 'brain'],
  ['\u{1F4A1}', 'lightbulb'],
  ['\u{1F308}', 'sparkle'],
  ['\u{1F319}', 'moon'],
  ['\u{1F311}', 'moon'],
  ['\u{2600}', 'sun'],
  ['\u{1F50A}', 'volume'],
  ['\u{1F507}', 'mute'],
  ['\u{1F3A7}', 'headphones'],
  ['\u{1F9BB}', 'headphones'],
  ['\u{1F39B}', 'sliders'],
  ['\u{2699}', 'gear'],
  ['\u{1F465}', 'users'],
  ['\u{1F464}', 'user'],
  ['\u{1F491}', 'heart'],
  ['\u{1F91D}', 'users'],
  ['\u{1F514}', 'bell'],
  ['\u{1F4CB}', 'list'],
  ['\u{1F522}', 'list-ordered'],
  ['\u{1F9F9}', 'clean'],
  ['\u{1F3B2}', 'dice'],
  ['\u{2708}', 'paper-plane'],
  ['\u{2702}', 'scissors'],
  ['\u{23E9}', 'forward'],
  ['\u{23EA}', 'rewind'],
  ['\u{23EE}', 'skip-prev'],
  ['\u{23ED}', 'skip-next'],
  ['\u{23EF}', 'play-pause'],
  ['\u{25B6}', 'play'],
  ['\u{23F8}', 'pause'],
  ['\u{2764}', 'heart'],
  ['\u{1F496}', 'heart'],
  ['\u{1F44D}', 'thumbs-up'],
  ['\u{1F44E}', 'thumbs-down'],
  ['\u{2696}', 'scale'],
  ['\u{1F4D6}', 'book'],
  ['\u{1F4DA}', 'book'],
  ['\u{1F52E}', 'sparkle'],
  ['\u{1F4E1}', 'radio'],
  ['\u{1F4FB}', 'radio'],
  ['\u{1FA9F}', 'pip'],
  ['\u{1F5BC}', 'image'],
  ['\u{1F4F8}', 'camera'],
  ['\u{1F9F8}', 'kid'],
  ['\u{1F984}', 'sparkle'],
  ['\u{1F476}', 'kid'],
  ['\u{1F30C}', 'galaxy'],
  ['\u{1FA90}', 'galaxy'],
  ['\u{1F47B}', 'ghost'],
  ['\u{1F50D}', 'search'],
  ['\u{1F575}', 'search'],
  ['\u{1F3AF}', 'target'],
  ['\u{1F30A}', 'droplet'],
  ['\u{1F4A7}', 'droplet'],
  ['\u{2B1B}', 'square'],
  ['\u{1F4D0}', 'sliders'],
  ['\u{270B}', 'target'],
  ['\u{1F516}', 'bookmark'],
  ['\u{1F441}', 'eye'],
  ['\u{1F440}', 'eye'],
  ['\u{1F3DB}', 'trophy'],
  ['\u{1F39F}', 'ticket'],
  ['\u{1F6CB}', 'tv'],
  ['\u{1F3C1}', 'flag'],
  ['\u{1F989}', 'moon'],
  ['\u{1F4E6}', 'package'],
  ['\u{1F3E0}', 'home'],
  ['\u{1F604}', 'smile'],
  ['\u{1F60A}', 'smile'],
  ['\u{1F602}', 'smile'],
  ['\u{1F44B}', 'users'],
  ['\u{1F6A6}', 'clock'],
  ['\u{21A9}', 'reply'],
  ['\u{275D}', 'quote'],
  ['\u{27A4}', 'send'],
  ['\u{1F7E2}', 'dot-live'],
  ['\u{1F534}', 'dot-error'],
  ['\u{1F7E1}', 'dot-warn'],
  ['\u{26AA}', 'dot-idle'],
  ['\u{1F355}', 'popcorn'],
  ['\u{1F438}', 'smile'],
  ['\u{1F431}', 'smile'],
  ['\u{1F964}', 'popcorn'],
  ['\u{1F5FF}', 'theater']
]);

export function legacyEmojiToStormIcon(emojiOrName, size = 15, className = '') {
  if (!emojiOrName) return stormIcon('sparkle', size, className);
  const raw = String(emojiOrName).trim();
  const low = raw.toLowerCase();
  if (ICON_PATHS[low] || ICON_ALIASES[low]) {
    return stormIcon(low, size, className);
  }
  const normalized = raw.replace(/[\uFE0E\uFE0F]/g, '');
  if (LEGACY_EMOJI_MAP.has(normalized)) {
    return stormIcon(LEGACY_EMOJI_MAP.get(normalized), size, className);
  }
  const firstCp = Array.from(normalized)[0];
  if (firstCp && LEGACY_EMOJI_MAP.has(firstCp)) {
    return stormIcon(LEGACY_EMOJI_MAP.get(firstCp), size, className);
  }
  return stormIcon('sparkle', size, className);
}

export const StormIcons = {
  stormIcon,
  syncDomIcons,
  getActiveIconPack,
  APPROVED_PACK_IDS,
  PRISM_KEY_MAP,
  ICON_PATHS,
  ICON_COLORS,
  stripLeadingEmoji,
  getGenreIconSvg,
  getCountryIconSvg,
  getSourceIconSvg,
  legacyEmojiToStormIcon,
  ICON_NAMES: Object.keys(ICON_PATHS)
};

if (typeof window !== 'undefined') {
  window.stormIcon = stormIcon;
  window.StormIcons = StormIcons;
  const runInitialSync = () => {
    try {
      const pk = getActiveIconPack();
      syncDomIcons(pk);
    } catch (_) { /* ignore early init error */ void _; }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runInitialSync, { once: true });
  } else {
    runInitialSync();
  }
}
