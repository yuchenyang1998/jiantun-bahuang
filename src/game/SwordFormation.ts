import { getQuality, SYNTHESIS_RATIO } from '../config/qualities';
import { SWORD_TYPES } from '../config/swordTypes';
import type { QualityTier, SwordData, SwordElement } from '../types';

export interface RingSpec {
  baseRadius: number;
  capacity: number;
  dir: 1 | -1;
  speedMult: number;
}

export const FORMATION_RINGS: readonly RingSpec[] = [
  { baseRadius: 56, capacity: 16, dir: 1, speedMult: 1.15 },
  { baseRadius: 90, capacity: 28, dir: 1, speedMult: 0.98 },
  { baseRadius: 126, capacity: 42, dir: 1, speedMult: 0.86 },
  { baseRadius: 164, capacity: 58, dir: 1, speedMult: 0.78 },
  { baseRadius: 204, capacity: 76, dir: 1, speedMult: 0.72 },
  { baseRadius: 246, capacity: 96, dir: 1, speedMult: 0.66 },
];

export interface SwordStatModifiers {
  atkMult: number;
  durabilityMult: number;
  radiusMult: number;
  elementBonus?: { element: SwordElement; bonusAtkPct: number };
  synthesisThresholdReduction: number;
  maxVisualSwords: number;
}

export interface SynthesisEvent {
  fromTier: QualityTier;
  toTier: QualityTier;
  element: SwordElement;
}

let nextSwordUid = 1;

export class SwordFormation {
  public swords: SwordData[] = [];
  public orbitPhase = 0;
  public outerRadius = 56;
  public totalLogicalSwords = 0;
  public totalPower = 0;
  public highestTier: QualityTier = 0;
  private layoutDirty = true;

  public addSword(
    quality: QualityTier,
    element: SwordElement,
    mods: SwordStatModifiers,
    stack = 1
  ): { sword: SwordData; synthesized: SynthesisEvent[] } {
    const qCfg = getQuality(quality);
    const eCfg = SWORD_TYPES[element];
    const elBonus = mods.elementBonus && mods.elementBonus.element === element ? 1 + mods.elementBonus.bonusAtkPct : 1;

    const baseAtk = 14 * qCfg.atkMult * eCfg.atkFactor * mods.atkMult * elBonus;
    const baseDur = 30 * qCfg.durabilityMult * eCfg.durabilityFactor * mods.durabilityMult;

    // If visual cap reached, condense into an existing sword of same quality/element or matching quality
    if (this.swords.length >= mods.maxVisualSwords) {
      let host =
        this.swords.find((s) => s.quality === quality && s.element === element) ??
        this.swords.find((s) => s.quality === quality);
      if (host) {
        host.stack += stack;
        host.atk = baseAtk * Math.pow(host.stack, 0.78);
        host.maxDurability = baseDur * Math.pow(host.stack, 0.75);
        host.durability = Math.min(host.maxDurability, host.durability + baseDur * 0.8);
        this.recomputeMetrics(mods.radiusMult);
        return { sword: host, synthesized: [] };
      }
    }

    const sword: SwordData = {
      uid: nextSwordUid++,
      quality,
      element,
      atk: baseAtk * Math.pow(stack, 0.78),
      durability: baseDur * Math.pow(stack, 0.75),
      maxDurability: baseDur * Math.pow(stack, 0.75),
      stack,
      ringIndex: 0,
      angle: Math.random() * Math.PI * 2,
      targetAngle: 0,
      radius: 56,
      hitFlash: 0,
      clashCooldown: 0,
      burnTimer: 0,
    };

    this.swords.push(sword);
    this.layoutDirty = true;

    const synthesized = this.tryAutoSynthesize(mods);
    this.recomputeLayout(mods.radiusMult);
    this.recomputeMetrics(mods.radiusMult);

    return { sword, synthesized };
  }

  public removeSwordAt(index: number, radiusMult: number): SwordData | null {
    if (index < 0 || index >= this.swords.length) return null;
    const [removed] = this.swords.splice(index, 1);
    this.layoutDirty = true;
    this.recomputeLayout(radiusMult);
    this.recomputeMetrics(radiusMult);
    return removed;
  }

