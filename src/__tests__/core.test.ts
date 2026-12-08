import { describe, expect, it } from 'vitest';
import { normalizeAlias, normalizeSyncCode, timingSafeEqual, validateSaveObject } from '../../functions/api/_shared';
import { ARTIFACT_LIST, getArtifactUpgradeCost } from '../config/artifacts';
import {
  BEAST_LIST,
  BEASTS,
  computePendingWorkforceStones,
  computeWorkforceBattleBonuses,
  computeWorkforceYieldPerHour,
  rollBeastEgg,
} from '../config/beasts';
import { countClaimableDailyRewards, createDailyBountyState, getDailyBountiesForDate } from '../config/bounties';
import { CHARACTERS } from '../config/characters';
import { CODEX_TOTAL_ENTRIES, computeCodexSummary } from '../config/codex';
import {
  ACHIEVEMENTS,
  DIFFICULTIES,
  getHeroAscensionCost,
  getMetaUpgradeCost,
  HERO_MAX_ASCENSION,
  META_UPGRADES,
} from '../config/meta';
import { getRealmByPower } from '../config/realms';
import { computeRankScore, evaluateRank, RANK_TIERS } from '../config/ranks';
import { RELIC_LIST, rollMerchantOffers } from '../config/relics';
import { computeActiveSynergies, evaluateTalentSynergyHint, sumSynergyEffects } from '../config/synergies';
import { rollTalentChoices } from '../config/talents';
import { resolvePairCombat, type CombatantView, type CombatStepResult } from '../game/CombatResolver';
import { SpatialGrid } from '../game/SpatialGrid';
import { SwordFormation, type SwordStatModifiers } from '../game/SwordFormation';

const defaultMods: SwordStatModifiers = {
  atkMult: 1,
  durabilityMult: 1,
  radiusMult: 1,
  synthesisThresholdReduction: 0,
  maxVisualSwords: 60,
};

function makeCombatant(id: string, x: number, y: number, overrides: Partial<CombatantView> = {}): CombatantView {
  const formation = new SwordFormation();
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: 120,
    maxHp: 120,
    alive: true,
    orbitSpeed: 2.3,
    radiusMult: 1,
    dashing: false,
    burstActive: false,
    shieldActive: false,
    formation,
    giantKillerBonus: 0,
    thunderBonus: 0,
    iceBonus: 0,
    fireBonus: 0,
    vampireBonus: 0,
    isPlayer: id === 'player',
    applyChill: () => {},
    healHp(amount: number) {
      this.hp = Math.min(this.maxHp, this.hp + amount);
    },
    applyKnockback: () => {},
    ...overrides,
  };
}

describe('SwordFormation', () => {
  it('arranges swords into multiple concentric rings as count grows', () => {
    const f = new SwordFormation();
    for (let i = 0; i < 22; i++) {
      f.addSword(0, 'standard', defaultMods);
    }
    const ringIndices = new Set(f.swords.map((s) => s.ringIndex));
    expect(ringIndices.size).toBeGreaterThanOrEqual(2);
    expect(f.outerRadius).toBeGreaterThan(90);
  });

  it('auto-synthesizes 4 lower-tier swords into higher-tier once density threshold is met', () => {
    const f = new SwordFormation();
    let synthesizedCount = 0;
    for (let i = 0; i < 38; i++) {
      const res = f.addSword(0, 'standard', defaultMods);
      synthesizedCount += res.synthesized.length;
    }
    expect(synthesizedCount).toBeGreaterThan(0);
    expect(f.swords.some((s) => s.quality >= 1)).toBe(true);
  });

  it('caps visual sword count while preserving logical sword growth at huge counts', () => {
    const f = new SwordFormation();
    const tightMods: SwordStatModifiers = { ...defaultMods, maxVisualSwords: 40 };
    for (let i = 0; i < 260; i++) {
      f.addSword(6, 'standard', tightMods);
    }
    expect(f.swords.length).toBeLessThanOrEqual(40);
    expect(f.totalLogicalSwords).toBe(260);
    expect(f.totalPower).toBeGreaterThan(200000);
  });
});

