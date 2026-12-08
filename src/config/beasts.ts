import type { BeastConfig, BeastId, OwnedBeast, WorkStationId } from '../types';

export const BEAST_EGG_COST = 320;
export const WORK_STATION_MAX_LEVEL = 5;

export function getWorkStationUpgradeCost(currentLevel: number): number {
  const costs = [180, 360, 680, 1150];
  return costs[Math.max(0, Math.min(costs.length - 1, currentLevel - 1))] ?? 1150;
}

export function getBeastStarUpCost(currentStars: number): number {
  const costs = [180, 380, 720, 1280];
  return costs[Math.max(0, Math.min(costs.length - 1, currentStars - 1))] ?? 1280;
}

export const BEASTS: Record<BeastId, BeastConfig> = {
  frost_fox: {
    id: 'frost_fox',
    name: '玄冰灵狐',
    title: '寒霜控场灵兽',
    rarity: 'common',
    colorHex: '#64f0ff',
    colorInt: 0x64f0ff,
    accentHex: '#d8fbff',
    skillName: '灵狐冰锥',
    skillDesc: '每 3.2s 发射穿透冰锥，造成寒伤并减速敌人 2.2s',
    skillCooldown: 3.2,
    workBonusLabel: '打工：产灵石 + 出战移速 +6%',
    stonesPerHour: 24,
    battleStatBonus: { speedPct: 0.06 },
  },
  thunder_bird: {
    id: 'thunder_bird',
    name: '九霄青鸾',
    title: '雷霆收割灵兽',
    rarity: 'common',
    colorHex: '#a884ff',
    colorInt: 0xa884ff,
    accentHex: '#7ad8ff',
    skillName: '青鸾落雷',
    skillDesc: '每 3.0s 召唤紫霄链雷劈中至多 2 名近敌',
    skillCooldown: 3.0,
    workBonusLabel: '打工：产灵石 + 剑阵转速 +6%',
    stonesPerHour: 26,
    battleStatBonus: { orbitSpeedPct: 0.06 },
  },
  flame_qilin: {
    id: 'flame_qilin',
    name: '赤焰麒麟',
    title: '烈火爆发灵兽',
    rarity: 'rare',
    colorHex: '#ff6e3b',
    colorInt: 0xff6e3b,
    accentHex: '#ffe066',
    skillName: '麒麟炎爆',
    skillDesc: '每 3.4s 吐出爆裂火球，对范围内敌阵造成高额灼伤',
    skillCooldown: 3.4,
    workBonusLabel: '打工：产灵石 + 全剑攻击 +8%',
    stonesPerHour: 30,
    battleStatBonus: { atkPct: 0.08 },
  },
  jade_turtle: {
    id: 'jade_turtle',
    name: '吞金灵龟',
    title: '聚财护主灵兽',
    rarity: 'rare',
    colorHex: '#52e8a8',
    colorInt: 0x52e8a8,
    accentHex: '#ffe07d',
    skillName: '玄龟赐福',
    skillDesc: '每 4.0s 为主人回复 8% 气血并赐予护盾，产矿效率翻倍',
    skillCooldown: 4.0,
    workBonusLabel: '打工：双倍产石 + 气血上限 +20',
    stonesPerHour: 48,
    battleStatBonus: { maxHpFlat: 20 },
  },
  blood_bat: {
    id: 'blood_bat',
    name: '幽冥妖蝠',
    title: '嗜血续航灵兽',
    rarity: 'rare',
    colorHex: '#ff4884',
    colorInt: 0xff4884,
    accentHex: '#ffb3ce',
    skillName: '血蝠汲魂',
    skillDesc: '每 2.8s 袭咬近敌吸取血珠返还主人回血',
    skillCooldown: 2.8,
    workBonusLabel: '打工：产灵石 + 开局赠 1 把玄品飞剑',
    stonesPerHour: 28,
    battleStatBonus: { bonusStartSword: true },
  },
  jade_deer: {
    id: 'jade_deer',
    name: '碧玉灵鹿',
    title: '森罗治愈灵兽',
    rarity: 'epic',
    colorHex: '#6bff9c',
    colorInt: 0x6bff9c,
    accentHex: '#fff0a8',
    skillName: '青木甘露',
    skillDesc: '每 3.6s 为主人回复 10% 气血并赋予 2.2s 极速疾行',
    skillCooldown: 3.6,
    workBonusLabel: '打工：产灵石 + 磁吸范围 +12%',
    stonesPerHour: 38,
    battleStatBonus: { magnetPct: 0.12 },
  },
  iron_tiger: {
    id: 'iron_tiger',
    name: '镇岳玄虎',
    title: '破甲重击灵兽',
    rarity: 'epic',
    colorHex: '#ffbe4d',
    colorInt: 0xffbe4d,
    accentHex: '#fff3c4',
    skillName: '白虎裂岳',
    skillDesc: '每 3.1s 扑向强敌拍出金爪冲击，造成重伤并强力击退',
    skillCooldown: 3.1,
    workBonusLabel: '打工：高产灵石 + 会心暴伤 +18%',
    stonesPerHour: 44,
    battleStatBonus: { critDmgPct: 0.18, atkPct: 0.06 },
  },
  celestial_dragon: {
    id: 'celestial_dragon',
    name: '太初应龙',
    title: '神话三系龙尊',
    rarity: 'mythic',
    colorHex: '#ffe46b',
    colorInt: 0xffe46b,
    accentHex: '#7ef2ff',
    skillName: '太初龙息',
    skillDesc: '每 2.6s 降下冰火雷三重龙息轰炸多目标，全能清场神兽',
    skillCooldown: 2.6,
    workBonusLabel: '打工：超高产石 + 开局赠 1 把地品元素神兵',
    stonesPerHour: 76,
    battleStatBonus: { atkPct: 0.1, bonusTier3Sword: true },
  },
};

