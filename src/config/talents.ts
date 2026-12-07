import type { TalentConfig, TalentRarity } from '../types';

export const TALENTS: readonly TalentConfig[] = [
  {
    id: 'whirlwind_orbit',
    name: '疾风剑轮',
    rarity: 'common',
    icon: '🌀',
    desc: '剑阵旋转速度 +22%，外圈切入切割伤害更高。',
    maxStacks: 4,
    applyKey: 'orbitSpeed',
    value: 0.22,
  },
  {
    id: 'sharp_edge',
    name: '青萍淬锋',
    rarity: 'common',
    icon: '⚔️',
    desc: '全体飞剑攻击力 +18%。',
    maxStacks: 5,
    applyKey: 'swordAtk',
    value: 0.18,
  },
  {
    id: 'iron_temper',
    name: '百炼剑胎',
    rarity: 'common',
    icon: '🛡️',
    desc: '全体飞剑耐久度 +24%，并立刻修复所有飞剑 50% 耐久。',
    maxStacks: 4,
    applyKey: 'swordDurability',
    value: 0.24,
  },
  {
    id: 'cloud_step',
    name: '御风踏云',
    rarity: 'common',
    icon: '💨',
    desc: '角色移动速度 +14%，走位拉扯更从容。',
    maxStacks: 3,
    applyKey: 'moveSpeed',
    value: 0.14,
  },
  {
    id: 'spirit_magnet',
    name: '八方聚剑',
    rarity: 'common',
    icon: '🧲',
    desc: '散落飞剑吸纳范围 +35%，抢夺战利品先人一步。',
    maxStacks: 3,
    applyKey: 'magnetRange',
    value: 0.35,
  },
  {
    id: 'vital_essence',
    name: '固本培元',
    rarity: 'common',
    icon: '💚',
    desc: '生命上限 +45，并立即恢复 45% 气血。',
    maxStacks: 4,
    applyKey: 'maxHp',
    value: 45,
  },
  {
    id: 'wide_formation',
    name: '广袖剑域',
    rarity: 'rare',
    icon: '⭕',
    desc: '剑阵覆盖半径 +14%，更易卡位先手消耗对手外圈。',
    maxStacks: 3,
    applyKey: 'orbitRadius',
    value: 0.14,
  },
  {
    id: 'swift_dash',
    name: '缩地成寸',
    rarity: 'rare',
    icon: '⚡',
    desc: '御剑冲刺冷却时间缩短 24%。',
    maxStacks: 3,
    applyKey: 'dashCd',
    value: 0.24,
  },
  {
    id: 'burst_resonance',
    name: '万剑共振',
    rarity: 'rare',
    icon: '✨',
    desc: '万剑爆发持续时间延长 +35%，期间剑气伤害大幅提升。',
    maxStacks: 3,
    applyKey: 'burstPower',
    value: 0.35,
  },
  {
    id: 'thunder_arc',
    name: '天雷剑诀',
    rarity: 'rare',
    icon: '🌩️',
    desc: '立刻获得 3 把玄品雷剑，所有雷剑电弧伤害 +40%。',
    maxStacks: 3,
    applyKey: 'thunderChain',
    value: 0.4,
  },
  {
    id: 'frost_domain',
    name: '玄冰剑心',
    rarity: 'rare',
    icon: '❄️',
    desc: '立刻获得 3 把玄品冰剑，寒霜减速效果增强 35%。',
    maxStacks: 3,
    applyKey: 'iceChill',
    value: 0.35,
  },
  {
    id: 'blazing_soul',
    name: '离火剑魄',
    rarity: 'rare',
    icon: '🔥',
    desc: '立刻获得 3 把玄品火剑，灼烧持续损耗提升 45%。',
    maxStacks: 3,
    applyKey: 'fireBurn',
    value: 0.45,
  },
  {
    id: 'blood_siphon',
    name: '噬灵饮血',
    rarity: 'epic',
    icon: '🩸',
    desc: '立刻获得 2 把地品噬血剑，每次摧毁敌剑恢复气血与护阵耐久。',
    maxStacks: 3,
    applyKey: 'vampireAura',
    value: 0.35,
  },
  {
    id: 'mountain_bastion',
    name: '太岳镇阵',
    rarity: 'epic',
    icon: '⛰️',
    desc: '立刻获得 2 把地品重剑，剑阵护体技能冷却缩减 25%。',
    maxStacks: 3,
    applyKey: 'heavyGuard',
    value: 0.25,
  },
  {
    id: 'giant_slayer',
    name: '逆伐破境',
    rarity: 'epic',
    icon: '🗡️',
    desc: '对总战力高于自身的对手，飞剑碰撞伤害额外 +32%（以弱胜强）。',
    maxStacks: 3,
    applyKey: 'giantKiller',
    value: 0.32,
  },
  {
    id: 'devour_frenzy',
    name: '吞天噬剑',
    rarity: 'epic',
    icon: '🐉',
    desc: '击杀敌修后 5 秒内转速 +45%、移速 +25%，并额外吸收飞剑。',
    maxStacks: 2,
    applyKey: 'devourFrenzy',
    value: 0.45,
  },
  {
    id: 'divine_refining',
    name: '太初剑炉',
    rarity: 'legendary',
    icon: '👑',
    desc: '飞剑自动凝练升阶触发更快，并立即将手中 3 把低阶剑升华为天品飞剑。',
    maxStacks: 2,
    applyKey: 'synthesisBoost',
    value: 1,
  },
  {
    id: 'immortal_descent',
    name: '仙剑临凡',
    rarity: 'legendary',
    icon: '🌟',
    desc: '天降剑灵护主！立即获得 2 把随机属性仙品飞剑，全剑攻击 +12%。',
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
