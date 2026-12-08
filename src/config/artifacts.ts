import type { ArtifactConfig, ArtifactId } from '../types';

export const MAX_EQUIPPED_ARTIFACTS = 2;

export const ARTIFACTS: Record<ArtifactId, ArtifactConfig> = {
  spirit_pearl: {
    id: 'spirit_pearl',
    name: '混元聚灵珠',
    tag: '凝练续航',
    color: '#5ef2c2',
    desc: '每次 4合1 飞剑凝练额外回复气血并生成短暂护盾，越发育越耐打',
    unlockCost: 300,
    maxLevel: 5,
    upgradeBaseCost: 240,
    upgradeCostMult: 1.72,
    perLevelLabel: '每级凝练回血 +2% · 护盾 +2%',
  },
  sword_sheath: {
    id: 'sword_sheath',
    name: '诛仙剑鞘',
    tag: '自动养剑',
    color: '#ffd65c',
    desc: '永久提升全剑攻击，并周期性凭空温养出 1 把高阶元素飞剑入阵',
    unlockCost: 450,
    maxLevel: 5,
    upgradeBaseCost: 300,
    upgradeCostMult: 1.75,
    perLevelLabel: '每级全剑攻 +4% · 产剑冷却 -1.2s',
  },
  void_talisman: {
    id: 'void_talisman',
    name: '乾坤遁空符',
    tag: '霸体疾步',
    color: '#6ce8ff',
    desc: '每次位移闪现后触发极速疾步 (+30% 移速) 并免疫减速与击退',
    unlockCost: 420,
    maxLevel: 5,
    upgradeBaseCost: 280,
    upgradeCostMult: 1.72,
    perLevelLabel: '每级极速霸体 +0.45s',
  },
  golden_toad: {
    id: 'golden_toad',
    name: '招财金蟾',
    tag: '仙商大亨',
    color: '#ffb84d',
    desc: '斩杀敌人额外掉战功灵魄，云游仙商全场享受专属灵魄折扣',
    unlockCost: 520,
    maxLevel: 5,
    upgradeBaseCost: 320,
    upgradeCostMult: 1.75,
    perLevelLabel: '每级斩杀 +2灵魄 · 仙商折扣 -4%',
  },
  soul_bell: {
    id: 'soul_bell',
    name: '太虚镇魂钟',
    tag: '绝境保命',
    color: '#c094ff',
    desc: '气血首次跌破 35% 时自动爆发震退敌阵，并张开高额护盾保命',
    unlockCost: 680,
    maxLevel: 5,
    upgradeBaseCost: 380,
    upgradeCostMult: 1.78,
    perLevelLabel: '每级护盾 +6% · 冷却 -3s',
  },
  beast_banner: {
    id: 'beast_banner',
    name: '山海万妖幡',
    tag: '御兽双携',
    color: '#ff6b8e',
    desc: '开局可同时携带 2 只洞府灵兽出战（自动补充最高星灵兽），大幅强化灵兽战力',
    unlockCost: 920,
    maxLevel: 5,
    upgradeBaseCost: 460,
    upgradeCostMult: 1.8,
    perLevelLabel: '每级随行灵兽伤害 +12% · 冷却 -4%',
  },
};

export const ARTIFACT_LIST: readonly ArtifactConfig[] = [
  ARTIFACTS.spirit_pearl,
  ARTIFACTS.sword_sheath,
  ARTIFACTS.void_talisman,
  ARTIFACTS.golden_toad,
  ARTIFACTS.soul_bell,
  ARTIFACTS.beast_banner,
];

export function getArtifactUpgradeCost(cfg: ArtifactConfig, currentLevel: number): number {
  if (currentLevel <= 0) return cfg.unlockCost;
  const raw = cfg.upgradeBaseCost * Math.pow(cfg.upgradeCostMult, currentLevel - 1);
  return Math.round(raw / 10) * 10;
}

export function getArtifactEffectSummary(id: ArtifactId, level: number): string {
  const lv = Math.max(1, level);
  switch (id) {
    case 'spirit_pearl':
      return `凝练回血 +${6 + lv * 2}% · 获 ${6 + lv * 2}% 护盾`;
    case 'sword_sheath':
      return `全剑攻 +${10 + lv * 4}% · 每 ${(12.4 - lv * 1.2).toFixed(1)}s 自动产剑`;
    case 'void_talisman':
      return `闪现后 ${(1.75 + lv * 0.45).toFixed(1)}s 移速+30% 且免控`;
    case 'golden_toad':
      return `斩杀 +${4 + lv * 2} 灵魄 · 仙商享 ${Math.round((1 - (0.1 + lv * 0.04)) * 100)}折`;
    case 'soul_bell':
      return `危血震退 + ${26 + lv * 6}% 护盾 (CD ${31 - lv * 3}s)`;
    case 'beast_banner':
      return `开局双灵兽出战 · 灵兽伤 +${10 + lv * 12}% · CD -${lv * 4}%`;
  }
}