export const BEAST_LIST: readonly BeastConfig[] = [
  BEASTS.frost_fox,
  BEASTS.thunder_bird,
  BEASTS.flame_qilin,
  BEASTS.jade_turtle,
  BEASTS.blood_bat,
  BEASTS.jade_deer,
  BEASTS.iron_tiger,
  BEASTS.celestial_dragon,
];

export const WORK_STATIONS: ReadonlyArray<{
  id: WorkStationId;
  name: string;
  desc: string;
  mult: number;
}> = [
  { id: 'mine', name: '灵石矿脉', desc: '派遣灵兽采矿，基础产石 ×1.25', mult: 1.25 },
  { id: 'furnace', name: '炼丹灵炉', desc: '派遣灵兽控火，产石并放大战前属性', mult: 1.0 },
  { id: 'forge', name: '聚灵剑台', desc: '派遣灵兽温剑，产石并放大战前属性', mult: 1.0 },
];

export function rollWildBeastId(): BeastId {
  const r = Math.random();
  if (r < 0.05) return 'celestial_dragon';
  if (r < 0.15) return 'iron_tiger';
  if (r < 0.27) return 'jade_deer';
  const base: BeastId[] = ['frost_fox', 'thunder_bird', 'flame_qilin', 'jade_turtle', 'blood_bat'];
  return base[Math.floor(Math.random() * base.length)];
}

export function rollBeastEgg(hatchIndex: number): { id: BeastId; shiny: boolean } {
  const shiny = Math.random() < 0.15;
  // Every 5th hatch guarantees Epic or Mythic!
  const isPity = (hatchIndex + 1) % 5 === 0;
  const r = Math.random();
  if (isPity) {
    if (r < 0.28) return { id: 'celestial_dragon', shiny };
    return { id: r < 0.64 ? 'iron_tiger' : 'jade_deer', shiny };
  }
  if (r < 0.09) return { id: 'celestial_dragon', shiny };
  if (r < 0.24) return { id: 'iron_tiger', shiny };
  if (r < 0.39) return { id: 'jade_deer', shiny };
  const base: BeastId[] = ['frost_fox', 'thunder_bird', 'flame_qilin', 'jade_turtle', 'blood_bat'];
  return { id: base[Math.floor(Math.random() * base.length)], shiny };
}