describe('CombatResolver', () => {
  it('resolves sword clashes and damages durability without instant stat-check wipes', () => {
    const a = makeCombatant('player', 0, 0);
    const b = makeCombatant('enemy', 100, 0);
    a.formation.addSword(1, 'standard', defaultMods);
    b.formation.addSword(1, 'standard', defaultMods);
    // Align facing swords directly at midpoint (50, 0)
    a.formation.swords[0].angle = 0;
    a.formation.swords[0].radius = 50;
    b.formation.swords[0].angle = Math.PI;
    b.formation.swords[0].radius = 50;

    const result: CombatStepResult = { fx: [], kills: [] };
    resolvePairCombat(a, b, result);

    expect(result.fx.some((e) => e.type === 'clash')).toBe(true);
    expect(a.formation.swords[0].durability).toBeLessThan(a.formation.swords[0].maxDurability);
    expect(b.formation.swords[0].durability).toBeLessThan(b.formation.swords[0].maxDurability);
  });

  it('allows exposed cultivator (0 swords) to take direct body damage and be defeated', () => {
    const a = makeCombatant('player', 0, 0);
    const b = makeCombatant('enemy', 54, 0, { hp: 20, maxHp: 100 });
    a.formation.addSword(4, 'fire', defaultMods);
    a.formation.swords[0].angle = 0;
    a.formation.swords[0].radius = 54;

    const result: CombatStepResult = { fx: [], kills: [] };
    resolvePairCombat(a, b, result);

    expect(b.alive).toBe(false);
    expect(result.kills.length).toBe(1);
    expect(result.kills[0].killer.id).toBe('player');
  });

  it('applies ice chill effect on contact', () => {
    let chilled = 0;
    const a = makeCombatant('player', 0, 0);
    const b = makeCombatant('enemy', 100, 0, {
      applyChill: (d) => {
        chilled = d;
      },
    });
    a.formation.addSword(2, 'ice', defaultMods);
    b.formation.addSword(1, 'standard', defaultMods);
    a.formation.swords[0].angle = 0;
    a.formation.swords[0].radius = 50;
    b.formation.swords[0].angle = Math.PI;
    b.formation.swords[0].radius = 50;

    const result: CombatStepResult = { fx: [], kills: [] };
    resolvePairCombat(a, b, result);
    expect(chilled).toBeGreaterThan(0);
  });
});

describe('SpatialGrid & Progression', () => {
  it('queries items accurately across spatial cells', () => {
    const grid = new SpatialGrid<{ id: number; x: number; y: number }>(100);
    grid.insert({ id: 1, x: 10, y: 10 });
    grid.insert({ id: 2, x: 95, y: 15 });
    grid.insert({ id: 3, x: 400, y: 400 });

    const hits = grid.queryRadius(20, 20, 100);
    expect(hits.map((h) => h.id).sort()).toEqual([1, 2]);
  });

  it('maps combat power to cultivation realms and rolls distinct talents', () => {
    expect(getRealmByPower(0).name).toBe('炼气期');
    expect(getRealmByPower(600).name).toBe('金丹期');
    expect(getRealmByPower(17000).name).toBe('大乘期');

    const picks = rollTalentChoices({}, 3, 2);
    expect(picks.length).toBe(3);
    expect(new Set(picks.map((p) => p.id)).size).toBe(3);
  });
});

