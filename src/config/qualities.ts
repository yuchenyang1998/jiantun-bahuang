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
    scale: 0.68,
    spawnWeight: 48,
    trailAlpha: 0.12,
    lore: '初入武林所佩素铁短剑，朴素轻巧，聚沙成塔亦可绽成剑轮。',
  },
  {
    tier: 1,
    id: 'spirit',
    name: '灵品',
    shortName: '灵',
    colorHex: '#45e693',
    colorInt: 0x45e693,
    glowHex: '#18a664',
    glowInt: 0x18a664,
    coreHex: '#d8ffea',
    atkMult: 1.45,
    durabilityMult: 1.4,
    powerValue: 24,
    scale: 0.82,
    spawnWeight: 26,
    trailAlpha: 0.24,
    lore: '温养于翠竹灵脉的柳叶青锋，剑身纤灵，隐泛翠色微光。',
  },
  {
    tier: 2,
    id: 'profound',
    name: '玄品',
    shortName: '玄',
    colorHex: '#3cb4ff',
    colorInt: 0x3cb4ff,
    glowHex: '#1565cc',
    glowInt: 0x1565cc,
    coreHex: '#def4ff',
    atkMult: 2.15,
    durabilityMult: 2.0,
    powerValue: 55,
    scale: 0.96,
    spawnWeight: 14,
    trailAlpha: 0.38,
    lore: '寒渊玄铁配新月护手锻造，棱角分明，剑气凌厉如沧澜江水。',
  },
  {
    tier: 3,
    id: 'earth',
    name: '地品',
    shortName: '地',
    colorHex: '#b96cff',
    colorInt: 0xb96cff,
    glowHex: '#7328d4',
    glowInt: 0x7328d4,
    coreHex: '#f4e3ff',
    atkMult: 3.1,
    durabilityMult: 2.9,
    powerValue: 120,
    scale: 1.12,
    spawnWeight: 7.5,
    trailAlpha: 0.54,
    lore: '展翼紫霄护手配紫髓宽刃，自带镇岳剑压，乃宗门真传佩剑。',
  },
  {
    tier: 4,
    id: 'heaven',
    name: '天品',
    shortName: '天',
    colorHex: '#ff922b',
    colorInt: 0xff922b,
    glowHex: '#d94e0a',
    glowInt: 0xd94e0a,
    coreHex: '#ffedd6',
    atkMult: 4.5,
    durabilityMult: 4.2,
    powerValue: 260,
    scale: 1.28,
    spawnWeight: 3.2,
    trailAlpha: 0.7,
    lore: '烈阳双锋阔剑，引九天罡风淬火，剑出如残阳垂空、锋芒逼人。',
  },
  {
    tier: 5,
    id: 'immortal',
    name: '仙品',
    shortName: '仙',
    colorHex: '#ff385c',
    colorInt: 0xff385c,
    glowHex: '#bf1137',
    glowInt: 0xbf1137,
    coreHex: '#ffe3ea',
    atkMult: 6.4,
    durabilityMult: 6.0,
    powerValue: 560,
    scale: 1.44,
    spawnWeight: 1.0,
    trailAlpha: 0.84,
    lore: '凤翼护格朱雀仙剑，赤霞冲霄、剑魂通灵，一剑可破百剑之阵。',
  },
  {
    tier: 6,
    id: 'divine',
    name: '神品',
    shortName: '神',
    colorHex: '#ffd84d',
    colorInt: 0xffd84d,
    glowHex: '#f29200',
    glowInt: 0xf29200,
    coreHex: '#fffce8',
    atkMult: 9.2,
    durabilityMult: 8.6,
    powerValue: 1200,
    scale: 1.62,
    spawnWeight: 0.3,
    trailAlpha: 0.96,
    lore: '太初轩辕帝剑，龙翼金轮护身、金辉映彻八荒，号令万剑俯首。',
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
