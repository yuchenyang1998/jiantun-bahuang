import type {
  AchievementConfig,
  AIPersonality,
  DifficultyConfig,
  DifficultyId,
  GameModeConfig,
  GameModeId,
  MetaUpgradeConfig,
} from '../types';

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
    stoneMult: 1.25,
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
    stoneMult: 1.65,
    accentColor: '#ff7082',
  },
};

export const DIFFICULTY_LIST: readonly DifficultyConfig[] = [
  DIFFICULTIES.casual,
  DIFFICULTIES.normal,
  DIFFICULTIES.master,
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
    desc: '开局额外携带凡品/灵品飞剑',
    maxLevel: 5,
    baseCost: 50,
    costStep: 55,
    perLevelLabel: '+2 把初始飞剑',
  },
  {
    id: 'maxHp',
    name: '洗髓锻体',
    desc: '永久提升所有角色的基础气血上限',
    maxLevel: 6,
    baseCost: 45,
    costStep: 50,
    perLevelLabel: '+18 基础气血',
  },
  {
    id: 'orbitSpeed',
    name: '御剑心法',
    desc: '永久提升剑阵基础旋转速度',
    maxLevel: 5,
    baseCost: 60,
    costStep: 65,
    perLevelLabel: '+5% 剑阵转速',
  },
  {
    id: 'magnet',
    name: '灵识牵引',
    desc: '永久扩大飞剑拾取与吞噬磁吸半径',
    maxLevel: 5,
    baseCost: 45,
    costStep: 50,
    perLevelLabel: '+10% 磁吸范围',
  },
  {
    id: 'stoneGain',
    name: '聚宝道纹',
    desc: '单局结算获得的灵石数量提升',
    maxLevel: 5,
    baseCost: 70,
    costStep: 75,
    perLevelLabel: '+12% 灵石收益',
  },
];

export const ACHIEVEMENTS: readonly AchievementConfig[] = [
  { id: 'first_blood', name: '初露锋芒', desc: '首次击败一名敌方剑修', rewardStones: 40 },
  { id: 'devour_100', name: '百剑归宗', desc: '累计吞噬收集 100 把飞剑', rewardStones: 60 },
  { id: 'devour_600', name: '剑海无涯', desc: '累计吞噬收集 600 把飞剑', rewardStones: 140 },
  { id: 'realm_jindan', name: '金丹大道', desc: '单局突破至「金丹期」', rewardStones: 70 },
  { id: 'realm_huashen', name: '化神威压', desc: '单局突破至「化神期」', rewardStones: 150 },
  { id: 'realm_dacheng', name: '八荒剑帝', desc: '单局突破至「大乘期」', rewardStones: 280 },
  { id: 'survival_win', name: '独步八荒', desc: '在「八荒演武」模式中夺得第一名', rewardStones: 160 },
  { id: 'kill_streak_5', name: '剑斩五雄', desc: '单局击败至少 5 名剑修', rewardStones: 90 },
  { id: 'power_5000', name: '万剑朝宗', desc: '单局战力突破 5,000', rewardStones: 120 },
  { id: 'divine_sword', name: '太初神兵', desc: '在图鉴中点亮「神品」飞剑', rewardStones: 180 },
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
  return config.baseCost + currentLevel * config.costStep;
}
