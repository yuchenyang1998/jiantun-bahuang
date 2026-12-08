import type { BeastConfig, BeastId, OwnedBeast, WorkStationId } from '../types';

export const BEASTS: Record<BeastId, BeastConfig> = {
  frost_fox: {
    id: 'frost_fox',
    name: '玄冰灵狐',
    title: '寒霜控场灵兽',
    colorHex: '#64f0ff',
    colorInt: 0x64f0ff,
    accentHex: '#d8fbff',
    skillName: '灵狐冰锥',
    skillDesc: '每 3.2s 发射穿透冰锥，造成寒伤并减速敌人 2.2s',
    skillCooldown: 3.2,
    workBonusLabel: '打工：每分钟产灵石 + 出战移速 +6%',
    stonesPerHour: 24,
    battleStatBonus: { speedPct: 0.06 },
  },
  thunder_bird: {
    id: 'thunder_bird',
    name: '九霄青鸾',
    title: '雷霆收割灵兽',
    colorHex: '#a884ff',
    colorInt: 0xa884ff,
    accentHex: '#7ad8ff',
    skillName: '青鸾落雷',
    skillDesc: '每 3.0s 召唤紫霄链雷劈中至多 2 名近敌',
    skillCooldown: 3.0,
    workBonusLabel: '打工：每分钟产灵石 + 剑阵转速 +6%',
    stonesPerHour: 26,
    battleStatBonus: { orbitSpeedPct: 0.06 },
  },
  flame_qilin: {
    id: 'flame_qilin',
    name: '赤焰麒麟',
    title: '烈火爆发灵兽',
    colorHex: '#ff6e3b',
    colorInt: 0xff6e3b,
    accentHex: '#ffe066',
    skillName: '麒麟炎爆',
    skillDesc: '每 3.4s 吐出爆裂火球，对范围内敌阵造成高额灼伤',
    skillCooldown: 3.4,
    workBonusLabel: '打工：每分钟产灵石 + 全剑攻击 +8%',
    stonesPerHour: 28,
    battleStatBonus: { atkPct: 0.08 },
  },
  jade_turtle: {
    id: 'jade_turtle',
    name: '吞金灵龟',
    title: '聚财护主灵兽',
    colorHex: '#52e8a8',
    colorInt: 0x52e8a8,
    accentHex: '#ffe07d',
    skillName: '玄龟赐福',
    skillDesc: '每 4.0s 为主人回复 8% 气血并赐予护盾，产矿效率翻倍',
    skillCooldown: 4.0,
    workBonusLabel: '打工：双倍灵石产出 + 气血上限 +18',
    stonesPerHour: 48,
    battleStatBonus: { maxHpFlat: 18 },
  },
  blood_bat: {
    id: 'blood_bat',
    name: '幽冥妖蝠',
    title: '嗜血续航灵兽',
    colorHex: '#ff4884',
    colorInt: 0xff4884,
    accentHex: '#ffb3ce',
    skillName: '血蝠汲魂',
    skillDesc: '每 2.8s 袭咬近敌吸取血珠返还主人回血',
    skillCooldown: 2.8,
    workBonusLabel: '打工：每分钟产灵石 + 开局赠 1 把玄品飞剑',
    stonesPerHour: 26,
    battleStatBonus: { bonusStartSword: true },
  },
};

export const BEAST_LIST: readonly BeastConfig[] = [
  BEASTS.frost_fox,
  BEASTS.thunder_bird,
  BEASTS.flame_qilin,
  BEASTS.jade_turtle,
  BEASTS.blood_bat,
];

export const WORK_STATIONS: ReadonlyArray<{
  id: WorkStationId;
  name: string;
  desc: string;
  mult: number;
}> = [
  { id: 'mine', name: '灵石矿脉', desc: '派遣灵兽采矿，产石效率 ×1.25', mult: 1.25 },
  { id: 'furnace', name: '炼丹灵炉', desc: '派遣灵兽控火，产石并激活战前属性', mult: 1.0 },
  { id: 'forge', name: '聚灵剑台', desc: '派遣灵兽温剑，产石并激活战前属性', mult: 1.0 },
];

export function computeWorkforceYieldPerHour(
  beasts: Partial<Record<BeastId, OwnedBeast>>,
  stations: Record<WorkStationId, BeastId | null>
): number {
  let total = 0;
  for (const st of WORK_STATIONS) {
    const bid = stations[st.id];
    if (!bid) continue;
    const owned = beasts[bid];
    if (!owned || owned.count <= 0) continue;
    const cfg = BEASTS[bid];
    const starMult = 1 + (Math.max(1, owned.stars) - 1) * 0.25;
    const shinyMult = owned.shiny ? 1.35 : 1;
    total += cfg.stonesPerHour * st.mult * starMult * shinyMult;
  }
  return Math.round(total);
}

export function computeWorkforceBattleBonuses(
  beasts: Partial<Record<BeastId, OwnedBeast>>,
  stations: Record<WorkStationId, BeastId | null>
): { speedPct: number; orbitSpeedPct: number; atkPct: number; maxHpFlat: number; bonusStartSwords: number } {
  let speedPct = 0;
  let orbitSpeedPct = 0;
  let atkPct = 0;
  let maxHpFlat = 0;
  let bonusStartSwords = 0;

  const activeIds = new Set<BeastId>();
  for (const st of WORK_STATIONS) {
    const bid = stations[st.id];
    if (bid && beasts[bid] && beasts[bid]!.count > 0) {
      activeIds.add(bid);
    }
  }
  for (const bid of activeIds) {
    const owned = beasts[bid]!;
    const mult = 1 + (Math.max(1, owned.stars) - 1) * 0.2 + (owned.shiny ? 0.25 : 0);
    const b = BEASTS[bid].battleStatBonus;
    if (b.speedPct) speedPct += b.speedPct * mult;
    if (b.orbitSpeedPct) orbitSpeedPct += b.orbitSpeedPct * mult;
    if (b.atkPct) atkPct += b.atkPct * mult;
    if (b.maxHpFlat) maxHpFlat += Math.round(b.maxHpFlat * mult);
    if (b.bonusStartSword) bonusStartSwords += 1;
  }
  return { speedPct, orbitSpeedPct, atkPct, maxHpFlat, bonusStartSwords };
}

export function computePendingWorkforceStones(
  beasts: Partial<Record<BeastId, OwnedBeast>>,
  stations: Record<WorkStationId, BeastId | null>,
  lastHarvestAt: number,
  nowMs = Date.now()
): number {
  const perHour = computeWorkforceYieldPerHour(beasts, stations);
  if (perHour <= 0 || !Number.isFinite(lastHarvestAt) || lastHarvestAt <= 0) return 0;
  const elapsedHours = Math.min(12, Math.max(0, (nowMs - lastHarvestAt) / 3_600_000));
  return Math.floor(perHour * elapsedHours);
}