export function computeWorkforceYieldPerHour(
  beasts: Partial<Record<BeastId, OwnedBeast>>,
  stations: Record<WorkStationId, BeastId | null>,
  stationLevels?: Partial<Record<WorkStationId, number>>
): number {
  let total = 0;
  for (const st of WORK_STATIONS) {
    const bid = stations[st.id];
    if (!bid) continue;
    const owned = beasts[bid];
    if (!owned || owned.count <= 0) continue;
    const cfg = BEASTS[bid];
    const stLv = Math.max(1, stationLevels?.[st.id] ?? 1);
    const stLvMult = 1 + (stLv - 1) * 0.25;
    const starMult = 1 + (Math.max(1, owned.stars) - 1) * 0.25;
    const shinyMult = owned.shiny ? 1.35 : 1;
    total += cfg.stonesPerHour * st.mult * stLvMult * starMult * shinyMult;
  }
  return Math.round(total);
}

export function computeWorkforceBattleBonuses(
  beasts: Partial<Record<BeastId, OwnedBeast>>,
  stations: Record<WorkStationId, BeastId | null>,
  stationLevels?: Partial<Record<WorkStationId, number>>
): {
  speedPct: number;
  orbitSpeedPct: number;
  atkPct: number;
  maxHpFlat: number;
  magnetPct: number;
  critDmgPct: number;
  bonusStartSwords: number;
  bonusTier3Swords: number;
} {
  let speedPct = 0;
  let orbitSpeedPct = 0;
  let atkPct = 0;
  let maxHpFlat = 0;
  let magnetPct = 0;
  let critDmgPct = 0;
  let bonusStartSwords = 0;
  let bonusTier3Swords = 0;

  const seen = new Set<BeastId>();
  for (const st of WORK_STATIONS) {
    const bid = stations[st.id];
    if (!bid || seen.has(bid)) continue;
    const owned = beasts[bid];
    if (!owned || owned.count <= 0) continue;
    seen.add(bid);

    const stLv = Math.max(1, stationLevels?.[st.id] ?? 1);
    const stLvMult = 1 + (stLv - 1) * 0.18;
    const mult = (1 + (Math.max(1, owned.stars) - 1) * 0.2 + (owned.shiny ? 0.25 : 0)) * stLvMult;
    const b = BEASTS[bid].battleStatBonus;
    if (b.speedPct) speedPct += b.speedPct * mult;
    if (b.orbitSpeedPct) orbitSpeedPct += b.orbitSpeedPct * mult;
    if (b.atkPct) atkPct += b.atkPct * mult;
    if (b.maxHpFlat) maxHpFlat += Math.round(b.maxHpFlat * mult);
    if (b.magnetPct) magnetPct += b.magnetPct * mult;
    if (b.critDmgPct) critDmgPct += b.critDmgPct * mult;
    if (b.bonusStartSword) bonusStartSwords += 1;
    if (b.bonusTier3Sword) bonusTier3Swords += 1;
  }
  return {
    speedPct,
    orbitSpeedPct,
    atkPct,
    maxHpFlat,
    magnetPct,
    critDmgPct,
    bonusStartSwords,
    bonusTier3Swords,
  };
}

export function computePendingWorkforceStones(
  beasts: Partial<Record<BeastId, OwnedBeast>>,
  stations: Record<WorkStationId, BeastId | null>,
  lastHarvestAt: number,
  nowMs = Date.now(),
  stationLevels?: Partial<Record<WorkStationId, number>>
): number {
  const perHour = computeWorkforceYieldPerHour(beasts, stations, stationLevels);
  if (perHour <= 0 || !Number.isFinite(lastHarvestAt) || lastHarvestAt <= 0) return 0;
  const elapsedHours = Math.min(12, Math.max(0, (nowMs - lastHarvestAt) / 3_600_000));
  return Math.floor(perHour * elapsedHours);
}
