export interface RankTierConfig {
  id: string;
  name: string;
  short: string;
  minScore: number;
  color: string;
  bgGradient: string;
  emblem: string;
}

export const RANK_TIERS: readonly RankTierConfig[] = [
  {
    id: 'mortal',
    name: '凡尘剑徒',
    short: '剑徒',
    minScore: 0,
    color: '#6b7d75',
    bgGradient: 'linear-gradient(135deg, #4b5d56, #2d3c36)',
    emblem: '🌱',
  },
  {
    id: 'wanderer',
    name: '江湖侠客',
    short: '侠客',
    minScore: 220,
    color: '#239e6d',
    bgGradient: 'linear-gradient(135deg, #1d8a5e, #12523a)',
    emblem: '🎋',
  },
  {
    id: 'disciple',
    name: '宗门真传',
    short: '真传',
    minScore: 650,
    color: '#2580d8',
    bgGradient: 'linear-gradient(135deg, #2273c4, #144478)',
    emblem: '💠',
  },
  {
    id: 'elder',
    name: '金丹长老',
    short: '长老',
    minScore: 1500,
    color: '#8f42db',
    bgGradient: 'linear-gradient(135deg, #8137c9, #491b78)',
    emblem: '🔮',
  },
  {
    id: 'grandmaster',
    name: '剑道宗师',
    short: '宗师',
    minScore: 3000,
    color: '#d97716',
    bgGradient: 'linear-gradient(135deg, #d67615, #7d3e07)',
    emblem: '⚔️',
  },
  {
    id: 'sovereign',
    name: '九霄剑尊',
    short: '剑尊',
    minScore: 5500,
    color: '#d6284c',
    bgGradient: 'linear-gradient(135deg, #d4264a, #751025)',
    emblem: '🔥',
  },
  {
    id: 'supreme',
    name: '八荒至尊',
    short: '至尊',
    minScore: 9500,
    color: '#c98a09',
    bgGradient: 'linear-gradient(135deg, #e8ad22, #8c5206)',
    emblem: '👑',
  },
];

export interface RankEvaluation {
  score: number;
  tier: RankTierConfig;
  nextTier: RankTierConfig | null;
  progressPct: number;
  pointsToNext: number;
}

/**
 * Computes a deterministic Swordsmanship Ladder score from public combat records,
 * so both local profile & Cloudflare Global Leaderboard share identical rank badges!
 */
export function computeRankScore(stats: {
  bestPower: number;
  totalWins: number;
  totalKills: number;
}): number {
  const powerPts = Math.floor(Math.max(0, stats.bestPower) / 6);
  const winPts = Math.max(0, stats.totalWins) * 260;
  const killPts = Math.max(0, stats.totalKills) * 18;
  return powerPts + winPts + killPts;
}

export function evaluateRank(stats: {
  bestPower: number;
  totalWins: number;
  totalKills: number;
}): RankEvaluation {
  const score = computeRankScore(stats);
  let tierIdx = 0;
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (score >= RANK_TIERS[i].minScore) {
      tierIdx = i;
      break;
    }
  }
  const tier = RANK_TIERS[tierIdx];
  const nextTier = RANK_TIERS[tierIdx + 1] ?? null;
  if (!nextTier) {
    return { score, tier, nextTier: null, progressPct: 100, pointsToNext: 0 };
  }
  const span = Math.max(1, nextTier.minScore - tier.minScore);
  const gained = Math.max(0, score - tier.minScore);
  return {
    score,
    tier,
    nextTier,
    progressPct: Math.min(100, Math.round((gained / span) * 100)),
    pointsToNext: Math.max(0, nextTier.minScore - score),
  };
}
