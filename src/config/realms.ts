import type { RealmConfig } from '../types';

export const REALMS: readonly RealmConfig[] = [
  {
    index: 0,
    name: '炼气期',
    title: '初引剑气',
    minPower: 0,
    colorHex: '#cfdce6',
    colorInt: 0xcfdce6,
    maxHpBonus: 0,
    speedBonus: 0,
    orbitSpeedBonus: 0,
    auraRadius: 42,
    triggersTalent: false,
  },
  {
    index: 1,
    name: '筑基期',
    title: '灵台筑剑',
    minPower: 180,
    colorHex: '#52e3a4',
    colorInt: 0x52e3a4,
    maxHpBonus: 35,
    speedBonus: 8,
    orbitSpeedBonus: 0.12,
    auraRadius: 50,
    triggersTalent: true,
  },
  {
    index: 2,
    name: '金丹期',
    title: '剑丹初成',
    minPower: 520,
    colorHex: '#48b8ff',
    colorInt: 0x48b8ff,
    maxHpBonus: 80,
    speedBonus: 14,
    orbitSpeedBonus: 0.24,
    auraRadius: 58,
    triggersTalent: true,
  },
  {
    index: 3,
    name: '元婴期',
    title: '剑婴显圣',
    minPower: 1350,
    colorHex: '#c07bff',
    colorInt: 0xc07bff,
    maxHpBonus: 140,
    speedBonus: 20,
    orbitSpeedBonus: 0.36,
    auraRadius: 68,
    triggersTalent: true,
  },
  {
    index: 4,
    name: '化神期',
    title: '万剑臣服',
    minPower: 3200,
    colorHex: '#ff9e3d',
    colorInt: 0xff9e3d,
    maxHpBonus: 220,
    speedBonus: 26,
    orbitSpeedBonus: 0.48,
    auraRadius: 78,
    triggersTalent: true,
  },
  {
    index: 5,
    name: '炼虚期',
    title: '太虚剑尊',
    minPower: 7200,
    colorHex: '#ff4d6d',
    colorInt: 0xff4d6d,
    maxHpBonus: 330,
    speedBonus: 32,
    orbitSpeedBonus: 0.62,
    auraRadius: 90,
    triggersTalent: true,
  },
  {
    index: 6,
    name: '大乘期',
    title: '八荒剑帝',
    minPower: 16000,
    colorHex: '#ffd859',
    colorInt: 0xffd859,
    maxHpBonus: 480,
    speedBonus: 38,
    orbitSpeedBonus: 0.78,
    auraRadius: 104,
    triggersTalent: true,
  },
] as const;

export function getRealmByPower(power: number): RealmConfig {
  let current = REALMS[0];
  for (let i = REALMS.length - 1; i >= 0; i--) {
    if (power >= REALMS[i].minPower) {
      current = REALMS[i];
      break;
    }
  }
  return current;
}

export function getNextRealmProgress(power: number, realmIndex: number): number {
  const cur = REALMS[realmIndex] ?? REALMS[0];
  const next = REALMS[realmIndex + 1];
  if (!next) return 1;
  const span = Math.max(1, next.minPower - cur.minPower);
  return Math.max(0, Math.min(1, (power - cur.minPower) / span));
}