  public removeSwordByUid(uid: number, radiusMult: number): SwordData | null {
    const idx = this.swords.findIndex((s) => s.uid === uid);
    return idx >= 0 ? this.removeSwordAt(idx, radiusMult) : null;
  }

  public refreshStats(mods: SwordStatModifiers, healRatio = 0): void {
    for (const s of this.swords) {
      const qCfg = getQuality(s.quality);
      const eCfg = SWORD_TYPES[s.element];
      const elBonus = mods.elementBonus && mods.elementBonus.element === s.element ? 1 + mods.elementBonus.bonusAtkPct : 1;
      const oldMax = Math.max(1, s.maxDurability);
      const ratio = s.durability / oldMax;

      s.atk = 14 * qCfg.atkMult * eCfg.atkFactor * mods.atkMult * elBonus * Math.pow(s.stack, 0.78);
      s.maxDurability = 30 * qCfg.durabilityMult * eCfg.durabilityFactor * mods.durabilityMult * Math.pow(s.stack, 0.75);
      s.durability = Math.min(s.maxDurability, s.maxDurability * Math.min(1, ratio + healRatio));
    }
    this.recomputeLayout(mods.radiusMult);
    this.recomputeMetrics(mods.radiusMult);
  }

  public repairRandom(amount: number): void {
    if (this.swords.length === 0) return;
    let lowest = this.swords[0];
    for (let i = 1; i < this.swords.length; i++) {
      if (this.swords[i].durability / this.swords[i].maxDurability < lowest.durability / lowest.maxDurability) {
        lowest = this.swords[i];
      }
    }
    lowest.durability = Math.min(lowest.maxDurability, lowest.durability + amount);
  }

  public upgradeLowestSwords(count: number, targetTier: QualityTier, mods: SwordStatModifiers): number {
    let upgraded = 0;
    const candidates = this.swords
      .filter((s) => s.quality < targetTier)
      .sort((a, b) => a.quality - b.quality);
    for (let i = 0; i < Math.min(count, candidates.length); i++) {
      candidates[i].quality = targetTier;
      upgraded++;
    }
    if (upgraded > 0) {
      this.refreshStats(mods, 1);
    }
    return upgraded;
  }

  /**
   * Auto-condenses 4 lower-tier swords into 1 higher-tier sword once density crosses threshold,
   * creating steady visual/power progression while preventing unbounded low-tier clutter.
   */
  public tryAutoSynthesize(mods: SwordStatModifiers): SynthesisEvent[] {
    const events: SynthesisEvent[] = [];
    // Allow lush blooming radial sword count before lower tiers auto-condense up
    const baseThresholds = [32, 52, 76, 104, 134, 166];
    const reduction = mods.synthesisThresholdReduction * 8;

    let didSynthesize = true;
    let safety = 0;
    while (didSynthesize && safety < 16) {
      didSynthesize = false;
      safety++;

      for (let tier = 0; tier <= 5; tier++) {
        const threshold = Math.max(8, baseThresholds[tier] - reduction);
        if (this.swords.length < threshold) continue;

        const matchingIdx: number[] = [];
        for (let i = 0; i < this.swords.length; i++) {
          if (this.swords[i].quality === tier && this.swords[i].stack === 1) {
            matchingIdx.push(i);
            if (matchingIdx.length >= SYNTHESIS_RATIO) break;
          }
        }

        if (matchingIdx.length >= SYNTHESIS_RATIO) {
          // Prefer keeping any non-standard element among the fused swords
          let chosenElement: SwordElement = 'standard';
          for (const idx of matchingIdx) {
            if (this.swords[idx].element !== 'standard') {
              chosenElement = this.swords[idx].element;
              break;
            }
          }
          // Remove from highest index downward
          for (let k = matchingIdx.length - 1; k >= 0; k--) {
            this.swords.splice(matchingIdx[k], 1);
          }

          const nextTier = (tier + 1) as QualityTier;
          const qCfg = getQuality(nextTier);
          const eCfg = SWORD_TYPES[chosenElement];
          const elBonus =
            mods.elementBonus && mods.elementBonus.element === chosenElement ? 1 + mods.elementBonus.bonusAtkPct : 1;

          const fused: SwordData = {
            uid: nextSwordUid++,
            quality: nextTier,
            element: chosenElement,
            atk: 14 * qCfg.atkMult * eCfg.atkFactor * mods.atkMult * elBonus,
            durability: 30 * qCfg.durabilityMult * eCfg.durabilityFactor * mods.durabilityMult,
            maxDurability: 30 * qCfg.durabilityMult * eCfg.durabilityFactor * mods.durabilityMult,
            stack: 1,
            ringIndex: 0,
            angle: Math.random() * Math.PI * 2,
            targetAngle: 0,
            radius: 56,
            hitFlash: 0.45,
            clashCooldown: 0,
            burnTimer: 0,
          };
          this.swords.push(fused);
          this.layoutDirty = true;
          events.push({ fromTier: tier as QualityTier, toTier: nextTier, element: chosenElement });
          didSynthesize = true;
          break;
        }
      }
    }
    return events;
  }

