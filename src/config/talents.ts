import type { TalentConfig, TalentRarity } from '../types';

export const TALENTS: readonly TalentConfig[] = [
  {
    id: 'whirlwind_orbit',
    name: '疾风剑轮',
    rarity: 'common',
    icon: '🌀',
    desc: '兵阵转速 +22%',
    maxStacks: 4,
    applyKey: 'orbitSpeed',
    value: 0.22,
  },
  {
    id: 'sharp_edge',
    name: '青萍淬锋',
    rarity: 'common',
    icon: '⚔️',
    desc: '全兵攻击 +18%',
    maxStacks: 5,
    applyKey: 'swordAtk',
    value: 0.18,
  },
  {
    id: 'iron_temper',
    name: '百炼剑胎',
    rarity: 'common',
    icon: '🛡️',
    desc: '全兵耐久 +24% 并修复 50%',
    maxStacks: 4,
    applyKey: 'swordDurability',
    value: 0.24,
  },
  {
    id: 'cloud_step',
    name: '御风踏云',
    rarity: 'common',
    icon: '💨',
    desc: '移速 +14%',
    maxStacks: 3,
    applyKey: 'moveSpeed',
    value: 0.14,
  },
  {
    id: 'spirit_magnet',
    name: '八方聚兵',
    rarity: 'common',
    icon: '🧲',
    desc: '磁吸范围 +35%',
    maxStacks: 3,
    applyKey: 'magnetRange',
    value: 0.35,
  },
  {
    id: 'vital_essence',
    name: '固本培元',
    rarity: 'common',
    icon: '💚',
    desc: '气血上限 +45 并回血',
    maxStacks: 4,
    applyKey: 'maxHp',
    value: 45,
  },
  {
    id: 'wide_formation',
    name: '广袖剑域',
    rarity: 'rare',
    icon: '⭕',
    desc: '兵阵半径 +14%',
    maxStacks: 3,
    applyKey: 'orbitRadius',
    value: 0.14,
  },
  {
    id: 'swift_dash',
    name: '缩地成寸',
    rarity: 'rare',
    icon: '⚡',
    desc: '冲刺冷却 -24%',
    maxStacks: 3,
    applyKey: 'dashCd',
    value: 0.24,
  },
  {
    id: 'burst_resonance',
    name: '万剑共振',
    rarity: 'rare',
    icon: '✨',
    desc: '万剑爆发时长 +35%',
    maxStacks: 3,
    applyKey: 'burstPower',
    value: 0.35,
  },
  {
    id: 'thunder_arc',
    name: '天雷剑诀',
    rarity: 'rare',
    icon: '🌩️',
    desc: '获 3 把玄品雷剑 · 雷弧 +40%',
    maxStacks: 3,
    applyKey: 'thunderChain',
    value: 0.4,
  },
  {
    id: 'frost_domain',
    name: '玄冰刀心',
    rarity: 'rare',
    icon: '❄️',
    desc: '获 3 把玄品冰刀 · 减速 +35%',
    maxStacks: 3,
    applyKey: 'iceChill',
    value: 0.35,
  },
  {
    id: 'blazing_soul',
    name: '离火刀魄',
    rarity: 'rare',
    icon: '🔥',
    desc: '获 3 把玄品火刀 · 灼烧 +45%',
    maxStacks: 3,
    applyKey: 'fireBurn',
    value: 0.45,
  },
  {
    id: 'blood_siphon',
    name: '噬灵饮血',
    rarity: 'epic',
    icon: '🩸',
    desc: '获 2 把地品血刃 · 毁兵回血',
    maxStacks: 3,
    applyKey: 'vampireAura',
    value: 0.35,
  },
  {
    id: 'mountain_bastion',
    name: '太岳镇阵',
    rarity: 'epic',
    icon: '⛰️',
    desc: '获 2 把地品重刀 · 护体冷却 -25%',
    maxStacks: 3,
    applyKey: 'heavyGuard',
    value: 0.25,
  },
  {
    id: 'giant_slayer',
    name: '逆伐破境',
    rarity: 'epic',
    icon: '🗡️',
    desc: '对更强敌人伤害 +32%',
    maxStacks: 3,
    applyKey: 'giantKiller',
    value: 0.32,
  },
  {
    id: 'devour_frenzy',
    name: '吞天狂潮',
    rarity: 'epic',
    icon: '🐉',
    desc: '击杀后 5 秒转速 +45% 移速 +25%',
    maxStacks: 2,
    applyKey: 'devourFrenzy',
    value: 0.45,
  },
  {
    id: 'divine_refining',
    name: '太初剑炉',
    rarity: 'legendary',
    icon: '👑',
    desc: '凝练加速 · 3 兵直升天品',
    maxStacks: 2,
    applyKey: 'synthesisBoost',
    value: 1,
  },
  {
    id: 'immortal_descent',
    name: '仙兵临凡',
    rarity: 'legendary',
    icon: '🌟',
    desc: '获 2 把仙品神兵 · 全攻 +12%',
    maxStacks: 2,
    applyKey: 'spawnEliteSwords',
    value: 2,
  },
] as const;

const RARITY_WEIGHTS: Record<TalentRarity, number> = {
  common: 45,
  rare: 34,
  epic: 15,
  legendary: 6,
};

export function rollTalentChoices(
  currentStacks: Record<string, number>,
  count = 3,
  realmIndex = 1
): TalentConfig[] {
  const pool = TALENTS.filter((t) => (currentStacks[t.id] ?? 0) < t.maxStacks);
  const picked: TalentConfig[] = [];
  const available = [...pool];

  while (picked.length < count && available.length > 0) {
    const weights = available.map((t) => {
      let w = RARITY_WEIGHTS[t.rarity];
      if (realmIndex >= 3 && (t.rarity === 'epic' || t.rarity === 'legendary')) {
        w *= 1.6;
      }
      return w;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    let chosenIdx = available.length - 1;
    for (let i = 0; i < available.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        chosenIdx = i;
        break;
      }
    }
    picked.push(available[chosenIdx]);
    available.splice(chosenIdx, 1);
  }
  return picked;
}
