import type { QualityConfig, QualityTier } from '../types';

export const QUALITIES: readonly QualityConfig[] = [
  {
    tier: 0,
    id: 'mortal',
    name: '凡品',
    shortName: '凡',
    colorHex: '#e6edf3',
    colorInt: 0xe6edf3,
    glowHex: '#9eb6c7',
    glowInt: 0x9eb6c7,
    coreHex: '#ffffff',
    atkMult: 1.0,
    durabilityMult: 1.0,
    powerValue: 10,
    scale: 0.92,
    spawnWeight: 48,
    trailAlpha: 0.16,
    lore: '初入仙途所佩百炼青钢飞剑，虽无灵韵，聚沙成塔亦可成阵。',
  },
  {
    tier: 1,
    id: 'spirit',
    name: '灵品',
    shortName: '灵',
    colorHex: '#4be39b',
    colorInt: 0x4be39b,
    glowHex: '#1ea96d',
    glowInt: 0x1ea96d,
    coreHex: '#d7ffec',
    atkMult: 1.45,
    durabilityMult: 1.4,
    powerValue: 24,
    scale: 1.0,
    spawnWeight: 26,
    trailAlpha: 0.28,
    lore: '温养于灵脉之中的青竹翠灵剑，剑锋吐纳灵气，御使轻盈。',
  },
  {
    tier: 2,
    id: 'profound',
    name: '玄品',
    shortName: '玄',
    colorHex: '#48b8ff',
    colorInt: 0x48b8ff,
    glowHex: '#1b6ed6',
    glowInt: 0x1b6ed6,
    coreHex: '#dcf3ff',
    atkMult: 2.15,
    durabilityMult: 2.0,
    powerValue: 55,
    scale: 1.08,
    spawnWeight: 14,
    trailAlpha: 0.4,
    lore: '以寒渊玄铁铸就，剑意凌厉如江河倒悬，斩金断玉不在话下。',
  },
  {
    tier: 3,
    id: 'earth',
    name: '地品',
    shortName: '地',
    colorHex: '#c07bff',
    colorInt: 0xc07bff,
    glowHex: '#7d34db',
    glowInt: 0x7d34db,
    coreHex: '#f1e0ff',
    atkMult: 3.1,
    durabilityMult: 2.9,
    powerValue: 120,
    scale: 1.16,
    spawnWeight: 7.5,
    trailAlpha: 0.54,
    lore: '采地心紫髓锻成，自带镇岳剑压，常为宗门真传之佩剑。',
  },
  {
    tier: 4,
    id: 'heaven',
    name: '天品',
    shortName: '天',
    colorHex: '#ff9e3d',
    colorInt: 0xff9e3d,
    glowHex: '#d95b12',
    glowInt: 0xd95b12,
    coreHex: '#ffebd1',
    atkMult: 4.5,
    durabilityMult: 4.2,
    powerValue: 260,
    scale: 1.24,
    spawnWeight: 3.2,
    trailAlpha: 0.68,
    lore: '引九天罡风淬火，剑出如残阳垂空，所过之处剑气留痕。',
  },
  {
    tier: 5,
    id: 'immortal',
    name: '仙品',
    shortName: '仙',
    colorHex: '#ff4d6d',
    colorInt: 0xff4d6d,
    glowHex: '#c81d46',
    glowInt: 0xc81d46,
    coreHex: '#ffe0e8',
    atkMult: 6.4,
    durabilityMult: 6.0,
    powerValue: 560,
    scale: 1.32,
    spawnWeight: 1.0,
    trailAlpha: 0.82,
    lore: '上古剑仙飞升遗宝，剑魂通灵，一剑可破百剑之阵。',
  },
  {
    tier: 6,
    id: 'divine',
    name: '神品',
    shortName: '神',
    colorHex: '#ffd859',
    colorInt: 0xffd859,
    glowHex: '#f59e0b',
    glowInt: 0xf59e0b,
    coreHex: '#fffbe6',
    atkMult: 9.2,
    durabilityMult: 8.6,
    powerValue: 1200,
    scale: 1.42,
    spawnWeight: 0.3,
    trailAlpha: 0.95,
    lore: '太初鸿蒙剑胎化形，金辉映彻八荒，号令万剑俯首称臣。',
  },
] as const;

export function getQuality(tier: QualityTier): QualityConfig {
  return QUALITIES[tier] ?? QUALITIES[0];
}

/**
 * Synthesis ratio: 4 swords of tier N auto-condense into 1 sword of tier N+1
 * when formation density exceeds comfortable threshold (keeps gameplay punchy and balanced).
 */
export const SYNTHESIS_RATIO = 4;

export function rollQualityTier(bonusLuck = 0, minTier: QualityTier = 0, maxTier: QualityTier = 6): QualityTier {
  const weights = QUALITIES.map((q) => {
    if (q.tier < minTier || q.tier > maxTier) return 0;
    const luckScale = 1 + bonusLuck * q.tier * 0.42;
    return q.spawnWeight * luckScale;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return minTier;
  let roll = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return i as QualityTier;
  }
  return maxTier;
}
