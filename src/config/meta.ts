import type {
  AchievementConfig,
  AIPersonality,
  DifficultyConfig,
  DifficultyId,
  GameModeConfig,
  GameModeId,
  MetaUpgradeConfig,
} from '../types';

export const HERO_MAX_ASCENSION = 5;

export const HERO_ASCENSION_TITLES: readonly string[] = [
  '凡境',
  '一重·筑基',
  '二重·金丹',
  '三重·元婴',
  '四重·化神',
  '五重·飞升',
];

export function getHeroAscensionCost(currentLevel: number): number {
  const costs = [260, 520, 920, 1500, 2400];
  return costs[Math.max(0, Math.min(costs.length - 1, currentLevel))] ?? 2400;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  casual: {
    id: 'casual',
    name: '初入江湖',
    short: '轻松',
    aiHpMult: 0.85,
    aiSpeedMult: 0.94,
    aiBonusSwords: -1,
    aiMinQuality: 0,
    zoneSpeedMult: 0.88,
    bossIntervalSec: 64,
    stoneMult: 1.0,
    accentColor: '#63ebb2',
  },
  normal: {
    id: 'normal',
    name: '八荒争锋',
    short: '标准',
    aiHpMult: 1.0,
    aiSpeedMult: 1.0,
    aiBonusSwords: 0,
    aiMinQuality: 0,
    zoneSpeedMult: 1.0,
    bossIntervalSec: 50,
    stoneMult: 1.2,
    accentColor: '#f5ce6b',
  },
  master: {
    id: 'master',
    name: '九霄天劫',
    short: '宗师',
    aiHpMult: 1.32,
    aiSpeedMult: 1.07,
    aiBonusSwords: 4,
    aiMinQuality: 1,
    zoneSpeedMult: 1.18,
    bossIntervalSec: 36,
    stoneMult: 1.55,
    accentColor: '#ff7082',
  },
  immortal: {
    id: 'immortal',
    name: '天尊绝境',
    short: '天尊',
    aiHpMult: 1.68,
    aiSpeedMult: 1.12,
    aiBonusSwords: 8,
    aiMinQuality: 2,
    zoneSpeedMult: 1.3,
    bossIntervalSec: 28,
    stoneMult: 2.0,
    accentColor: '#d28aff',
  },
};

export const DIFFICULTY_LIST: readonly DifficultyConfig[] = [
  DIFFICULTIES.casual,
  DIFFICULTIES.normal,
  DIFFICULTIES.master,
  DIFFICULTIES.immortal,
];

export const GAME_MODES: Record<GameModeId, GameModeConfig> = {
  survival: {
    id: 'survival',
    name: '八荒演武',
    subtitle: '缩圈生存 · 16人角逐',
    durationHint: '3~6 分钟',
    desc: '天劫缩圈步步紧逼，16 位剑修同台竞技。搜集神剑、夺取剑冢秘宝，成为最后屹立八荒的剑尊！',
    mapRadius: 1850,
    aiCount: 15,
    hasShrinkZone: true,
    stoneMult: 1.0,
  },
  endless: {
    id: 'endless',
    name: '无尽剑海',
    subtitle: '无限吞噬 · 冲击巅峰',
    durationHint: '无时限挑战',
    desc: '强敌源源不断涌现，剑尊 Boss 周期降临。不断凝练神品剑阵，冲击个人最高战力与连斩纪录！',
    mapRadius: 2100,
    aiCount: 14,
    hasShrinkZone: false,
    stoneMult: 0.9,
  },
};

export const META_UPGRADES: readonly MetaUpgradeConfig[] = [
  {
    id: 'initSwords',
    name: '先天剑匣',
    desc: '开局额外携带凡品/灵品飞剑，抢占发育先机',
    maxLevel: 10,
    baseCost: 55,
    costStep: 50,
    costMult: 1.46,
    perLevelLabel: '+1 把初始飞剑（偶数级灵品）',
  },
  {
    id: 'maxHp',
    name: '洗髓锻体',
    desc: '永久提升所有角色的基础气血上限',
    maxLevel: 10,
    baseCost: 50,
    costStep: 45,
    costMult: 1.44,
    perLevelLabel: '+16 基础气血',
  },
  {
    id: 'orbitSpeed',
    name: '御剑心法',
    desc: '永久提升剑阵基础旋转速度，高频绞杀敌阵',
    maxLevel: 10,
    baseCost: 65,
    costStep: 60,
    costMult: 1.46,
    perLevelLabel: '+3.5% 剑阵转速',
  },
  {
    id: 'magnet',
    name: '灵识牵引',
    desc: '永久扩大飞剑拾取与吞噬磁吸半径',
    maxLevel: 10,
    baseCost: 50,
    costStep: 45,
    costMult: 1.44,
    perLevelLabel: '+7% 磁吸范围',
  },
  {
    id: 'critRate',
    name: '剑心通明',
    desc: '提升飞剑会心暴击几率，暴击造成 1.65 倍剑阵伤害',
    maxLevel: 10,
    baseCost: 75,
    costStep: 65,
    costMult: 1.47,
    perLevelLabel: '+3% 会心暴击率',
  },
  {
    id: 'skillHaste',
    name: '缩地成寸',
    desc: '永久缩减闪现、护盾与英雄大招的冷却时间',
    maxLevel: 10,
    baseCost: 80,
    costStep: 70,
    costMult: 1.47,
    perLevelLabel: '-3.5% 全技能冷却',
  },
  {
    id: 'startingSouls',
    name: '仙商贵宾',
    desc: '每局开局自带战功灵魄，初见云游仙商即可抢购遗物',
    maxLevel: 10,
    baseCost: 65,
    costStep: 60,
    costMult: 1.45,
    perLevelLabel: '开局 +10 战功灵魄',
  },
  {
    id: 'stoneGain',
    name: '聚宝道纹',
    desc: '单局结算获得的灵石收益永久提升',
    maxLevel: 10,
    baseCost: 85,
    costStep: 75,
    costMult: 1.48,
    perLevelLabel: '+8% 灵石收益',
  },
];

