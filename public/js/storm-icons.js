/* ==========================================================================
   STORM MULTIMEDIA - UNIFIED LAW-61 ICON REGISTRY (STORM HYPER VELVET 2.0)
   100% multi-color layered vector SVG iconography using ONLY --ico-* tokens.
   Zero SVG gradients and zero inline id attributes inside vector icons.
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

const S = 'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const S2 = 'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';

const ICON_PATHS = {
  // Navigation & Media Types
  home:
    `<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z" fill="${IND}" fill-opacity="0.18" stroke="${IND}" ${S}/>` +
    `<path d="M9.5 21v-6.5h5V21" stroke="${CYN}" ${S}/>`,
  film:
    `<rect x="2.5" y="4" width="19" height="16" rx="2.5" fill="${VIO}" fill-opacity="0.16" stroke="${VIO}" ${S}/>` +
    `<line x1="7" y1="4" x2="7" y2="20" stroke="${CYN}" ${S}/>` +
    `<line x1="17" y1="4" x2="17" y2="20" stroke="${CYN}" ${S}/>` +
    `<line x1="2.5" y1="9" x2="7" y2="9" stroke="${IND}" ${S}/>` +
    `<line x1="2.5" y1="15" x2="7" y2="15" stroke="${IND}" ${S}/>` +
    `<line x1="17" y1="9" x2="21.5" y2="9" stroke="${IND}" ${S}/>` +
    `<line x1="17" y1="15" x2="21.5" y2="15" stroke="${IND}" ${S}/>`,
  tv:
    `<rect x="2.5" y="6.5" width="19" height="13.5" rx="2.5" fill="${SKY}" fill-opacity="0.16" stroke="${SKY}" ${S}/>` +
    `<path d="m8 2.5 4 4 4-4" stroke="${CYN}" ${S}/>` +
    `<line x1="8" y1="22" x2="16" y2="22" stroke="${IND}" ${S}/>`,
  anime:
    `<path d="M3 6.5h18" stroke="${ROS}" ${S2}/>` +
    `<path d="M4.5 10.5h15" stroke="${PNK}" ${S}/>` +
    `<path d="M7 6.5V21M17 6.5V21" stroke="${ROS}" ${S2}/>` +
    `<path d="M12 6.5v4" stroke="${AMB}" ${S}/>` +
    `<path d="M2.5 4.5c4.5 1.6 14.5 1.6 19 0" stroke="${AMB}" ${S}/>`,
  theater:
    `<path d="M3 5c0 7 2.5 12 6.5 13.5C13.5 17 16 12 16 5c-4 1.2-9 1.2-13 0Z" fill="${VIO}" fill-opacity="0.18" stroke="${VIO}" ${S}/>` +
    `<path d="M16 7.5c2 .6 3.5.6 5 0 0 6-2 10.5-5.5 12" stroke="${AMB}" ${S}/>` +
    `<circle cx="7.5" cy="10" r="0.9" fill="${CYN}"/>` +
    `<circle cx="11.5" cy="10" r="0.9" fill="${CYN}"/>` +
    `<path d="M7.5 13.5c1.2 1.2 2.8 1.2 4 0" stroke="${AMB}" ${S}/>`,
  popcorn:
    `<path d="M6 10h12l-1.5 11h-9L6 10Z" fill="${ROS}" fill-opacity="0.2" stroke="${ROS}" ${S}/>` +
    `<line x1="10" y1="10" x2="10.5" y2="21" stroke="${AMB}" ${S}/>` +
    `<line x1="14" y1="10" x2="13.5" y2="21" stroke="${AMB}" ${S}/>` +
    `<path d="M6.5 10a2.5 2.5 0 0 1 1.5-4.3 2.8 2.8 0 0 1 4-1.7 2.8 2.8 0 0 1 4 1.7 2.5 2.5 0 0 1 1.5 4.3" fill="${AMB}" fill-opacity="0.25" stroke="${AMB}" ${S}/>`,
  galaxy:
    `<circle cx="12" cy="12" r="3" fill="${VIO}" fill-opacity="0.35" stroke="${VIO}" ${S}/>` +
    `<ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-28 12 12)" stroke="${CYN}" ${S}/>` +
    `<circle cx="18.5" cy="6.5" r="1.2" fill="${AMB}"/>` +
    `<circle cx="5.5" cy="17.5" r="1" fill="${PNK}"/>`,
  kid:
    `<circle cx="12" cy="12.5" r="7.5" fill="${AMB}" fill-opacity="0.18" stroke="${AMB}" ${S}/>` +
    `<path d="M9.5 14.5c.8 1 1.6 1.5 2.5 1.5s1.7-.5 2.5-1.5" stroke="${ROS}" ${S}/>` +
    `<circle cx="9.5" cy="11" r="1" fill="${SKY}"/>` +
    `<circle cx="14.5" cy="11" r="1" fill="${SKY}"/>` +
    `<path d="M12 5c0-1.5 1.5-2.5 3-2" stroke="${EMR}" ${S}/>`,

  // Playback Controls
  play:
    `<polygon points="6 4 20 12 6 20 6 4" fill="${EMR}" fill-opacity="0.24" stroke="${EMR}" ${S}/>`,
  pause:
    `<rect x="6" y="4" width="4.5" height="16" rx="1.2" fill="${SKY}" fill-opacity="0.22" stroke="${SKY}" ${S}/>` +
    `<rect x="13.5" y="4" width="4.5" height="16" rx="1.2" fill="${CYN}" fill-opacity="0.22" stroke="${CYN}" ${S}/>`,
  'play-pause':
    `<polygon points="3.5 6 12.5 12 3.5 18 3.5 6" fill="${EMR}" fill-opacity="0.24" stroke="${EMR}" ${S}/>` +
    `<line x1="16" y1="6" x2="16" y2="18" stroke="${CYN}" ${S2}/>` +
    `<line x1="20" y1="6" x2="20" y2="18" stroke="${SKY}" ${S2}/>`,
  'skip-next':
    `<polygon points="5 5 15 12 5 19 5 5" fill="${SKY}" fill-opacity="0.22" stroke="${SKY}" ${S}/>` +
    `<line x1="19" y1="5" x2="19" y2="19" stroke="${CYN}" ${S2}/>`,
  'skip-prev':
    `<polygon points="19 5 9 12 19 19 19 5" fill="${SKY}" fill-opacity="0.22" stroke="${SKY}" ${S}/>` +
    `<line x1="5" y1="5" x2="5" y2="19" stroke="${CYN}" ${S2}/>`,
  rewind:
    `<polygon points="12 6 3 12 12 18 12 6" fill="${CYN}" fill-opacity="0.2" stroke="${CYN}" ${S}/>` +
    `<polygon points="21 6 12 12 21 18 21 6" fill="${SKY}" fill-opacity="0.2" stroke="${SKY}" ${S}/>`,
  forward:
    `<polygon points="3 6 12 12 3 18 3 6" fill="${SKY}" fill-opacity="0.2" stroke="${SKY}" ${S}/>` +
    `<polygon points="12 6 21 12 12 18 12 6" fill="${CYN}" fill-opacity="0.2" stroke="${CYN}" ${S}/>`,
  volume:
    `<polygon points="3 9 8 9 13 4.5 13 19.5 8 15 3 15 3 9" fill="${SKY}" fill-opacity="0.22" stroke="${SKY}" ${S}/>` +
    `<path d="M16.5 8.5a5 5 0 0 1 0 7" stroke="${CYN}" ${S}/>` +
    `<path d="M19.5 5.5a9 9 0 0 1 0 13" stroke="${EMR}" ${S}/>`,
  mute:
    `<polygon points="3 9 8 9 13 4.5 13 19.5 8 15 3 15 3 9" fill="${IND}" fill-opacity="0.18" stroke="${IND}" ${S}/>` +
    `<line x1="16.5" y1="9" x2="21.5" y2="15" stroke="${ROS}" ${S2}/>` +
    `<line x1="21.5" y1="9" x2="16.5" y2="15" stroke="${ORG}" ${S2}/>`,
  mic:
    `<rect x="9" y="2.5" width="6" height="11" rx="3" fill="${VIO}" fill-opacity="0.24" stroke="${VIO}" ${S}/>` +
    `<path d="M5.5 10.5a6.5 6.5 0 0 0 13 0" stroke="${CYN}" ${S}/>` +
    `<line x1="12" y1="17" x2="12" y2="21.5" stroke="${CYN}" ${S}/>` +
    `<line x1="8.5" y1="21.5" x2="15.5" y2="21.5" stroke="${IND}" ${S}/>`,
  headphones:
    `<path d="M3.5 14v-2a8.5 8.5 0 0 1 17 0v2" stroke="${IND}" ${S}/>` +
    `<rect x="3" y="13.5" width="4" height="6.5" rx="1.8" fill="${CYN}" fill-opacity="0.25" stroke="${CYN}" ${S}/>` +
    `<rect x="17" y="13.5" width="4" height="6.5" rx="1.8" fill="${VIO}" fill-opacity="0.25" stroke="${VIO}" ${S}/>`,
  music:
    `<path d="M9 18V5l12-2v13" stroke="${VIO}" ${S}/>` +
    `<circle cx="6.5" cy="18" r="2.5" fill="${PNK}" fill-opacity="0.26" stroke="${PNK}" ${S}/>` +
    `<circle cx="18.5" cy="16" r="2.5" fill="${CYN}" fill-opacity="0.26" stroke="${CYN}" ${S}/>`,
  sliders:
    `<line x1="4" y1="20" x2="4" y2="14" stroke="${IND}" ${S}/>` +
    `<line x1="4" y1="10" x2="4" y2="4" stroke="${IND}" ${S}/>` +
    `<line x1="12" y1="20" x2="12" y2="12" stroke="${CYN}" ${S}/>` +
    `<line x1="12" y1="8" x2="12" y2="4" stroke="${CYN}" ${S}/>` +
    `<line x1="20" y1="20" x2="20" y2="16" stroke="${VIO}" ${S}/>` +
    `<line x1="20" y1="12" x2="20" y2="4" stroke="${VIO}" ${S}/>` +
    `<circle cx="4" cy="12" r="2" fill="${AMB}" fill-opacity="0.3" stroke="${AMB}" ${S}/>` +
    `<circle cx="12" cy="10" r="2" fill="${CYN}" fill-opacity="0.3" stroke="${CYN}" ${S}/>` +
    `<circle cx="20" cy="14" r="2" fill="${PNK}" fill-opacity="0.3" stroke="${PNK}" ${S}/>`,
  pip:
    `<rect x="2.5" y="4" width="19" height="16" rx="2" fill="${IND}" fill-opacity="0.14" stroke="${IND}" ${S}/>` +
    `<rect x="11.5" y="11" width="8" height="6.5" rx="1.2" fill="${CYN}" fill-opacity="0.3" stroke="${CYN}" ${S}/>`,
  expand:
    `<polyline points="15 3 21 3 21 9" stroke="${CYN}" ${S}/>` +
    `<polyline points="9 21 3 21 3 15" stroke="${SKY}" ${S}/>` +
    `<line x1="21" y1="3" x2="14" y2="10" stroke="${CYN}" ${S}/>` +
    `<line x1="3" y1="21" x2="10" y2="14" stroke="${SKY}" ${S}/>`,
  minimize:
    `<polyline points="4 14 10 14 10 20" stroke="${SKY}" ${S}/>` +
    `<polyline points="20 10 14 10 14 4" stroke="${CYN}" ${S}/>` +
    `<line x1="14" y1="10" x2="21" y2="3" stroke="${CYN}" ${S}/>` +
    `<line x1="3" y1="21" x2="10" y2="14" stroke="${SKY}" ${S}/>`,
  cast:
    `<path d="M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6" stroke="${IND}" ${S}/>` +
    `<path d="M2 12a9 9 0 0 1 9 9" stroke="${CYN}" ${S}/>` +
    `<path d="M2 16a5 5 0 0 1 5 5" stroke="${SKY}" ${S}/>` +
    `<circle cx="3" cy="20" r="1.2" fill="${EMR}"/>`,

  // Awards, Status & Highlights
  crown:
    `<path d="m2.5 7 3.5 10h12l3.5-10-5.5 4.5L12 4.5 8 11.5 2.5 7Z" fill="${AMB}" fill-opacity="0.24" stroke="${AMB}" ${S}/>` +
    `<line x1="5.5" y1="20.5" x2="18.5" y2="20.5" stroke="${ORG}" ${S2}/>`,
  trophy:
    `<path d="M7 4h10v6a5 5 0 0 1-10 0V4Z" fill="${AMB}" fill-opacity="0.24" stroke="${AMB}" ${S}/>` +
    `<path d="M7 6H4a1 1 0 0 0-1 1v1a4 4 0 0 0 4 4" stroke="${ORG}" ${S}/>` +
    `<path d="M17 6h3a1 1 0 0 1 1 1v1a4 4 0 0 1-4 4" stroke="${ORG}" ${S}/>` +
    `<line x1="12" y1="15" x2="12" y2="20" stroke="${AMB}" ${S}/>` +
    `<line x1="8" y1="20" x2="16" y2="20" stroke="${ORG}" ${S2}/>`,
  star:
    `<polygon points="12 2.5 15 8.6 21.5 9.5 16.7 14.1 17.9 20.6 12 17.5 6.1 20.6 7.3 14.1 2.5 9.5 9 8.6 12 2.5" fill="${AMB}" fill-opacity="0.26" stroke="${AMB}" ${S}/>`,
  heart:
    `<path d="M12 20.5s-7.5-4.7-9.2-9.1C1.7 8.4 3.5 5 6.8 5c2 0 3.7 1.1 5.2 2.8C13.5 6.1 15.2 5 17.2 5c3.3 0 5.1 3.4 4 6.4-1.7 4.4-9.2 9.1-9.2 9.1Z" fill="${ROS}" fill-opacity="0.26" stroke="${ROS}" ${S}/>`,
  bookmark:
    `<path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.5L5 21V4.5a1 1 0 0 1 1-1Z" fill="${PNK}" fill-opacity="0.22" stroke="${PNK}" ${S}/>` +
    `<line x1="9" y1="8" x2="15" y2="8" stroke="${VIO}" ${S}/>`,
  flame:
    `<path d="M12 2.5c2.5 3.2 6.5 6.2 6.5 11.2a6.5 6.5 0 0 1-13 0c0-2.5 1.2-4.7 2.5-6.2.2 1.8 1.4 2.8 2.2 3-.6-2.8.3-5.8 1.8-8Z" fill="${ORG}" fill-opacity="0.26" stroke="${ORG}" ${S}/>` +
    `<path d="M12 12.5c1.5 1.4 2.2 2.7 2.2 4a2.2 2.2 0 0 1-4.4 0c0-1.3.7-2.6 2.2-4Z" fill="${AMB}" fill-opacity="0.45" stroke="${AMB}" ${S}/>`,
  bolt:
    `<polygon points="13 2 4 13.5 11.5 13.5 10.5 22 20 10.5 12.5 10.5 13 2" fill="${AMB}" fill-opacity="0.26" stroke="${AMB}" ${S}/>`,
  sparkle:
    `<path d="m12 2.5 2.1 6.4 6.4 2.1-6.4 2.1L12 19.5l-2.1-6.4-6.4-2.1 6.4-2.1L12 2.5Z" fill="${VIO}" fill-opacity="0.25" stroke="${VIO}" ${S}/>` +
    `<path d="m18.5 3.5.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z" fill="${CYN}"/>` +
    `<path d="m5.5 16.5.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6.6-1.6Z" fill="${AMB}"/>`,
  gem:
    `<polygon points="6 3.5 18 3.5 22 9.5 12 21 2 9.5 6 3.5" fill="${CYN}" fill-opacity="0.22" stroke="${CYN}" ${S}/>` +
    `<line x1="2" y1="9.5" x2="22" y2="9.5" stroke="${SKY}" ${S}/>` +
    `<polyline points="12 21 8.5 9.5 12 3.5 15.5 9.5 12 21" stroke="${VIO}" ${S}/>`,
  rocket:
    `<path d="M5 14c-1.5 1.5-2 4.5-2 7 2.5 0 5.5-.5 7-2" stroke="${ORG}" ${S}/>` +
    `<path d="M12 15 9 12c2.2-5 6.8-8.5 11.5-8.5 0 4.7-3.5 9.3-8.5 11.5Z" fill="${SKY}" fill-opacity="0.22" stroke="${SKY}" ${S}/>` +
    `<path d="M9 12H5.5L4 14.5 9 15" stroke="${VIO}" ${S}/>` +
    `<path d="M12 15v3.5L9.5 20 9 15" stroke="${VIO}" ${S}/>` +
    `<circle cx="15.5" cy="8.5" r="1.4" fill="${AMB}"/>`,
  flag:
    `<line x1="5" y1="3" x2="5" y2="21" stroke="${IND}" ${S2}/>` +
    `<path d="M5 4h13l-2.5 4.5L18 13H5V4Z" fill="${EMR}" fill-opacity="0.24" stroke="${EMR}" ${S}/>`,
  ticket:
    `<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8Z" fill="${AMB}" fill-opacity="0.2" stroke="${AMB}" ${S}/>` +
    `<line x1="9" y1="6.5" x2="9" y2="17.5" stroke="${ORG}" stroke-dasharray="2.5 2.5" ${S}/>`,

  // Security, Auth & Settings
  shield:
    `<path d="M12 2.5 4.5 5.8v5.7c0 5.1 3.2 8.7 7.5 10 4.3-1.3 7.5-4.9 7.5-10V5.8L12 2.5Z" fill="${EMR}" fill-opacity="0.2" stroke="${EMR}" ${S}/>` +
    `<polyline points="9 12 11.2 14.2 15.5 9.8" stroke="${CYN}" ${S2}/>`,
  lock:
    `<rect x="5" y="10.5" width="14" height="10" rx="2" fill="${ROS}" fill-opacity="0.2" stroke="${ROS}" ${S}/>` +
    `<path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" stroke="${AMB}" ${S}/>` +
    `<circle cx="12" cy="15.5" r="1.2" fill="${AMB}"/>`,
  unlock:
    `<rect x="5" y="10.5" width="14" height="10" rx="2" fill="${EMR}" fill-opacity="0.2" stroke="${EMR}" ${S}/>` +
    `<path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.6" stroke="${CYN}" ${S}/>` +
    `<circle cx="12" cy="15.5" r="1.2" fill="${CYN}"/>`,
  key:
    `<circle cx="8" cy="14" r="4.5" fill="${AMB}" fill-opacity="0.22" stroke="${AMB}" ${S}/>` +
    `<path d="m11.5 10.5 9-7" stroke="${ORG}" ${S}/>` +
    `<path d="m17 6 2.5 2.5M14.5 8.5 17 11" stroke="${CYN}" ${S}/>`,
  gear:
    `<circle cx="12" cy="12" r="3.2" fill="${CYN}" fill-opacity="0.24" stroke="${CYN}" ${S}/>` +
    `<path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z" stroke="${IND}" ${S}/>`,
  chart:
    `<rect x="3.5" y="13" width="4" height="7.5" rx="1" fill="${SKY}" fill-opacity="0.28" stroke="${SKY}" ${S}/>` +
    `<rect x="10" y="8" width="4" height="12.5" rx="1" fill="${VIO}" fill-opacity="0.28" stroke="${VIO}" ${S}/>` +
    `<rect x="16.5" y="3.5" width="4" height="17" rx="1" fill="${EMR}" fill-opacity="0.28" stroke="${EMR}" ${S}/>`,
  palette:
    `<path d="M12 3a9 9 0 1 0 0 18h1.5a2.2 2.2 0 0 0 1.6-3.7 2 2 0 0 1 1.5-3.3H18a3 3 0 0 0 3-3A8 8 0 0 0 12 3Z" fill="${VIO}" fill-opacity="0.18" stroke="${VIO}" ${S}/>` +
    `<circle cx="7.8" cy="10.5" r="1.2" fill="${ROS}"/>` +
    `<circle cx="11.2" cy="7.5" r="1.2" fill="${AMB}"/>` +
    `<circle cx="15.5" cy="8.5" r="1.2" fill="${EMR}"/>` +
    `<circle cx="8.5" cy="15" r="1.2" fill="${CYN}"/>`,
  power:
    `<path d="M18.4 6.6a9 9 0 1 1-12.8 0" stroke="${ROS}" ${S}/>` +
    `<line x1="12" y1="2.5" x2="12" y2="12" stroke="${CYN}" ${S2}/>`,

  // Files, Storage & Actions
  folder:
    `<path d="M3 6.5a2 2 0 0 1 2-2h4.6l2.1 2.2H19a2 2 0 0 1 2 2v9.3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6.5Z" fill="${AMB}" fill-opacity="0.2" stroke="${AMB}" ${S}/>` +
    `<line x1="3" y1="10.5" x2="21" y2="10.5" stroke="${ORG}" ${S}/>`,
  'folder-open':
    `<path d="M3 7a2 2 0 0 1 2-2h4.5l2 2H18a2 2 0 0 1 2 2v1.5H5.5L3 18.5V7Z" fill="${AMB}" fill-opacity="0.18" stroke="${AMB}" ${S}/>` +
    `<path d="M3 18.5 5.5 11H21l-2.3 7.5a1.5 1.5 0 0 1-1.4 1H4.4a1.4 1.4 0 0 1-1.4-1Z" fill="${ORG}" fill-opacity="0.22" stroke="${ORG}" ${S}/>`,
  save:
    `<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3h11.4L21 7.1V19.5a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 4 19.5v-15Z" fill="${SKY}" fill-opacity="0.18" stroke="${SKY}" ${S}/>` +
    `<rect x="7.5" y="13" width="9" height="8" rx="1" fill="${CYN}" fill-opacity="0.2" stroke="${CYN}" ${S}/>` +
    `<rect x="8" y="3" width="7" height="5" stroke="${IND}" ${S}/>`,
  package:
    `<path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7L12 2.5Z" fill="${ORG}" fill-opacity="0.18" stroke="${ORG}" ${S}/>` +
    `<polyline points="3.5 7 12 12 20.5 7" stroke="${AMB}" ${S}/>` +
    `<line x1="12" y1="12" x2="12" y2="21.5" stroke="${AMB}" ${S}/>`,
  download:
    `<path d="M12 3v12" stroke="${EMR}" ${S2}/>` +
    `<polyline points="7.5 11 12 15.5 16.5 11" stroke="${CYN}" ${S2}/>` +
    `<path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" stroke="${SKY}" ${S}/>`,
  upload:
    `<path d="M12 15V3" stroke="${SKY}" ${S2}/>` +
    `<polyline points="7.5 7.5 12 3 16.5 7.5" stroke="${CYN}" ${S2}/>` +
    `<path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" stroke="${IND}" ${S}/>`,
  refresh:
    `<path d="M21 12a9 9 0 0 0-9-9 9.7 9.7 0 0 0-6.7 2.7L3 8" stroke="${IND}" ${S}/>` +
    `<polyline points="3 3 3 8 8 8" stroke="${CYN}" ${S}/>` +
    `<path d="M3 12a9 9 0 0 0 9 9 9.7 9.7 0 0 0 6.7-2.7L21 16" stroke="${SKY}" ${S}/>` +
    `<polyline points="16 16 21 16 21 21" stroke="${EMR}" ${S}/>`,
  copy:
    `<rect x="9" y="9" width="11.5" height="11.5" rx="2" fill="${SKY}" fill-opacity="0.2" stroke="${SKY}" ${S}/>` +
    `<path d="M5 15H4a1.5 1.5 0 0 1-1.5-1.5V4A1.5 1.5 0 0 1 4 2.5h9.5A1.5 1.5 0 0 1 15 4v1" stroke="${IND}" ${S}/>`,
  link:
    `<path d="M10 13a5 5 0 0 0 7.1.4l2.4-2.4a5 5 0 0 0-7.1-7.1l-1.4 1.4" stroke="${CYN}" ${S}/>` +
    `<path d="M14 11a5 5 0 0 0-7.1-.4l-2.4 2.4a5 5 0 0 0 7.1 7.1l1.4-1.4" stroke="${SKY}" ${S}/>`,
  trash:
    `<polyline points="3.5 6 20.5 6" stroke="${ROS}" ${S}/>` +
    `<path d="M8.5 6V4a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 15.5 4v2" stroke="${ORG}" ${S}/>` +
    `<path d="M6 6l1 14a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 17 20l1-14" fill="${ROS}" fill-opacity="0.16" stroke="${ROS}" ${S}/>` +
    `<line x1="10" y1="10.5" x2="10" y2="16.5" stroke="${ORG}" ${S}/>` +
    `<line x1="14" y1="10.5" x2="14" y2="16.5" stroke="${ORG}" ${S}/>`,
  edit:
    `<path d="M12 20h9" stroke="${IND}" ${S}/>` +
    `<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" fill="${AMB}" fill-opacity="0.22" stroke="${AMB}" ${S}/>`,
  search:
    `<circle cx="10.5" cy="10.5" r="7" fill="${CYN}" fill-opacity="0.16" stroke="${CYN}" ${S}/>` +
    `<line x1="20.5" y1="20.5" x2="15.6" y2="15.6" stroke="${SKY}" ${S2}/>`,
  clean:
    `<path d="m14.5 3.5 6 6-9.5 9.5a2 2 0 0 1-1.4.6H5.5a1.5 1.5 0 0 1-1.1-.4L2.9 17.7a1.5 1.5 0 0 1 0-2.1L14.5 3.5Z" fill="${TEL}" fill-opacity="0.2" stroke="${TEL}" ${S}/>` +
    `<line x1="11" y1="7" x2="17" y2="13" stroke="${CYN}" ${S}/>` +
    `<line x1="13" y1="20" x2="21" y2="20" stroke="${AMB}" ${S}/>`,
  scissors:
    `<circle cx="6.5" cy="6.5" r="3" fill="${PNK}" fill-opacity="0.22" stroke="${PNK}" ${S}/>` +
    `<circle cx="6.5" cy="17.5" r="3" fill="${VIO}" fill-opacity="0.22" stroke="${VIO}" ${S}/>` +
    `<line x1="9" y1="8.5" x2="20" y2="19" stroke="${CYN}" ${S}/>` +
    `<line x1="9" y1="15.5" x2="20" y2="5" stroke="${SKY}" ${S}/>`,

  // Time, Devices & Network
  clock:
    `<circle cx="12" cy="12" r="9" fill="${SKY}" fill-opacity="0.16" stroke="${SKY}" ${S}/>` +
    `<polyline points="12 7 12 12 15.5 14" stroke="${CYN}" ${S2}/>`,
  hourglass:
    `<path d="M6 3h12M6 21h12" stroke="${IND}" ${S2}/>` +
    `<path d="M7 3v3.5a5 5 0 0 0 3 4.6l2 .9 2-.9a5 5 0 0 0 3-4.6V3" fill="${AMB}" fill-opacity="0.22" stroke="${AMB}" ${S}/>` +
    `<path d="M7 21v-3.5a5 5 0 0 1 3-4.6l2-.9 2 .9a5 5 0 0 1 3 4.6V21" fill="${CYN}" fill-opacity="0.18" stroke="${CYN}" ${S}/>`,
  calendar:
    `<rect x="3" y="4.5" width="18" height="16.5" rx="2" fill="${IND}" fill-opacity="0.16" stroke="${IND}" ${S}/>` +
    `<line x1="3" y1="9.5" x2="21" y2="9.5" stroke="${CYN}" ${S}/>` +
    `<line x1="8" y1="2.5" x2="8" y2="6.5" stroke="${VIO}" ${S2}/>` +
    `<line x1="16" y1="2.5" x2="16" y2="6.5" stroke="${VIO}" ${S2}/>` +
    `<circle cx="8.5" cy="14" r="1.1" fill="${AMB}"/>` +
    `<circle cx="12" cy="14" r="1.1" fill="${EMR}"/>` +
    `<circle cx="15.5" cy="14" r="1.1" fill="${CYN}"/>`,
  globe:
    `<circle cx="12" cy="12" r="9" fill="${EMR}" fill-opacity="0.15" stroke="${EMR}" ${S}/>` +
    `<ellipse cx="12" cy="12" rx="4.2" ry="9" stroke="${CYN}" ${S}/>` +
    `<line x1="3" y1="12" x2="21" y2="12" stroke="${SKY}" ${S}/>`,
  monitor:
    `<rect x="2.5" y="3.5" width="19" height="13" rx="2" fill="${SKY}" fill-opacity="0.18" stroke="${SKY}" ${S}/>` +
    `<line x1="8.5" y1="20.5" x2="15.5" y2="20.5" stroke="${CYN}" ${S2}/>` +
    `<line x1="12" y1="16.5" x2="12" y2="20.5" stroke="${IND}" ${S}/>`,
  smartphone:
    `<rect x="6" y="2.5" width="12" height="19" rx="2.5" fill="${CYN}" fill-opacity="0.18" stroke="${CYN}" ${S}/>` +
    `<line x1="10.5" y1="18" x2="13.5" y2="18" stroke="${EMR}" ${S2}/>` +
    `<line x1="10" y1="5.5" x2="14" y2="5.5" stroke="${IND}" ${S}/>`,
  gamepad:
    `<path d="M6.5 8h11a4.5 4.5 0 0 1 4.4 5.4l-.8 3.6a2.5 2.5 0 0 1-4.3 1l-2.3-2.5h-5L7.2 18a2.5 2.5 0 0 1-4.3-1l-.8-3.6A4.5 4.5 0 0 1 6.5 8Z" fill="${VIO}" fill-opacity="0.18" stroke="${VIO}" ${S}/>` +
    `<path d="M7.5 11v4M5.5 13h4" stroke="${CYN}" ${S}/>` +
    `<circle cx="15.5" cy="12" r="1" fill="${AMB}"/>` +
    `<circle cx="17.5" cy="14" r="1" fill="${EMR}"/>`,
  radio:
    `<circle cx="12" cy="12" r="2.2" fill="${CYN}" stroke="${CYN}" ${S}/>` +
    `<path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7" stroke="${SKY}" ${S}/>` +
    `<path d="M5.5 5.5a9.5 9.5 0 0 0 0 13M18.5 5.5a9.5 9.5 0 0 1 0 13" stroke="${IND}" ${S}/>`,
  magnet:
    `<path d="M5 4v7.5a7 7 0 0 0 14 0V4h-3.8v7.5a3.2 3.2 0 0 1-6.4 0V4H5Z" fill="${ROS}" fill-opacity="0.2" stroke="${ROS}" ${S}/>` +
    `<line x1="5" y1="8" x2="8.8" y2="8" stroke="${CYN}" ${S2}/>` +
    `<line x1="15.2" y1="8" x2="19" y2="8" stroke="${CYN}" ${S2}/>`,

  // Notifications, Checks & Feedback
  bell:
    `<path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7.5-2.5 7.5h17S18 15 18 9Z" fill="${AMB}" fill-opacity="0.22" stroke="${AMB}" ${S}/>` +
    `<path d="M10.3 20a2 2 0 0 0 3.4 0" stroke="${ORG}" ${S}/>`,
  check:
    `<polyline points="4.5 12.5 9.5 17.5 19.5 6.5" stroke="${EMR}" ${S2}/>`,
  'check-circle':
    `<circle cx="12" cy="12" r="9" fill="${EMR}" fill-opacity="0.18" stroke="${EMR}" ${S}/>` +
    `<polyline points="8.2 12.2 10.8 14.8 16 9.2" stroke="${CYN}" ${S2}/>`,
  close:
    `<line x1="18" y1="6" x2="6" y2="18" stroke="${ROS}" ${S2}/>` +
    `<line x1="6" y1="6" x2="18" y2="18" stroke="${ORG}" ${S2}/>`,
  plus:
    `<line x1="12" y1="5" x2="12" y2="19" stroke="${EMR}" ${S2}/>` +
    `<line x1="5" y1="12" x2="19" y2="12" stroke="${CYN}" ${S2}/>`,
  minus:
    `<line x1="5" y1="12" x2="19" y2="12" stroke="${ORG}" ${S2}/>`,
  info:
    `<circle cx="12" cy="12" r="9" fill="${SKY}" fill-opacity="0.18" stroke="${SKY}" ${S}/>` +
    `<line x1="12" y1="11" x2="12" y2="16" stroke="${CYN}" ${S2}/>` +
    `<circle cx="12" cy="8" r="1" fill="${AMB}"/>`,
  warning:
    `<path d="M10.3 3.8 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0Z" fill="${AMB}" fill-opacity="0.22" stroke="${AMB}" ${S}/>` +
    `<line x1="12" y1="9.5" x2="12" y2="14" stroke="${ORG}" ${S2}/>` +
    `<circle cx="12" cy="17.2" r="1" fill="${ROS}"/>`,
  ban:
    `<circle cx="12" cy="12" r="9" fill="${ROS}" fill-opacity="0.16" stroke="${ROS}" ${S}/>` +
    `<line x1="5.8" y1="5.8" x2="18.2" y2="18.2" stroke="${ORG}" ${S2}/>`,
  'thumbs-up':
    `<path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3Zm0 0 3.6-7.2a1.5 1.5 0 0 1 2.8.7V9h5.2a2 2 0 0 1 2 2.3l-1.1 7A2 2 0 0 1 17.5 20H7" fill="${EMR}" fill-opacity="0.2" stroke="${EMR}" ${S}/>`,
  'thumbs-down':
    `<path d="M7 13V4H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h3Zm0 0 3.6 7.2a1.5 1.5 0 0 0 2.8-.7V15h5.2a2 2 0 0 0 2-2.3l-1.1-7A2 2 0 0 0 17.5 4H7" fill="${ROS}" fill-opacity="0.2" stroke="${ROS}" ${S}/>`,
  scale:
    `<line x1="12" y1="4" x2="12" y2="20" stroke="${IND}" ${S}/>` +
    `<line x1="7" y1="20" x2="17" y2="20" stroke="${IND}" ${S2}/>` +
    `<line x1="4.5" y1="7" x2="19.5" y2="7" stroke="${SKY}" ${S}/>` +
    `<path d="M4.5 7 2.5 13a3 3 0 0 0 5.5 0L6 7" fill="${AMB}" fill-opacity="0.2" stroke="${AMB}" ${S}/>` +
    `<path d="M18 7l-2 6a3 3 0 0 0 5.5 0L19.5 7" fill="${CYN}" fill-opacity="0.2" stroke="${CYN}" ${S}/>`,

  // Visual, Theme & Light
  camera:
    `<path d="M3 8.5a2 2 0 0 1 2-2h2.5L9.2 4.5h5.6l1.7 2H19a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8.5Z" fill="${IND}" fill-opacity="0.18" stroke="${IND}" ${S}/>` +
    `<circle cx="12" cy="13" r="3.5" fill="${CYN}" fill-opacity="0.24" stroke="${CYN}" ${S}/>`,
  image:
    `<rect x="3" y="4" width="18" height="16" rx="2" fill="${SKY}" fill-opacity="0.16" stroke="${SKY}" ${S}/>` +
    `<circle cx="8.5" cy="9" r="1.6" fill="${AMB}"/>` +
    `<polyline points="21 15.5 16 10.5 7 19.5" stroke="${EMR}" ${S}/>`,
  moon:
    `<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" fill="${IND}" fill-opacity="0.24" stroke="${IND}" ${S}/>` +
    `<circle cx="17" cy="6" r="1" fill="${AMB}"/>`,
  sun:
    `<circle cx="12" cy="12" r="4.5" fill="${AMB}" fill-opacity="0.3" stroke="${AMB}" ${S}/>` +
    `<path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke="${ORG}" ${S}/>`,
  lightbulb:
    `<path d="M9 18h6M10 21h4" stroke="${IND}" ${S}/>` +
    `<path d="M12 3a6 6 0 0 0-3.5 10.9c.7.5 1 1.2 1 2.1h5c0-.9.3-1.6 1-2.1A6 6 0 0 0 12 3Z" fill="${AMB}" fill-opacity="0.28" stroke="${AMB}" ${S}/>`,
  eye:
    `<path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z" fill="${SKY}" fill-opacity="0.16" stroke="${SKY}" ${S}/>` +
    `<circle cx="12" cy="12" r="3" fill="${CYN}" fill-opacity="0.32" stroke="${CYN}" ${S}/>`,
  droplet:
    `<path d="M12 3.2 6.2 11a7 7 0 1 0 11.6 0L12 3.2Z" fill="${SKY}" fill-opacity="0.24" stroke="${CYN}" ${S}/>`,
  square:
    `<rect x="4" y="4" width="16" height="16" rx="2.5" fill="${IND}" fill-opacity="0.35" stroke="${IND}" ${S}/>`,

  // Social, Chat & AI
  users:
    `<path d="M16 20.5v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" fill="${IND}" fill-opacity="0.16" stroke="${IND}" ${S}/>` +
    `<circle cx="9" cy="7.5" r="3.5" fill="${CYN}" fill-opacity="0.22" stroke="${CYN}" ${S}/>` +
    `<path d="M22 20.5v-2a3.8 3.8 0 0 0-3-3.7" stroke="${VIO}" ${S}/>` +
    `<path d="M15.5 4.2a3.5 3.5 0 0 1 0 6.6" stroke="${VIO}" ${S}/>`,
  user:
    `<path d="M4 20.5v-2a4.5 4.5 0 0 1 4.5-4.5h7A4.5 4.5 0 0 1 20 18.5v2" fill="${IND}" fill-opacity="0.18" stroke="${IND}" ${S}/>` +
    `<circle cx="12" cy="7.5" r="4" fill="${CYN}" fill-opacity="0.24" stroke="${CYN}" ${S}/>`,
  chat:
    `<path d="M20.5 11.5a7.5 7.5 0 0 1-7.5 7.5c-1.4 0-2.8-.4-4-1.1L3.5 19.5l1.6-4.7A7.5 7.5 0 1 1 20.5 11.5Z" fill="${SKY}" fill-opacity="0.18" stroke="${SKY}" ${S}/>` +
    `<circle cx="9.2" cy="11.5" r="1" fill="${CYN}"/>` +
    `<circle cx="12.8" cy="11.5" r="1" fill="${VIO}"/>` +
    `<circle cx="16.4" cy="11.5" r="1" fill="${PNK}"/>`,
  smile:
    `<circle cx="12" cy="12" r="9" fill="${AMB}" fill-opacity="0.18" stroke="${AMB}" ${S}/>` +
    `<path d="M8.5 14.5c1 1.5 2.2 2.2 3.5 2.2s2.5-.7 3.5-2.2" stroke="${ORG}" ${S}/>` +
    `<circle cx="9" cy="10" r="1" fill="${IND}"/>` +
    `<circle cx="15" cy="10" r="1" fill="${IND}"/>`,
  send:
    `<polygon points="21 3 14.5 21 11 13 3 9.5 21 3" fill="${CYN}" fill-opacity="0.24" stroke="${CYN}" ${S}/>` +
    `<line x1="21" y1="3" x2="11" y2="13" stroke="${SKY}" ${S}/>`,
  'paper-plane':
    `<polygon points="21.5 3.5 14.5 20.5 11 13 3.5 9.5 21.5 3.5" fill="${SKY}" fill-opacity="0.24" stroke="${SKY}" ${S}/>` +
    `<line x1="21.5" y1="3.5" x2="11" y2="13" stroke="${CYN}" ${S}/>`,
  pin:
    `<path d="m14.5 3.5 6 6-3 3-1.5-.5-3.5 3.5-.5 2.5-1.5 1.5-4.5-4.5-3 3 3-3-4.5-4.5L3 9l2.5-.5L9 5l-.5-1.5 3-3Z" fill="${ROS}" fill-opacity="0.22" stroke="${ROS}" ${S}/>` +
    `<line x1="3.5" y1="20.5" x2="8.5" y2="15.5" stroke="${AMB}" ${S2}/>`,
  reply:
    `<polyline points="9 14 4 9 9 4" stroke="${CYN}" ${S2}/>` +
    `<path d="M20 20v-6a5 5 0 0 0-5-5H4" stroke="${SKY}" ${S}/>`,
  quote:
    `<path d="M4.5 12h4.5v5.5H4.5V12Zm0 0c0-3.2 1.8-5.5 4.8-6.5" fill="${VIO}" fill-opacity="0.22" stroke="${VIO}" ${S}/>` +
    `<path d="M14.5 12H19v5.5h-4.5V12Zm0 0c0-3.2 1.8-5.5 4.8-6.5" fill="${CYN}" fill-opacity="0.22" stroke="${CYN}" ${S}/>`,
  brain:
    `<path d="M9.5 4a3.5 3.5 0 0 0-3.4 2.8A3.2 3.2 0 0 0 4 9.8c0 1.2.6 2.2 1.5 2.8a3.2 3.2 0 0 0 .5 4.4A3.5 3.5 0 0 0 12 19.5V4.5A3 3 0 0 0 9.5 4Z" fill="${VIO}" fill-opacity="0.22" stroke="${VIO}" ${S}/>` +
    `<path d="M14.5 4a3.5 3.5 0 0 1 3.4 2.8A3.2 3.2 0 0 1 20 9.8c0 1.2-.6 2.2-1.5 2.8a3.2 3.2 0 0 1-.5 4.4A3.5 3.5 0 0 1 12 19.5V4.5A3 3 0 0 1 14.5 4Z" fill="${CYN}" fill-opacity="0.2" stroke="${CYN}" ${S}/>`,
  compass:
    `<circle cx="12" cy="12" r="9" fill="${SKY}" fill-opacity="0.16" stroke="${SKY}" ${S}/>` +
    `<polygon points="15.8 8.2 13.6 13.6 8.2 15.8 10.4 10.4 15.8 8.2" fill="${ROS}" fill-opacity="0.3" stroke="${AMB}" ${S}/>`,
  book:
    `<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z" fill="${SKY}" fill-opacity="0.2" stroke="${SKY}" ${S}/>` +
    `<path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5A2.5 2.5 0 0 1 20 22V5.5Z" fill="${VIO}" fill-opacity="0.2" stroke="${VIO}" ${S}/>`,
  tag:
    `<path d="M20.5 13.2 12.2 21.5a2 2 0 0 1-2.8 0L3 15.1V4.5A1.5 1.5 0 0 1 4.5 3h10.6l5.4 5.4a2 2 0 0 1 0 2.8Z" fill="${TEL}" fill-opacity="0.2" stroke="${TEL}" ${S}/>` +
    `<circle cx="8" cy="8" r="1.4" fill="${AMB}"/>`,
  list:
    `<line x1="9" y1="6.5" x2="20" y2="6.5" stroke="${SKY}" ${S}/>` +
    `<line x1="9" y1="12" x2="20" y2="12" stroke="${CYN}" ${S}/>` +
    `<line x1="9" y1="17.5" x2="20" y2="17.5" stroke="${VIO}" ${S}/>` +
    `<circle cx="4.8" cy="6.5" r="1.2" fill="${AMB}"/>` +
    `<circle cx="4.8" cy="12" r="1.2" fill="${EMR}"/>` +
    `<circle cx="4.8" cy="17.5" r="1.2" fill="${PNK}"/>`,
  'list-ordered':
    `<line x1="10" y1="6.5" x2="20" y2="6.5" stroke="${SKY}" ${S}/>` +
    `<line x1="10" y1="12" x2="20" y2="12" stroke="${CYN}" ${S}/>` +
    `<line x1="10" y1="17.5" x2="20" y2="17.5" stroke="${VIO}" ${S}/>` +
    `<path d="M4.5 5.5 6 4.5V9M4 12.2c.6-.7 2-.7 2 .3 0 .8-2 1.8-2 2.5h2.4M4 17.5h2.2l-1.2 1.2c1 .2 1.2 1.5-.8 1.8" stroke="${AMB}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  grid:
    `<rect x="3.5" y="3.5" width="7" height="7" rx="1.5" fill="${SKY}" fill-opacity="0.22" stroke="${SKY}" ${S}/>` +
    `<rect x="13.5" y="3.5" width="7" height="7" rx="1.5" fill="${VIO}" fill-opacity="0.22" stroke="${VIO}" ${S}/>` +
    `<rect x="3.5" y="13.5" width="7" height="7" rx="1.5" fill="${EMR}" fill-opacity="0.22" stroke="${EMR}" ${S}/>` +
    `<rect x="13.5" y="13.5" width="7" height="7" rx="1.5" fill="${AMB}" fill-opacity="0.22" stroke="${AMB}" ${S}/>`,
  layers:
    `<polygon points="12 3 21 7.8 12 12.5 3 7.8 12 3" fill="${VIO}" fill-opacity="0.24" stroke="${VIO}" ${S}/>` +
    `<polyline points="3 12.5 12 17.2 21 12.5" stroke="${CYN}" ${S}/>` +
    `<polyline points="3 17 12 21.5 21 17" stroke="${SKY}" ${S}/>`,
  dice:
    `<rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="${VIO}" fill-opacity="0.2" stroke="${VIO}" ${S}/>` +
    `<circle cx="8.5" cy="8.5" r="1.2" fill="${AMB}"/>` +
    `<circle cx="15.5" cy="8.5" r="1.2" fill="${CYN}"/>` +
    `<circle cx="12" cy="12" r="1.2" fill="${PNK}"/>` +
    `<circle cx="8.5" cy="15.5" r="1.2" fill="${EMR}"/>` +
    `<circle cx="15.5" cy="15.5" r="1.2" fill="${SKY}"/>`,
  ghost:
    `<path d="M5 19.5v-8a7 7 0 0 1 14 0v8l-2.3-1.8-2.3 1.8-2.4-1.8-2.4 1.8-2.3-1.8L5 19.5Z" fill="${VIO}" fill-opacity="0.22" stroke="${VIO}" ${S}/>` +
    `<circle cx="9.5" cy="11" r="1.1" fill="${CYN}"/>` +
    `<circle cx="14.5" cy="11" r="1.1" fill="${CYN}"/>`,
  sword:
    `<path d="M19.5 4.5 14 5.5 6.5 13l4.5 4.5 7.5-7.5 1-5.5Z" fill="${SKY}" fill-opacity="0.22" stroke="${SKY}" ${S}/>` +
    `<path d="m5 11.5 7.5 7.5" stroke="${AMB}" ${S2}/>` +
    `<path d="M7.5 16.5 4.5 19.5" stroke="${ORG}" ${S2}/>`,
  target:
    `<circle cx="12" cy="12" r="9" stroke="${ROS}" ${S}/>` +
    `<circle cx="12" cy="12" r="5" fill="${AMB}" fill-opacity="0.18" stroke="${AMB}" ${S}/>` +
    `<circle cx="12" cy="12" r="1.8" fill="${CYN}"/>`,
  filter:
    `<polygon points="3 4.5 21 4.5 14 13 14 19.5 10 21 10 13 3 4.5" fill="${SKY}" fill-opacity="0.2" stroke="${SKY}" ${S}/>` +
    `<line x1="6" y1="4.5" x2="18" y2="4.5" stroke="${CYN}" ${S2}/>`,

  // Chevrons & Arrows
  'chevron-left':
    `<polyline points="15 6 9 12 15 18" stroke="${SKY}" ${S2}/>`,
  'chevron-right':
    `<polyline points="9 6 15 12 9 18" stroke="${SKY}" ${S2}/>`,
  'chevron-up':
    `<polyline points="6 15 12 9 18 15" stroke="${SKY}" ${S2}/>`,
  'chevron-down':
    `<polyline points="6 9 12 15 18 9" stroke="${IND}" ${S2}/>`,
  'arrow-right':
    `<line x1="4.5" y1="12" x2="19.5" y2="12" stroke="${CYN}" ${S2}/>` +
    `<polyline points="13.5 6 19.5 12 13.5 18" stroke="${SKY}" ${S2}/>`,
  'arrow-down':
    `<line x1="12" y1="4.5" x2="12" y2="19.5" stroke="${CYN}" ${S2}/>` +
    `<polyline points="6 13.5 12 19.5 18 13.5" stroke="${SKY}" ${S2}/>`,

  // Status Dots
  'dot-live':
    `<circle cx="12" cy="12" r="8" fill="${EMR}" fill-opacity="0.24" stroke="${EMR}" stroke-width="1.6"/>` +
    `<circle cx="12" cy="12" r="4.2" fill="${EMR}"/>`,
  'dot-idle':
    `<circle cx="12" cy="12" r="7" fill="${IND}" fill-opacity="0.18" stroke="${IND}" stroke-width="1.8"/>` +
    `<circle cx="12" cy="12" r="3" fill="${SKY}" fill-opacity="0.7"/>`,
  'dot-error':
    `<circle cx="12" cy="12" r="8" fill="${ROS}" fill-opacity="0.24" stroke="${ROS}" stroke-width="1.6"/>` +
    `<circle cx="12" cy="12" r="4.2" fill="${ROS}"/>`,
  'dot-warn':
    `<circle cx="12" cy="12" r="8" fill="${AMB}" fill-opacity="0.24" stroke="${AMB}" stroke-width="1.6"/>` +
    `<circle cx="12" cy="12" r="4.2" fill="${AMB}"/>`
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

export function stormIcon(name, size = 15, className = '') {
  const key = String(name || 'sparkle').trim().toLowerCase();
  const resolved = ICON_PATHS[key] ? key : (ICON_ALIASES[key] || 'sparkle');
  const body = ICON_PATHS[resolved] || ICON_PATHS.sparkle;
  const px = Number.isFinite(Number(size)) && Number(size) > 0 ? Math.round(Number(size)) : 15;
  const extra = className ? ` ${String(className).replace(/[^a-zA-Z0-9 _-]/g, '').trim()}` : '';
  return `<svg class="storm-ico${extra}" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${body}</svg>`;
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
}
