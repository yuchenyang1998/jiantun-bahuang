import { getQuality } from '../config/qualities';
import { SWORD_TYPES } from '../config/swordTypes';
import type { QualityTier, SwordElement } from '../types';

export const ICONS = {
  spiritStone: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 2.2L19.2 8.8L12 21.8L4.8 8.8L12 2.2Z" fill="url(#stoneGrad)" stroke="#ffe7a3" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M12 2.2L14.8 8.8L12 21.8L9.2 8.8L12 2.2Z" fill="rgba(255,255,255,0.28)"/>
    <path d="M4.8 8.8H19.2" stroke="#fff2c2" stroke-width="1.1" opacity="0.75"/>
    <defs>
      <linearGradient id="stoneGrad" x1="5" y1="3" x2="19" y2="21" gradientUnits="userSpaceOnUse">
        <stop stop-color="#8cf7ee"/>
        <stop offset="0.52" stop-color="#35bfb8"/>
        <stop offset="1" stop-color="#176a75"/>
      </linearGradient>
    </defs>
  </svg>`,

  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3.4"/>
    <path d="M12 2.8v2.2M12 19v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.8 12H5M19 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>
  </svg>`,

  pause: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="6.5" y="5" width="3.8" height="14" rx="1.6"/>
    <rect x="13.7" y="5" width="3.8" height="14" rx="1.6"/>
  </svg>`,

  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
    <path d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5"/>
  </svg>`,

  sword: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M19.5 4.5L10 14M19.5 4.5L14 4.5L7.5 11L13 16.5L19.5 10V4.5Z"/>
    <path d="M6.2 12.2L11.8 17.8"/>
    <path d="M4.5 19.5L8.4 15.6"/>
  </svg>`,

  cultivator: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="7.2" r="3.2"/>
    <path d="M9.4 4.4H14.6"/>
    <path d="M5.5 19.8C6.2 15.2 8.7 13 12 13C15.3 13 17.8 15.2 18.5 19.8"/>
    <path d="M9.6 13.4L12 17.4L14.4 13.4"/>
  </svg>`,

  furnace: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M6 10.5H18L16.8 17.2C16.5 18.7 15.1 19.8 13.5 19.8H10.5C8.9 19.8 7.5 18.7 7.2 17.2L6 10.5Z"/>
    <path d="M8.5 19.8L7.2 21.5M15.5 19.8L16.8 21.5"/>
    <path d="M9.2 7.8C9.2 5.9 10.8 4.8 12 3.2C13.4 4.9 14.8 6 14.8 7.8C14.8 9.2 13.6 10.2 12 10.2C10.4 10.2 9.2 9.2 9.2 7.8Z"/>
  </svg>`,

  codex: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M5.5 4.8C5.5 3.8 6.3 3 7.3 3H18.5V19H7.3C6.3 19 5.5 19.8 5.5 20.8V4.8Z"/>
    <path d="M5.5 20.5C5.5 19.4 6.4 18.8 7.5 18.8H18.5"/>
    <path d="M9.5 7.5H15.2M9.5 11.2H14.2M9.5 14.8H12.8"/>
  </svg>`,

  trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M7.5 4.5H16.5V9.8C16.5 12.6 14.5 14.8 12 14.8C9.5 14.8 7.5 12.6 7.5 9.8V4.5Z"/>
    <path d="M7.5 6.5H4.5V8.8C4.5 10.4 5.7 11.5 7.5 11.5"/>
    <path d="M16.5 6.5H19.5V8.8C19.5 10.4 18.3 11.5 16.5 11.5"/>
    <path d="M12 14.8V19M8.5 19.5H15.5"/>
  </svg>`,

  skillDash: `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <path d="M6 21L15.5 11.5M10 22.5L22.5 5.5L13 12.5L16.5 14.5L10 22.5Z" stroke="#fff6d6" stroke-width="1.8" stroke-linejoin="round" fill="rgba(94,232,220,0.35)"/>
    <path d="M4.5 13.5H9.5M6 9.5H11" stroke="#68f0e4" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`,

  skillBurst: `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <circle cx="14" cy="14" r="7.5" stroke="#ffd86b" stroke-width="1.5" stroke-dasharray="3.5 2.5"/>
    <path d="M14 2.8V8.5M14 19.5V25.2M2.8 14H8.5M19.5 14H25.2M6.2 6.2L10 10M18 18L21.8 21.8M21.8 6.2L18 10M10 18L6.2 21.8" stroke="#fff3c4" stroke-width="1.7" stroke-linecap="round"/>
    <circle cx="14" cy="14" r="2.6" fill="#ffd86b"/>
  </svg>`,

  skillShield: `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <path d="M14 3.5L22.5 7V13.8C22.5 18.9 18.8 22.8 14 24.5C9.2 22.8 5.5 18.9 5.5 13.8V7L14 3.5Z" fill="rgba(123,232,255,0.22)" stroke="#8cf3ff" stroke-width="1.8" stroke-linejoin="round"/>
    <circle cx="14" cy="13.5" r="4" stroke="#fff7d6" stroke-width="1.4"/>
    <path d="M14 9.5V17.5M10 13.5H18" stroke="#8cf3ff" stroke-width="1.2"/>
  </svg>`,

  crown: `<svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <path d="M5 25.5L8.2 12L14.5 17.5L18 8.5L21.5 17.5L27.8 12L31 25.5H5Z" fill="rgba(245,208,111,0.28)" stroke="#ffd859" stroke-width="2" stroke-linejoin="round"/>
    <path d="M6.5 29.5H29.5" stroke="#ffd859" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="18" cy="7.5" r="2.2" fill="#fff4c4"/>
  </svg>`,

  crossedSwords: `<svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <path d="M8 28L27 9M27 9H21.5M27 9V14.5" stroke="#ff7a90" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M28 28L9 9M9 9H14.5M9 9V14.5" stroke="#f5d06f" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M11 21L15 25M25 21L21 25" stroke="#eef7f9" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  check: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4.5 10.5L8.3 14.2L15.8 6.2"/>
  </svg>`,

  lock: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="4.5" y="9" width="11" height="8" rx="2"/>
    <path d="M7 9V6.5C7 4.8 8.3 3.5 10 3.5C11.7 3.5 13 4.8 13 6.5V9"/>
  </svg>`,

  volumeOn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M11 5.5L6.5 9.2H3.5V14.8H6.5L11 18.5V5.5Z"/>
    <path d="M15.2 8.8C16.4 9.9 16.4 14.1 15.2 15.2"/>
    <path d="M18.2 6.4C20.5 8.8 20.5 15.2 18.2 17.6"/>
  </svg>`,

  volumeOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M11 5.5L6.5 9.2H3.5V14.8H6.5L11 18.5V5.5Z"/>
    <path d="M16 9.5L21 14.5M21 9.5L16 14.5"/>
  </svg>`,
} as const;

export function renderSwordMiniatureSvg(quality: QualityTier, element: SwordElement): string {
  const q = getQuality(quality);
  const el = SWORD_TYPES[element];
  const accent = element === 'standard' || element === 'saber' ? q.colorHex : el.accentHex;
  const scale = [0.76, 0.84, 0.92, 1.0, 1.08, 1.14, 1.2][quality];
  const isSaber = element === 'saber' || element === 'heavy' || element === 'ice' || element === 'fire' || element === 'vampire';
  const bw = element === 'heavy' ? 6.2 : 3.4 + quality * 0.35;

  const bladeSvg = isSaber
    ? `<path d="M-2.8,7 Q-4,-5 1.8,-16 Q${bw * 1.55},-6 ${bw * 1.1},3 Q${bw * 0.8},7 2.8,7 Z" fill="${q.colorHex}" stroke="${q.coreHex}" stroke-width="0.9"/>
       ${element === 'heavy' ? '<circle cx="-5.2" cy="-7" r="1.7" stroke="#ffd859" stroke-width="1.2"/><circle cx="-5.5" cy="-1" r="1.7" stroke="#ffd859" stroke-width="1.2"/>' : ''}`
    : `<polygon points="0,-16 ${bw},-5 ${bw * 0.82},7 -${bw * 0.82},7 -${bw},-5" fill="${q.colorHex}" stroke="${q.coreHex}" stroke-width="0.9"/>
       <line x1="0" y1="-14" x2="0" y2="6" stroke="#ffffff" stroke-width="1.2" opacity="0.9"/>`;

  const guardPath =
    isSaber && quality <= 2
      ? `<ellipse cx="0" cy="7.5" rx="6.5" ry="2.2" fill="#f0c85c"/>`
      : quality === 0
        ? `<rect x="-6.5" y="6.5" width="13" height="2.6" rx="1" fill="#a2b3bd"/>`
        : quality <= 2
          ? `<path d="M-8.5,6 Q0,10 8.5,6 L6.8,9 Q0,11 -6.8,9 Z" fill="${accent}"/>`
          : `<path d="M-12,3 Q-5,7 0,5 Q5,7 12,3 L9.5,9.5 Q0,11.5 -9.5,9.5 Z" fill="#ffd970"/>`;
  const halo =
    quality >= 5
      ? `<circle cx="0" cy="6" r="${quality === 6 ? 11.5 : 9.2}" stroke="${quality === 6 ? '#ffe278' : '#ff7a98'}" stroke-width="1.3" opacity="0.85"/>`
      : '';

  return `<svg viewBox="0 0 44 44" fill="none" aria-hidden="true">
    <g transform="translate(22 22) rotate(36) scale(${scale})">
      ${halo}
      ${bladeSvg}
      ${guardPath}
      <rect x="-1.6" y="9" width="3.2" height="5.8" rx="1" fill="${isSaber ? '#7a1f1c' : '#182a38'}" stroke="${accent}" stroke-width="0.8"/>
      ${
        isSaber
          ? `<circle cx="0" cy="16.8" r="2.5" stroke="#ffd859" stroke-width="1.3"/>`
          : `<circle cx="0" cy="16.2" r="2.0" fill="${q.colorHex}"/>`
      }
    </g>
  </svg>`;
}

export function renderTalentSealSvg(applyKey: string, rarityColor: string): string {
  const glyphMap: Record<string, string> = {
    orbitSpeed: '旋',
    orbitRadius: '域',
    swordAtk: '锋',
    swordDurability: '坚',
    moveSpeed: '风',
    magnetRange: '聚',
    maxHp: '元',
    dashCd: '闪',
    burstPower: '震',
    vampireAura: '噬',
    thunderChain: '雷',
    iceChill: '霜',
    fireBurn: '炎',
    heavyGuard: '岳',
    synthesisBoost: '炉',
    devourFrenzy: '狂',
    giantKiller: '逆',
    spawnEliteSwords: '仙',
  };
  const ch = glyphMap[applyKey] ?? '剑';
  return `<div class="talent-seal" style="border-color:${rarityColor}; color:${rarityColor}; box-shadow: 0 0 16px ${rarityColor}33;">
    <span>${ch}</span>
  </div>`;
}