export const ACHIEVEMENTS: readonly AchievementConfig[] = [
  { id: 'first_blood', name: '初露锋芒', desc: '首次击败一名敌方剑修', rewardStones: 35 },
  { id: 'devour_100', name: '百剑归宗', desc: '累计吞噬收集 100 把飞剑', rewardStones: 50 },
  { id: 'devour_600', name: '剑海无涯', desc: '累计吞噬收集 600 把飞剑', rewardStones: 110 },
  { id: 'devour_2500', name: '万兵葬渊', desc: '累计吞噬收集 2,500 把飞剑', rewardStones: 260 },
  { id: 'realm_jindan', name: '金丹大道', desc: '单局突破至「金丹期」', rewardStones: 60 },
  { id: 'realm_huashen', name: '化神威压', desc: '单局突破至「化神期」', rewardStones: 120 },
  { id: 'realm_dacheng', name: '八荒剑帝', desc: '单局突破至「大乘期」', rewardStones: 220 },
  { id: 'survival_win', name: '独步八荒', desc: '在「八荒演武」模式中夺得第一名', rewardStones: 130 },
  { id: 'master_win', name: '宗师劫主', desc: '在「宗师」或更高难度赢得八荒演武', rewardStones: 240 },
  { id: 'immortal_win', name: '天尊证道', desc: '在「天尊」绝境难度赢得八荒演武', rewardStones: 420 },
  { id: 'kill_streak_5', name: '剑斩五雄', desc: '单局击败至少 5 名剑修', rewardStones: 75 },
  { id: 'kill_streak_12', name: '修罗灭世', desc: '单局击败至少 12 名剑修', rewardStones: 200 },
  { id: 'total_kills_100', name: '百战剑尊', desc: '累计击败 100 名敌方剑修', rewardStones: 220 },
  { id: 'power_5000', name: '万剑朝宗', desc: '单局战力突破 5,000', rewardStones: 100 },
  { id: 'power_15000', name: '破界剑圣', desc: '单局战力突破 15,000', rewardStones: 280 },
  { id: 'divine_sword', name: '太初神兵', desc: '在图鉴中点亮「神品」飞剑', rewardStones: 140 },
  { id: 'first_beast', name: '初结灵契', desc: '收服或孵化首只山海灵兽', rewardStones: 60 },
  { id: 'shiny_beast', name: '天选闪光', desc: '拥有至少 1 只「★闪光」异色灵兽', rewardStones: 180 },
  { id: 'all_beasts', name: '山海御灵宗', desc: '集齐全部 8 种山海灵兽图鉴', rewardStones: 380 },
  { id: 'artifact_master', name: '法宝满匣', desc: '解锁至少 3 件本命法宝', rewardStones: 200 },
];

export const AI_CULTIVATOR_NAMES: readonly string[] = [
  '叶孤城',
  '萧炎陵',
  '韩立言',
  '陆雪琪',
  '云澈风',
  '慕容霜',
  '燕赤霞',
  '青冥子',
  '紫电真君',
  '南宫婉',
  '白玉京',
  '血煞老祖',
  '无名剑客',
  '沈千秋',
  '玄机道人',
  '顾清尘',
  '洛璃仙子',
  '楚天阔',
  '秦牧歌',
  '谢晓峰',
  '厉飞雨',
  '司空摘星',
  '太白剑痴',
  '赤霄真人',
];

export const AI_PERSONALITIES: readonly AIPersonality[] = [
  'gatherer',
  'hunter',
  'opportunist',
  'treasure',
  'balanced',
];

export function getMetaUpgradeCost(config: MetaUpgradeConfig, currentLevel: number): number {
  const mult = config.costMult ?? 1.45;
  const raw = config.baseCost * Math.pow(mult, currentLevel);
  return Math.max(config.baseCost, Math.round(raw / 5) * 5);
}
