import { BEAST_LIST } from './beasts';
import { QUALITIES } from './qualities';
import { SWORD_TYPE_LIST } from './swordTypes';
import type { SaveData } from '../types';

export interface CodexMilestoneConfig {
  id: string;
  title: string;
  targetCount: number;
  rewardStones: number;
  atkBonusPct: number; // Cumulative passive bonus at this tier (e.g., 0.03 = +3%)
}

export const CODEX_TOTAL_ENTRIES = QUALITIES.length + SWORD_TYPE_LIST.length + BEAST_LIST.length;

export const CODEX_MILESTONES: readonly CodexMilestoneConfig[] = [
  { id: 'codex_7', title: '藏剑初成', targetCount: 7, rewardStones: 80, atkBonusPct: 0.03 },
  { id: 'codex_12', title: '万兵阅尽', targetCount: 12, rewardStones: 160, atkBonusPct: 0.06 },
  { id: 'codex_17', title: '山海博物', targetCount: 17, rewardStones: 280, atkBonusPct: 0.1 },
  { id: 'codex_22', title: '八荒剑典', targetCount: CODEX_TOTAL_ENTRIES, rewardStones: 500, atkBonusPct: 0.15 },
];

export interface CodexSummary {
  collected: number;
  total: number;
  pct: number;
  qualitiesCount: number;
  elementsCount: number;
  beastsCount: number;
  atkBonusPct: number;
  claimableCount: number;
  milestones: Array<
    CodexMilestoneConfig & {
      reached: boolean;
      claimed: boolean;
    }
  >;
}

export function computeCodexSummary(
  save: Pick<SaveData, 'discoveredQualities' | 'discoveredElements' | 'beasts' | 'claimedCodexMilestones'>
): CodexSummary {
  const qualitiesCount = Math.min(QUALITIES.length, new Set(save.discoveredQualities).size);
  const elementsCount = Math.min(SWORD_TYPE_LIST.length, new Set(save.discoveredElements).size);
  const beastsCount = Math.min(
    BEAST_LIST.length,
    Object.values(save.beasts).filter((b) => Boolean(b && b.count > 0)).length
  );
  const collected = qualitiesCount + elementsCount + beastsCount;
  const claimedSet = new Set(save.claimedCodexMilestones ?? []);

  let atkBonusPct = 0;
  let claimableCount = 0;
  const milestones = CODEX_MILESTONES.map((m) => {
    const reached = collected >= m.targetCount;
    const claimed = claimedSet.has(m.id);
    if (reached) {
      atkBonusPct = Math.max(atkBonusPct, m.atkBonusPct);
      if (!claimed) claimableCount += 1;
    }
    return { ...m, reached, claimed };
  });

  return {
    collected,
    total: CODEX_TOTAL_ENTRIES,
    pct: Math.min(100, Math.round((collected / Math.max(1, CODEX_TOTAL_ENTRIES)) * 100)),
    qualitiesCount,
    elementsCount,
    beastsCount,
    atkBonusPct,
    claimableCount,
    milestones,
  };
}
