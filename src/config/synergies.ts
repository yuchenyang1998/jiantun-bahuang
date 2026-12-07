import type { SwordData, SwordElement } from '../types';

export interface SynergyConfig {
  id: 'thunder_array' | 'ice_array' | 'fire_array' | 'vampire_array' | 'heavy_array';
  element: SwordElement;
  threshold: number;
  name: string;
  short: string;
  color: string;
  desc: string;
  orbitSpeedBonus: number;
  atkMultBonus: number;
  durabilityMultBonus: number;
  thunderBonus: number;
  iceBonus: number;
  fireBonus: number;
  vampireBonus: number;
  killHealPct: number;
}

export const SYNERGIES: SynergyConfig[] = [
  {
    id: 'thunder_array',
    element: 'thunder',
    threshold: 6,
    name: '雷鸣阵',
    short: '雷',
    color: '#64c8ff',
    desc: '剑速+12% · 落雷强化',
    orbitSpeedBonus: 0.12,
    atkMultBonus: 0,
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
    threshold: 6,
    name: '玄冰阵',
    short: '冰',
    color: '#7ef7ff',
    desc: '剑攻+14% · 寒霜延长',
    orbitSpeedBonus: 0,
    atkMultBonus: 0.14,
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
    threshold: 6,
    name: '离火阵',
    short: '火',
    color: '#ff8a4c',
    desc: '剑攻+18% · 灼烧加倍',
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
    threshold: 5,
    name: '血煞阵',
    short: '血',
    color: '#ff5c8a',
    desc: '吸血强化 · 斩杀回血',
    orbitSpeedBonus: 0,
    atkMultBonus: 0.08,
    durabilityMultBonus: 0,
    thunderBonus: 0,
    iceBonus: 0,
    fireBonus: 0,
    vampireBonus: 0.5,
    killHealPct: 0.12,
  },
  {
    id: 'heavy_array',
    element: 'heavy',
    threshold: 5,
    name: '重锋阵',
    short: '重',
    color: '#f5cb5c',
    desc: '剑耐久+28% · 正面霸体',
    orbitSpeedBonus: 0,
    atkMultBonus: 0.1,
    durabilityMultBonus: 0.28,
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
}

export function computeActiveSynergies(swords: Pick<SwordData, 'element' | 'stack'>[]): SynergyConfig[] {
  const counts: Partial<Record<SwordElement, number>> = {};
  for (let i = 0; i < swords.length; i++) {
    const s = swords[i];
    counts[s.element] = (counts[s.element] ?? 0) + Math.max(1, s.stack);
  }
  return SYNERGIES.filter((syn) => (counts[syn.element] ?? 0) >= syn.threshold);
}

export function sumSynergyEffects(active: SynergyConfig[]): SynergyAggregate {
  const agg: SynergyAggregate = {
    orbitSpeedBonus: 0,
    atkMultBonus: 0,
    durabilityMultBonus: 0,
    thunderBonus: 0,
    iceBonus: 0,
    fireBonus: 0,
    vampireBonus: 0,
    killHealPct: 0,
  };
  for (let i = 0; i < active.length; i++) {
    const s = active[i];
    agg.orbitSpeedBonus += s.orbitSpeedBonus;
    agg.atkMultBonus += s.atkMultBonus;
    agg.durabilityMultBonus += s.durabilityMultBonus;
    agg.thunderBonus += s.thunderBonus;
    agg.iceBonus += s.iceBonus;
    agg.fireBonus += s.fireBonus;
    agg.vampireBonus += s.vampireBonus;
    agg.killHealPct += s.killHealPct;
  }
  return agg;
}
