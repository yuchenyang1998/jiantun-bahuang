import type { SwordElement, SwordTypeConfig } from '../types';

export const SWORD_TYPES: Record<SwordElement, SwordTypeConfig> = {
  standard: {
    id: 'standard',
    name: '青锋飞剑',
    shortName: '青锋',
    accentHex: '#d8f3f0',
    accentInt: 0xd8f3f0,
    atkFactor: 1.0,
    durabilityFactor: 1.0,
    speedFactor: 1.0,
    dropWeight: 54,
    traitTitle: '灵动均衡',
    traitDesc: '均衡的攻击与耐久，易于大批量凝练升阶。',
    lore: '修仙界流传最广的制式飞剑，剑身修长，攻守兼备。',
  },
  thunder: {
    id: 'thunder',
    name: '九霄雷剑',
    shortName: '雷剑',
    accentHex: '#7cc6ff',
    accentInt: 0x7cc6ff,
    atkFactor: 1.15,
    durabilityFactor: 0.88,
    speedFactor: 1.08,
    dropWeight: 11,
    traitTitle: '紫电连锁',
    traitDesc: '碰撞时释放雷弧，溅射伤害敌方相邻 2 把飞剑。',
    lore: '剑脊铭刻九霄引雷纹，交锋瞬间电光如龙蛇游走。',
  },
  ice: {
    id: 'ice',
    name: '玄冰霜剑',
    shortName: '冰剑',
    accentHex: '#6df5ff',
    accentInt: 0x6df5ff,
    atkFactor: 0.96,
    durabilityFactor: 1.05,
    speedFactor: 1.0,
    dropWeight: 11,
    traitTitle: '霜寒迟滞',
    traitDesc: '命中降低敌方移速与剑阵转速，适合风筝拉扯与反杀。',
    lore: '取北冥万年玄冰凝炼而成，寒气沁骨，冻结敌人身法。',
  },
  fire: {
    id: 'fire',
    name: '离火焚剑',
    shortName: '火剑',
    accentHex: '#ff7a3d',
    accentInt: 0xff7a3d,
    atkFactor: 1.22,
    durabilityFactor: 0.9,
    speedFactor: 1.02,
    dropWeight: 10,
    traitTitle: '赤炎灼刃',
    traitDesc: '引燃敌剑造成持续耐久灼烧，快速瓦解高阶厚阵。',
    lore: '淬以地脉离火真炎，剑气炽烈，专破护体剑幕。',
  },
  vampire: {
    id: 'vampire',
    name: '幽冥噬血剑',
    shortName: '噬血',
    accentHex: '#ff4d88',
    accentInt: 0xff4d88,
    atkFactor: 1.04,
    durabilityFactor: 0.95,
    speedFactor: 1.0,
    dropWeight: 7,
    traitTitle: '以战养战',
    traitDesc: '交锋吸血回复剑修气血并修复自身剑阵耐久。',
    lore: '赤玉炼煞而成的魔道名剑，越战越勇，缠斗极难落败。',
  },
  heavy: {
    id: 'heavy',
    name: '太岳玄重剑',
    shortName: '重剑',
    accentHex: '#f5be58',
    accentInt: 0xf5be58,
    atkFactor: 1.12,
    durabilityFactor: 1.55,
    speedFactor: 0.94,
    dropWeight: 7,
    traitTitle: '镇岳破阵',
    traitDesc: '超高耐久且碰撞击退敌方，对敌阵护盾造成额外碎裂伤害。',
    lore: '重剑无锋、大巧不工，以厚重剑势硬撼万千飞剑。',
  },
};

export const SWORD_TYPE_LIST: SwordTypeConfig[] = Object.values(SWORD_TYPES);

export function rollSwordElement(specialChanceBoost = 0): SwordElement {
  const list = SWORD_TYPE_LIST;
  const weights = list.map((t) =>
    t.id === 'standard' ? Math.max(18, t.dropWeight * (1 - specialChanceBoost)) : t.dropWeight * (1 + specialChanceBoost * 2)
  );
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < list.length; i++) {
    r -= weights[i];
    if (r <= 0) return list[i].id;
  }
  return 'standard';
}