  public recomputeLayout(radiusMult: number): void {
    if (!this.layoutDirty && this.swords.length === 0) return;
    // Sort higher quality slightly toward outer active rings so elite blades strike first and look majestic
    this.swords.sort((a, b) => a.quality - b.quality || a.uid - b.uid);

    let cursor = 0;
    let ringIdx = 0;
    const total = this.swords.length;

    while (cursor < total) {
      const spec = FORMATION_RINGS[Math.min(ringIdx, FORMATION_RINGS.length - 1)];
      const extraRings = Math.max(0, ringIdx - (FORMATION_RINGS.length - 1));
      const ringCap = spec.capacity + extraRings * 10;
      const countInRing = Math.min(ringCap, total - cursor);
      const radius = (spec.baseRadius + extraRings * 34) * radiusMult;

      for (let i = 0; i < countInRing; i++) {
        const s = this.swords[cursor + i];
        s.ringIndex = ringIdx;
        s.radius = radius;
        // Stagger odd rings by half a petal for lush chrysanthemum layering
        const stagger = ringIdx % 2 === 1 ? Math.PI / Math.max(1, countInRing) : 0;
        s.targetAngle = (i / countInRing) * Math.PI * 2 + stagger;
      }
      cursor += countInRing;
      ringIdx++;
    }
    this.layoutDirty = false;
  }

  public recomputeMetrics(radiusMult: number): void {
    let logical = 0;
    let power = 0;
    let maxR = 46 * radiusMult;
    let topTier: QualityTier = 0;

    for (let i = 0; i < this.swords.length; i++) {
      const s = this.swords[i];
      logical += s.stack;
      const q = getQuality(s.quality);
      power += q.powerValue * s.stack * (s.element === 'standard' ? 1 : 1.12);
      if (s.radius > maxR) maxR = s.radius;
      if (s.quality > topTier) topTier = s.quality;
    }

    this.totalLogicalSwords = logical;
    this.totalPower = Math.round(power);
    this.outerRadius = this.swords.length > 0 ? maxR + 22 : 34;
    this.highestTier = topTier;
  }

  public step(dt: number, baseOrbitSpeed: number, radiusMult: number): void {
    this.orbitPhase += dt * baseOrbitSpeed;
    const lerpRate = Math.min(1, dt * 8.5);

    for (let i = 0; i < this.swords.length; i++) {
      const s = this.swords[i];
      const spec = FORMATION_RINGS[Math.min(s.ringIndex, FORMATION_RINGS.length - 1)];
      const eCfg = SWORD_TYPES[s.element];
      const desired = s.targetAngle + this.orbitPhase * spec.dir * spec.speedMult * eCfg.speedFactor;

      // Shortest angular interpolation
      let diff = desired - s.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      s.angle += diff * lerpRate;

      if (s.clashCooldown > 0) s.clashCooldown = Math.max(0, s.clashCooldown - dt);
      if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt);
      if (s.burnTimer > 0) {
        s.burnTimer = Math.max(0, s.burnTimer - dt);
        s.durability -= dt * 11;
      }
    }

    // Remove swords burned to 0 durability
    let removedAny = false;
    for (let i = this.swords.length - 1; i >= 0; i--) {
      if (this.swords[i].durability <= 0) {
        this.swords.splice(i, 1);
        removedAny = true;
      }
    }
    if (removedAny) {
      this.layoutDirty = true;
      this.recomputeLayout(radiusMult);
      this.recomputeMetrics(radiusMult);
    }
  }
}
