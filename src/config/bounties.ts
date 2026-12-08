import type { DailyBountyConfig, DailyBountyState } from '../types';

export const DAILY_ALL_CLEAR_BONUS = 180;

export const DAILY_BOUNTY_POOL: readonly DailyBountyConfig[] = [
  {
    id: 'kills_6',
    title: '八荒斩将',
    desc: '累计击败 6 名敌方剑修',
    metric: 'kills',
    target: 6,
    rewardStones: 90,
  },
  {
    id: 'devour_80',
    title: '万剑归匣',
    desc: '累计吞噬收集 80 把飞剑',
    metric: 'swords',
    target: 80,
    rewardStones: 80,
  },
  {
    id: 'beasts_2',
    title: '山海御灵',
    desc: '战局收服或孵化 2 只山海灵兽',
    metric: 'beasts',
    target: 2,
    rewardStones: 110,
  },
  {
    id: 'merchant_2',
    title: '仙商雅客',
    desc: '在云游奇珍阁完成 2 次交易',
    metric: 'merchantBuys',
    target: 2,
    rewardStones: 100,
  },
  {
    id: 'chests_2',
    title: '秘境寻宝',
    desc: '开启 2 个秘境神匣',
    metric: 'chests',
    target: 2,
    rewardStones: 95,
  },
  {
    id: 'power_3000',
    title: '剑意破境',
    desc: '单局巅峰战力达到 3,000',
    metric: 'peakPower',
    target: 3000,
    rewardStones: 120,
  },
  {
    id: 'matches_2',
    title: '问剑江湖',
    desc: '完成 2 局任意模式对局',
    metric: 'matches',
    target: 2,
    rewardStones: 85,
  },
  {
    id: 'survive_180',
    title: '长生剑客',
    desc: '累计在战局中存活 180 秒',
    metric: 'survivalSec',
    target: 180,
    rewardStones: 90,
  },
];

export function getTodayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Deterministic daily pick of 3 distinct bounties based on local calendar date */
export function getDailyBountiesForDate(dateKey: string): DailyBountyConfig[] {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const indices: number[] = [];
  const poolLen = DAILY_BOUNTY_POOL.length;
  let cursor = Math.abs(hash) % poolLen;
  while (indices.length < 3) {
    if (!indices.includes(cursor)) {
      indices.push(cursor);
    }
    cursor = (cursor + 3) % poolLen;
  }
  return indices.map((idx) => DAILY_BOUNTY_POOL[idx]);
}

export function createDailyBountyState(dateKey = getTodayKey()): DailyBountyState {
  return {
    dateKey,
    progress: {},
    claimedIds: [],
    bonusClaimed: false,
  };
}

export function countClaimableDailyRewards(state: DailyBountyState): number {
  const bounties = getDailyBountiesForDate(state.dateKey);
  let claimable = 0;
  let allDone = true;
  for (const b of bounties) {
    const val = state.progress[b.id] ?? 0;
    const done = val >= b.target;
    if (!done) allDone = false;
    if (done && !state.claimedIds.includes(b.id)) {
      claimable += 1;
    }
  }
  if (allDone && !state.bonusClaimed) {
    claimable += 1;
  }
  return claimable;
}
