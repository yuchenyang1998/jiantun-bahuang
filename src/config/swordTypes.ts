import type { SwordElement, SwordTypeConfig } from '../types';

export const SWORD_TYPES: Record<SwordElement, SwordTypeConfig> = {
  standard: {
    id: 'standard',
    name: '青锋宝剑',
    shortName: '青锋剑',
    accentHex: '#d8f5ee',
    accentInt: 0xd8f5ee,
    atkFactor: 1.0,
    durabilityFactor: 1.0,
    speedFactor: 1.0,
    dropWeight: 38,
    traitTitle: '灵动均衡',
    traitDesc: '正统武林双刃长剑，攻守兼备，最易大批量凝练升阶。',
    lore: '江湖名门流传最广的制式长剑，剑身修长挺拔，出鞘如青虹贯日。',
  },
  saber: {
    id: 'saber',
    name: '雁翎弯刀',
    shortName: '雁翎刀',
    accentHex: '#ffd166',
    accentInt: 0xffd166,
    atkFactor: 1.18,
    durabilityFactor: 1.04,
    speedFactor: 1.06,
    dropWeight: 20,
    traitTitle: '凌厉劈斩',
    traitDesc: '弧刃单锋武林快刀，旋转切割伤害更高、破阵极快。',
    lore: '刀身微弧如雁翎展翼，刀首配红绸金环，专擅疾风骤雨般的连环劈砍。',
  },
  heavy: {
    id: 'heavy',
    name: '九环重刀',
    shortName: '九环刀',
    accentHex: '#f5b841',
    accentInt: 0xf5b841,
    atkFactor: 1.16,
    durabilityFactor: 1.6,
    speedFactor: 0.94,
    dropWeight: 9,
    traitTitle: '力劈华山',
    traitDesc: '刀背穿金环的厚重鬼头大刀，超高耐久并强势击退敌阵。',
    lore: '霸道刚猛的武林重刀，刀背金环铿锵作响，一刀可震碎群剑合围。',
  },
  thunder: {
    id: 'thunder',
    name: '九霄雷剑',
    shortName: '雷剑',
    accentHex: '#7cc6ff',
    accentInt: 0x7cc6ff,
    atkFactor: 1.15,
    durabilityFactor: 0.9,
    speedFactor: 1.08,
    dropWeight: 9,
    traitTitle: '紫电连锁',
    traitDesc: '交锋瞬间释放雷弧，连锁劈伤敌方相邻 2 把兵器。',
    lore: '剑脊铭刻九霄引雷古纹，斩落之际电蛇游走、雷鸣震耳。',
  },
  ice: {
    id: 'ice',
    name: '玄冰月牙刀',
    shortName: '冰刀',
    accentHex: '#6df5ff',
    accentInt: 0x6df5ff,
    atkFactor: 0.98,
    durabilityFactor: 1.06,
    speedFactor: 1.02,
    dropWeight: 9,
    traitTitle: '寒霜凝滞',
    traitDesc: '弯月玄冰寒刀，命中冻结敌方身法与兵阵转速，拉扯反杀利器。',
    lore: '北冥寒潭玄冰雕琢而成的月牙弯刀，刀锋掠过霜雪纷飞。',
  },
  fire: {
    id: 'fire',
    name: '离火烈焰刀',
    shortName: '火刀',
    accentHex: '#ff7a3d',
    accentInt: 0xff7a3d,
    atkFactor: 1.24,
    durabilityFactor: 0.92,
    speedFactor: 1.03,
    dropWeight: 8,
    traitTitle: '赤炎焚刃',
    traitDesc: '锯齿烈焰大刀，引燃敌方兵刃造成持续耐久灼烧。',
    lore: '淬以地脉赤火的烈焰弯刀，挥舞间火浪翻涌，专克厚重刀剑阵。',
  },
  vampire: {
    id: 'vampire',
    name: '幽冥血月刃',
    shortName: '血刃',
    accentHex: '#ff4d88',
    accentInt: 0xff4d88,
    atkFactor: 1.06,
    durabilityFactor: 0.96,
    speedFactor: 1.02,
    dropWeight: 7,
    traitTitle: '饮血养阵',
    traitDesc: '倒钩魔道血弯刃，交锋吸血回复侠客气血并修复自身兵阵。',
    lore: '江湖秘传的赤煞弯刃，饮血愈锋，混战缠斗极难落败。',
  },
};

export const SWORD_TYPE_LIST: SwordTypeConfig[] = Object.values(SWORD_TYPES);

export function rollSwordElement(specialChanceBoost = 0): SwordElement {
  const list = SWORD_TYPE_LIST;
  const weights = list.map((t) =>
    t.id === 'standard' || t.id === 'saber'
      ? Math.max(14, t.dropWeight * (1 - specialChanceBoost * 0.6))
      : t.dropWeight * (1 + specialChanceBoost * 1.8)
  );
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < list.length; i++) {
    r -= weights[i];
    if (r <= 0) return list[i].id;
  }
  return 'standard';
}
