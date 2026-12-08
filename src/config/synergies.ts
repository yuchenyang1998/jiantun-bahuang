import type { SwordData, SwordElement, TalentConfig } from '../types';

export interface SynergyConfig {
  id: 'thunder_array' | 'ice_array' | 'fire_array' | 'vampire_array' | 'heavy_array';
  element: SwordElement;
  threshold: number;
  awakenedThreshold: number;
  name: string;
  awakenedName: string;
  short: string;
  color: string;
  desc: string;
  awakenedDesc: string;
  orbitSpeedBonus: number;
  atkMultBonus: number;
  durabilityMultBonus: number;
  thunderBonus: number;
  iceBonus: number;
  fireBonus: number;
  vampireBonus: number;
  killHealPct: number;
}

export interface ActiveSynergy extends SynergyConfig {
  tier: 1 | 2;
  awakened: boolean;
  count: number;
}

export const SYNERGIES: SynergyConfig[] = [
  {
    id: 'thunder_array',
    element: 'thunder',
    threshold: 5,
    awakenedThreshold: 8,
    name: '雷鸣阵',
    awakenedName: '九天引雷阵',
    short: '雷',
    color: '#7cc8ff',
    desc: '剑速+14% · 链雷强化',
    awakenedDesc: '每2.2秒自动落天雷轰击近敌并弹射链雷',
    orbitSpeedBonus: 0.14,
    atkMultBonus: 0.04,
    durabilityMultBonus: 0,
    thunderBonus: 0.55,
    iceBonus: 0,
    fireBonus: 0,
    vampireBonus: 0,
    killHealPct: 0,
  },
  {
    id: 'ice_array',
    element: 'ice',
    threshold: 5,
    awakenedThreshold: 8,
    name: '玄冰阵',
    awakenedName: '绝对零度域',
    short: '冰',
    color: '#6cf5ff',
    desc: '剑攻+15% · 寒霜延长',
    awakenedDesc: '常驻极寒领域，近身敌人持续结冰减速掉血',
    orbitSpeedBonus: 0,
    atkMultBonus: 0.15,
    durabilityMultBonus: 0,
    thunderBonus: 0,
    iceBonus: 0.65,
    fireBonus: 0,
    vampireBonus: 0,
    killHealPct: 0,
  },
  {
    id: 'fire_array',
    element: 'fire',
    threshold: 5,
    awakenedThreshold: 8,
    name: '离火阵',
    awakenedName: '红莲业火轮',
    short: '火',
    color: '#ff8a4c',
    desc: '剑攻+18% · 灼烧加倍',
    awakenedDesc: '移动留下燃烧火阵，灼烧途经的一切敌人',
    orbitSpeedBonus: 0,
    atkMultBonus: 0.18,
    durabilityMultBonus: 0,
    thunderBonus: 0,
    iceBonus: 0,
    fireBonus: 0.55,
    vampireBonus: 0,
    killHealPct: 0,
  },
  {
    id: 'vampire_array',
    element: 'vampire',
    threshold: 4,
    awakenedThreshold: 7,
    name: '血煞阵',
    awakenedName: '血海修罗阵',
    short: '血',
    color: '#ff5c8a',
    desc: '强力吸血 · 斩杀回血',
    awakenedDesc: '溢出治疗自动转化为可叠加血盾（最高60%生命）',
    orbitSpeedBonus: 0,
    atkMultBonus: 0.1,
    durabilityMultBonus: 0,
    thunderBonus: 0,
    iceBonus: 0,
    fireBonus: 0,
    vampireBonus: 0.55,
    killHealPct: 0.14,
  },
  {
    id: 'heavy_array',
    element: 'heavy',
    threshold: 4,
    awakenedThreshold: 7,
    name: '重锋阵',
    awakenedName: '不动明王阵',
    short: '重',
    color: '#f5cb5c',
    desc: '耐久+30% · 正面霸体',
    awakenedDesc: '常驻20%减伤且免击退，每2.8秒震退近敌',
    orbitSpeedBonus: 0,
    atkMultBonus: 0.12,
    durabilityMultBonus: 0.3,
    thunderBonus: 0,
    iceBonus: 0,
    fireBonus: 0,
    vampireBonus: 0,
    killHealPct: 0,
  },
];