describe('Cloud Save Validation & Security', () => {
  it('normalizes valid sync codes and rejects malformed inputs', () => {
    expect(normalizeSyncCode('jt-ab12-cd34')).toBe('JT-AB12-CD34');
    expect(normalizeSyncCode('AB12CD34')).toBe('JT-AB12-CD34');
    expect(normalizeSyncCode('invalid')).toBeNull();
  });

  it('allows clean aliases and rejects XSS / HTML characters', () => {
    expect(normalizeAlias('青玄剑客_01')?.display).toBe('青玄剑客_01');
    expect(normalizeAlias('a"><svg>')).toBeNull();
    expect(normalizeAlias('<script>')).toBeNull();
    expect(normalizeAlias('a')).toBeNull();
  });

  it('rejects negative, NaN, or infinite save values and compares hashes safely', () => {
    expect(
      validateSaveObject({
        version: 1,
        spiritStones: 120,
        totalKills: 5,
        records: { survival: { bestPower: 800, wins: 1 }, endless: { bestPower: 1200 } },
      })?.bestPower
    ).toBe(1200);
    expect(validateSaveObject({ version: 1, spiritStones: -10 })).toBeNull();
    expect(validateSaveObject({ version: 1, spiritStones: Number.POSITIVE_INFINITY })).toBeNull();
    expect(timingSafeEqual('abcdef', 'abcdef')).toBe(true);
    expect(timingSafeEqual('abcdef', 'abcdeg')).toBe(false);
    expect(timingSafeEqual('abc', 'abcd')).toBe(false);
  });

  it('activates elemental sword array synergies and Tier 2 awakenings based on logical blade stacks', () => {
    const blades = [
      { element: 'thunder' as const, stack: 3 },
      { element: 'thunder' as const, stack: 2 },
      { element: 'vampire' as const, stack: 7 },
      { element: 'fire' as const, stack: 4 },
    ];
    const active = computeActiveSynergies(blades);
    expect(active.map((s) => s.id)).toEqual(['thunder_array', 'vampire_array']);
    expect(active[0].tier).toBe(1);
    expect(active[0].awakened).toBe(false);
    expect(active[1].tier).toBe(2);
    expect(active[1].awakened).toBe(true);
    const agg = sumSynergyEffects(active);
    expect(agg.orbitSpeedBonus).toBeCloseTo(0.14);
    expect(agg.killHealPct).toBeCloseTo(0.21);
    expect(agg.overhealShield).toBe(true);
    expect(agg.heavyAegis).toBe(false);
  });

  it('defines progressive difficulty scaling and distinct character signatures', () => {
    expect(DIFFICULTIES.casual.stoneMult).toBeLessThan(DIFFICULTIES.normal.stoneMult);
    expect(DIFFICULTIES.normal.stoneMult).toBeLessThan(DIFFICULTIES.master.stoneMult);
    expect(DIFFICULTIES.casual.aiHpMult).toBeLessThan(DIFFICULTIES.master.aiHpMult);

    const sigs = new Set(CHARACTERS.map((c) => c.signatureId));
    expect(sigs.size).toBe(CHARACTERS.length);
  });

  it('reduces incoming damage when compact stance mode is active', () => {
    const attackerA = makeCombatant('a1', 0, 0);
    const normalDef = makeCombatant('d1', 100, 0, { compactMode: false });
    attackerA.formation.addSword(2, 'standard', defaultMods);
    normalDef.formation.addSword(2, 'standard', defaultMods);
    attackerA.formation.swords[0].angle = 0;
    attackerA.formation.swords[0].radius = 50;
    normalDef.formation.swords[0].angle = Math.PI;
    normalDef.formation.swords[0].radius = 50;
    const durBeforeNormal = normalDef.formation.swords[0].durability;
    resolvePairCombat(attackerA, normalDef, { fx: [], kills: [] });
    const normalLoss = durBeforeNormal - normalDef.formation.swords[0].durability;

    const attackerB = makeCombatant('a2', 0, 0);
    const compactDef = makeCombatant('d2', 100, 0, { compactMode: true });
    attackerB.formation.addSword(2, 'standard', defaultMods);
    compactDef.formation.addSword(2, 'standard', defaultMods);
    attackerB.formation.swords[0].angle = 0;
    attackerB.formation.swords[0].radius = 50;
    compactDef.formation.swords[0].angle = Math.PI;
    compactDef.formation.swords[0].radius = 50;
    const durBeforeCompact = compactDef.formation.swords[0].durability;
    resolvePairCombat(attackerB, compactDef, { fx: [], kills: [] });
    const compactLoss = durBeforeCompact - compactDef.formation.swords[0].durability;

    expect(compactLoss).toBeLessThan(normalLoss);
  });

  it('absorbs direct body damage with Energy Shield pool before reducing HP', () => {
    const attacker = makeCombatant('atk_shield', 0, 0);
    const defender = makeCombatant('def_shield', 48, 0, {
      hp: 100,
      maxHp: 100,
      shieldHp: 60,
      shieldActive: true,
    });
    attacker.formation.addSword(3, 'standard', defaultMods);
    attacker.formation.swords[0].angle = 0;
    attacker.formation.swords[0].radius = 48;

    const res = { fx: [] as any[], kills: [] as any[] };
    resolvePairCombat(attacker, defender, res);
    expect(defender.shieldHp).toBeLessThan(60);
    expect(defender.hp).toBe(100);
    expect(res.fx.some((ev) => ev.type === 'bodyHit' && (ev.shieldBlocked ?? 0) > 0)).toBe(true);
  });

  it('prevents ice chill and heavy knockback when immuneControl is active', () => {
    const attacker = makeCombatant('atk_cc', 0, 0);
    let chilled = false;
    let knocked = false;
    const defender = makeCombatant('def_cc', 100, 0, {
      immuneControl: true,
      applyChill: () => {
        chilled = true;
      },
      applyKnockback: () => {
        knocked = true;
      },
    });
    attacker.formation.addSword(2, 'ice', defaultMods);
    attacker.formation.addSword(2, 'heavy', defaultMods);
    defender.formation.addSword(2, 'standard', defaultMods);
    defender.formation.addSword(2, 'standard', defaultMods);
    attacker.formation.swords[0].angle = 0;
    attacker.formation.swords[0].radius = 50;
    attacker.formation.swords[1].angle = 0;
    attacker.formation.swords[1].radius = 50;
    defender.formation.swords[0].angle = Math.PI;
    defender.formation.swords[0].radius = 50;
    defender.formation.swords[1].angle = Math.PI;
    defender.formation.swords[1].radius = 50;

    resolvePairCombat(attacker, defender, { fx: [], kills: [] });
    expect(chilled).toBe(false);
    expect(knocked).toBe(false);
  });

  it('scales hero ultimate kits and starting blade tiers cleanly across unlock cost', () => {
    const sorted = [...CHARACTERS].sort((a, b) => a.cost - b.cost);
    const ultNames = new Set(sorted.map((c) => c.ultimateName));
    expect(ultNames.size).toBe(CHARACTERS.length);
    const maxTier = (c: (typeof CHARACTERS)[number]) => Math.max(...c.startingSwords.map((s) => s.quality));
    expect(maxTier(sorted[sorted.length - 1])).toBeGreaterThan(maxTier(sorted[0]));
    expect(sorted[sorted.length - 1].burstAtkBonus).toBeGreaterThan(sorted[0].burstAtkBonus);
  });

  it('activates Heavy Aegis Tier 2 awakening and amplifies vulnerable Boss damage via burstDefFactor', () => {
    const heavyBlades = [{ element: 'heavy' as const, stack: 7 }];
    const active = computeActiveSynergies(heavyBlades);
    expect(active.length).toBe(1);
    expect(active[0].awakenedName).toBe('不动明王阵');
    expect(sumSynergyEffects(active).heavyAegis).toBe(true);

    const attacker = makeCombatant('atk_vuln', 0, 0);
    const normalBoss = makeCombatant('boss_norm', 48, 0, { hp: 300, maxHp: 300, burstDefFactor: 1.0 });
    const vulnBoss = makeCombatant('boss_vuln', 48, 0, { hp: 300, maxHp: 300, burstDefFactor: 1.35 });
    attacker.formation.addSword(3, 'standard', defaultMods);
    attacker.formation.swords[0].angle = 0;
    attacker.formation.swords[0].radius = 48;
    resolvePairCombat(attacker, normalBoss, { fx: [], kills: [] });
    attacker.formation.swords[0].clashCooldown = 0;
    resolvePairCombat(attacker, vulnBoss, { fx: [], kills: [] });
    expect(300 - vulnBoss.hp).toBeGreaterThan(300 - normalBoss.hp);
  });

  it('computes Cave Abode Spirit Beast workforce idle yield and battle bonuses accurately', () => {
    const beasts = {
      jade_turtle: { id: 'jade_turtle' as const, count: 4, stars: 3, shiny: true },
      flame_qilin: { id: 'flame_qilin' as const, count: 1, stars: 1, shiny: false },
    };
    const stations = {
      mine: 'jade_turtle' as const,
      furnace: 'flame_qilin' as const,
      forge: null,
    };
    const perHr = computeWorkforceYieldPerHour(beasts, stations);
    // jade_turtle: 48 * 1.25 (mine) * 1.5 (3-star) * 1.35 (shiny) = 121.5; flame_qilin: 28 -> ~150/hr
    expect(perHr).toBeGreaterThan(140);
    const now = 1_700_000_000_000;
    expect(computePendingWorkforceStones(beasts, stations, now - 2 * 3_600_000, now)).toBe(perHr * 2);
    // Caps offline accumulation cleanly at 12 hours
    expect(computePendingWorkforceStones(beasts, stations, now - 48 * 3_600_000, now)).toBe(perHr * 12);

    const bonuses = computeWorkforceBattleBonuses(beasts, stations);
    expect(bonuses.maxHpFlat).toBeGreaterThan(18);
    expect(bonuses.atkPct).toBeCloseTo(0.08);
  });

  it('rolls 3 merchant offers excluding owned relics and includes a blood pact slot', () => {
    const offers = rollMerchantOffers(['phoenix_doll', 'copy_gourd']);
    expect(offers.length).toBe(3);
    expect(offers.some((o) => o.costType === 'hp_pct')).toBe(true);
    expect(offers.every((o) => o.relicId !== 'phoenix_doll' && o.relicId !== 'copy_gourd')).toBe(true);

    const allOwned = RELIC_LIST.map((r) => r.id);
    const fallback = rollMerchantOffers(allOwned, 0.75);
    expect(fallback.length).toBe(3);
    expect(fallback.some((o) => o.kind === 'divine_sword')).toBe(true);
    expect(fallback.some((o) => o.kind === 'temper_atk')).toBe(true);
  });

  it('scales economy sinks deeply across 6 heroes, 8 meta upgrades, 6 artifacts, and 4 difficulties', () => {
    expect(CHARACTERS.length).toBe(6);
    expect(META_UPGRADES.length).toBe(8);
    expect(ARTIFACT_LIST.length).toBe(6);
    expect(BEAST_LIST.length).toBe(8);
    expect(ACHIEVEMENTS.length).toBe(20);
    expect(DIFFICULTIES.immortal.stoneMult).toBeGreaterThan(DIFFICULTIES.master.stoneMult);

    let totalSink = 0;
    for (const ch of CHARACTERS) {
      totalSink += ch.cost;
      for (let lv = 0; lv < HERO_MAX_ASCENSION; lv++) totalSink += getHeroAscensionCost(lv);
    }
    for (const u of META_UPGRADES) {
      let prev = 0;
      for (let lv = 0; lv < u.maxLevel; lv++) {
        const c = getMetaUpgradeCost(u, lv);
        expect(c).toBeGreaterThan(prev);
        prev = c;
        totalSink += c;
      }
    }
    for (const a of ARTIFACT_LIST) {
      for (let lv = 0; lv < a.maxLevel; lv++) totalSink += getArtifactUpgradeCost(a, lv);
    }
    expect(totalSink).toBeGreaterThan(80_000);
  });

  it('guarantees epic or mythic Spirit Beast on every 5th egg hatch and applies crit damage in combat', () => {
    for (let k = 0; k < 20; k++) {
      const pity = rollBeastEgg(4 + k * 5);
      expect(['epic', 'mythic']).toContain(BEASTS[pity.id].rarity);
    }

    const normalAtk = makeCombatant('n_atk', 0, 0, { critRate: 0 });
    const critAtk = makeCombatant('c_atk', 0, 0, { critRate: 1, critDamageMult: 1.8 });
    const t1 = makeCombatant('t1', 48, 0, { hp: 300, maxHp: 300 });
    const t2 = makeCombatant('t2', 48, 0, { hp: 300, maxHp: 300 });
    normalAtk.formation.addSword(3, 'standard', defaultMods);
    critAtk.formation.addSword(3, 'standard', defaultMods);
    normalAtk.formation.swords[0].angle = 0;
    normalAtk.formation.swords[0].radius = 48;
    critAtk.formation.swords[0].angle = 0;
    critAtk.formation.swords[0].radius = 48;

    resolvePairCombat(normalAtk, t1, { fx: [], kills: [] });
    resolvePairCombat(critAtk, t2, { fx: [], kills: [] });
    expect(300 - t2.hp).toBeGreaterThan(300 - t1.hp);
  });

  it('rotates 3 distinct daily bounties deterministically and counts claimable rewards + bonus', () => {
    const dayA = getDailyBountiesForDate('2026-12-08');
    const dayARepeat = getDailyBountiesForDate('2026-12-08');
    const dayB = getDailyBountiesForDate('2026-12-09');
    expect(dayA.length).toBe(3);
    expect(new Set(dayA.map((b) => b.id)).size).toBe(3);
    expect(dayA.map((b) => b.id)).toEqual(dayARepeat.map((b) => b.id));
    expect(dayA.map((b) => b.id)).not.toEqual(dayB.map((b) => b.id));

    const st = createDailyBountyState('2026-12-08');
    expect(countClaimableDailyRewards(st)).toBe(0);
    for (const b of dayA) st.progress[b.id] = b.target;
    // 3 individual bounties + 1 all-clear bonus = 4 claimable!
    expect(countClaimableDailyRewards(st)).toBe(4);
    st.claimedIds.push(dayA[0].id);
    expect(countClaimableDailyRewards(st)).toBe(3);
  });

  it('computes codex collection milestones, permanent attack bonus, and claimable counts accurately', () => {
    const partial = computeCodexSummary({
      discoveredQualities: [0, 1, 2, 3],
      discoveredElements: ['standard', 'saber', 'thunder'],
      beasts: { frost_fox: { id: 'frost_fox', count: 1, stars: 1, shiny: false } },
      claimedCodexMilestones: [],
    });
    expect(partial.collected).toBe(8);
    expect(partial.total).toBe(CODEX_TOTAL_ENTRIES);
    expect(partial.atkBonusPct).toBeCloseTo(0.03);
    expect(partial.claimableCount).toBe(1);

    const claimed = computeCodexSummary({
      discoveredQualities: [0, 1, 2, 3, 4, 5, 6],
      discoveredElements: ['standard', 'saber', 'thunder', 'ice', 'fire', 'vampire', 'heavy'],
      beasts: Object.fromEntries(
        BEAST_LIST.map((b) => [b.id, { id: b.id, count: 1, stars: 1, shiny: false }])
      ),
      claimedCodexMilestones: ['codex_7'],
    });
    expect(claimed.collected).toBe(CODEX_TOTAL_ENTRIES);
    expect(claimed.pct).toBe(100);
    expect(claimed.atkBonusPct).toBeCloseTo(0.15);
    expect(claimed.claimableCount).toBe(3);
  });

  it('recommends breakthrough talents that immediately trigger Tier 1 synergy or Tier 2 awakening', () => {
    const awakenHint = evaluateTalentSynergyHint({ applyKey: 'thunderChain' }, { thunder: 6 });
    expect(awakenHint?.tier).toBe('awaken');
    expect(awakenHint?.label).toContain('九天引雷阵');

    const synHint = evaluateTalentSynergyHint({ applyKey: 'iceChill' }, { ice: 3 });
    expect(synHint?.tier).toBe('synergy');
    expect(synHint?.label).toContain('玄冰阵');

    const heroFit = evaluateTalentSynergyHint({ applyKey: 'fireBurn' }, { fire: 0 }, 'fire');
    expect(heroFit?.tier).toBe('fit');

    const neutral = evaluateTalentSynergyHint({ applyKey: 'swordAtk' }, { thunder: 6 });
    expect(neutral).toBeNull();
  });

  it('evaluates Swordsmanship Ladder rank tiers and promotion progress smoothly', () => {
    const rookie = evaluateRank({ bestPower: 0, totalWins: 0, totalKills: 0 });
    expect(rookie.tier.id).toBe('mortal');
    expect(rookie.nextTier?.id).toBe('wanderer');
    expect(rookie.progressPct).toBe(0);

    const mid = evaluateRank({ bestPower: 4800, totalWins: 3, totalKills: 25 });
    expect(computeRankScore({ bestPower: 4800, totalWins: 3, totalKills: 25 })).toBe(800 + 780 + 450);
    expect(mid.tier.id).toBe('elder');
    expect(mid.progressPct).toBeGreaterThan(0);
    expect(mid.progressPct).toBeLessThan(100);

    const supreme = evaluateRank({ bestPower: 30000, totalWins: 18, totalKills: 180 });
    expect(supreme.tier.id).toBe(RANK_TIERS[RANK_TIERS.length - 1].id);
    expect(supreme.nextTier).toBeNull();
    expect(supreme.progressPct).toBe(100);
  });
});