export interface SynergyAggregate {
  orbitSpeedBonus: number;
  atkMultBonus: number;
  durabilityMultBonus: number;
  thunderBonus: number;
  iceBonus: number;
  fireBonus: number;
  vampireBonus: number;
  killHealPct: number;
  overhealShield: boolean;
  heavyAegis: boolean;
}

export function computeActiveSynergies(swords: Pick<SwordData, 'element' | 'stack'>[]): ActiveSynergy[] {
  const counts: Partial<Record<SwordElement, number>> = {};
  for (let i = 0; i < swords.length; i++) {
    const s = swords[i];
    counts[s.element] = (counts[s.element] ?? 0) + Math.max(1, s.stack);
  }
  const active: ActiveSynergy[] = [];
  for (let i = 0; i < SYNERGIES.length; i++) {
    const syn = SYNERGIES[i];
    const count = counts[syn.element] ?? 0;
    if (count >= syn.threshold) {
      const awakened = count >= syn.awakenedThreshold;
      active.push({
        ...syn,
        tier: awakened ? 2 : 1,
        awakened,
        count,
      });
    }
  }
  return active;
}

export function sumSynergyEffects(active: Array<SynergyConfig & { awakened?: boolean }>): SynergyAggregate {
  const agg: SynergyAggregate = {
    orbitSpeedBonus: 0,
    atkMultBonus: 0,
    durabilityMultBonus: 0,
    thunderBonus: 0,
    iceBonus: 0,
    fireBonus: 0,
    vampireBonus: 0,
    killHealPct: 0,
    overhealShield: false,
    heavyAegis: false,
  };
  for (let i = 0; i < active.length; i++) {
    const s = active[i];
    const mult = s.awakened ? 1.5 : 1;
    agg.orbitSpeedBonus += s.orbitSpeedBonus * mult;
    agg.atkMultBonus += s.atkMultBonus * mult;
    agg.durabilityMultBonus += s.durabilityMultBonus * mult;
    agg.thunderBonus += s.thunderBonus * mult;
    agg.iceBonus += s.iceBonus * mult;
    agg.fireBonus += s.fireBonus * mult;
    agg.vampireBonus += s.vampireBonus * mult;
    agg.killHealPct += s.killHealPct * mult;
    if (s.awakened && s.id === 'vampire_array') agg.overhealShield = true;
    if (s.awakened && s.id === 'heavy_array') agg.heavyAegis = true;
  }
  return agg;
}

const TALENT_ELEMENT_GRANT: Partial<Record<TalentConfig['applyKey'], { element: SwordElement; count: number }>> = {
  thunderChain: { element: 'thunder', count: 3 },
  iceChill: { element: 'ice', count: 3 },
  fireBurn: { element: 'fire', count: 3 },
  vampireAura: { element: 'vampire', count: 2 },
  heavyGuard: { element: 'heavy', count: 2 },
};

export function evaluateTalentSynergyHint(
  talent: Pick<TalentConfig, 'applyKey'>,
  elementCounts: Partial<Record<SwordElement, number>>,
  heroElement?: SwordElement
): { label: string; tier: 'awaken' | 'synergy' | 'fit' } | null {
  const grant = TALENT_ELEMENT_GRANT[talent.applyKey];
  if (!grant) return null;
  const syn = SYNERGIES.find((s) => s.element === grant.element);
  if (!syn) return null;
  const cur = elementCounts[grant.element] ?? 0;
  const next = cur + grant.count;
  if (cur < syn.awakenedThreshold && next >= syn.awakenedThreshold) {
    return { label: `🔥立醒·${syn.awakenedName}`, tier: 'awaken' };
  }
  if (cur < syn.threshold && next >= syn.threshold) {
    return { label: `✨立激·${syn.name}`, tier: 'synergy' };
  }
  if (heroElement && heroElement === grant.element) {
    return { label: '契合本命', tier: 'fit' };
  }
  if (cur >= 2 && cur < syn.awakenedThreshold) {
    return { label: `冲刺·${syn.awakenedName}`, tier: 'fit' };
  }
  return null;
}
