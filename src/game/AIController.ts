import type { CultivatorEntity } from './CultivatorEntity';
import type { SpatialGrid } from './SpatialGrid';

export interface GroundLootView {
  x: number;
  y: number;
  quality: number;
  fromKill: boolean;
  active: boolean;
}

export interface WorldLandmarkView {
  x: number;
  y: number;
  kind?: 'chest' | 'tomb' | 'relic' | 'merchant';
  active: boolean;
}

export interface AIWorldContext {
  cultivators: CultivatorEntity[];
  lootGrid: SpatialGrid<GroundLootView>;
  landmarks: WorldLandmarkView[];
  springs: Array<{ x: number; y: number }>;
  plazaActive: boolean;
  relicHolder?: CultivatorEntity | null;
  safeZoneX: number;
  safeZoneY: number;
  safeZoneRadius: number;
  hasShrinkZone: boolean;
}

interface AIMemory {
  decisionTimer: number;
  wanderAngle: number;
  desiredX: number;
  desiredY: number;
}

export class AIController {
  private readonly memories = new Map<string, AIMemory>();
  private readonly queryBuf: GroundLootView[] = [];

  public remove(id: string): void {
    this.memories.delete(id);
  }

  public clear(): void {
    this.memories.clear();
  }

  public update(ai: CultivatorEntity, dt: number, ctx: AIWorldContext): void {
    if (!ai.alive || ai.isPlayer) return;

    let mem = this.memories.get(ai.id);
    if (!mem) {
      mem = {
        decisionTimer: Math.random() * 0.25,
        wanderAngle: Math.random() * Math.PI * 2,
        desiredX: 0,
        desiredY: 0,
      };
      this.memories.set(ai.id, mem);
    }

    mem.decisionTimer -= dt;
    if (mem.decisionTimer > 0) {
      ai.setMoveInput(mem.desiredX, mem.desiredY);
      return;
    }
    mem.decisionTimer = 0.16 + Math.random() * 0.12;

    const myPower = Math.max(20, ai.formation.totalPower);
    const myHpRatio = ai.hp / Math.max(1, ai.maxHp);
    const mySwords = ai.formation.swords.length;

    let steerX = 0;
    let steerY = 0;

    // 1. Safe zone urgency (highest priority if near or outside boundary)
    if (ctx.hasShrinkZone) {
      const toCenterX = ctx.safeZoneX - ai.x;
      const toCenterY = ctx.safeZoneY - ai.y;
      const distCenter = Math.hypot(toCenterX, toCenterY);
      if (distCenter > ctx.safeZoneRadius - 120) {
        const urgency = distCenter > ctx.safeZoneRadius ? 4.2 : 2.1;
        steerX += (toCenterX / Math.max(1, distCenter)) * urgency;
        steerY += (toCenterY / Math.max(1, distCenter)) * urgency;
      }
    }

    // 2. Evaluate nearby cultivators (threats, prey, and ongoing fights for opportunists)
    let nearestThreat: CultivatorEntity | null = null;
    let nearestThreatDist = 520;
    let bestPrey: CultivatorEntity | null = null;
    let bestPreyScore = -Infinity;

    for (let i = 0; i < ctx.cultivators.length; i++) {
      const other = ctx.cultivators[i];
      if (!other.alive || other.id === ai.id) continue;
      const dx = other.x - ai.x;
      const dy = other.y - ai.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 680) continue;

      const otherPower = Math.max(10, other.formation.totalPower);
      const powerRatio = otherPower / myPower;

      // Threat check
      const threatThreshold =
        ai.personality === 'hunter' ? 1.38 : ai.personality === 'gatherer' ? 1.05 : 1.22;
      if ((powerRatio > threatThreshold || myHpRatio < 0.32 || mySwords <= 2) && dist < nearestThreatDist) {
        nearestThreat = other;
        nearestThreatDist = dist;
      }

      // Prey scoring
      const preyThreshold =
        ai.personality === 'hunter' ? 1.08 : ai.personality === 'opportunist' ? 0.96 : 0.82;
      const otherWeakened = other.hp / Math.max(1, other.maxHp) < 0.55 || other.formation.swords.length <= 3;
      if (powerRatio <= preyThreshold || (otherWeakened && powerRatio <= 1.25)) {
        const score = (1.6 - powerRatio) * 260 + (otherWeakened ? 160 : 0) - dist * 0.48;
        if (score > bestPreyScore) {
          bestPreyScore = score;
          bestPrey = other;
        }
      }
    }

    // 3. Flee from overwhelming threat or retreat when losing combat
    if (nearestThreat && (nearestThreatDist < 360 || myHpRatio < 0.36 || mySwords <= 2)) {
      const fx = ai.x - nearestThreat.x;
      const fy = ai.y - nearestThreat.y;
      const fd = Math.max(1, Math.hypot(fx, fy));
      steerX += (fx / fd) * 3.0;
      steerY += (fy / fd) * 3.0;

      if (nearestThreatDist < 230 && ai.dashCd <= 0) {
        ai.triggerDash(fx, fy);
      }
      if (nearestThreatDist < 190 && myHpRatio < 0.5 && ai.shieldCd <= 0) {
        ai.triggerShield();
      }
    } else {
      // 4. Scan nearby loose swords & high-value kill drops
      this.queryBuf.length = 0;
      ctx.lootGrid.queryRadius(ai.x, ai.y, 440, this.queryBuf);
      let bestLoot: GroundLootView | null = null;
      let bestLootScore = -Infinity;

      for (let i = 0; i < this.queryBuf.length; i++) {
        const loot = this.queryBuf[i];
        if (!loot.active) continue;
        const d = Math.hypot(loot.x - ai.x, loot.y - ai.y);
        const value = (1 + loot.quality * 1.4) * (loot.fromKill ? 1.85 : 1.0);
        const opportunistBoost = ai.personality === 'opportunist' && loot.fromKill ? 1.7 : 1.0;
        const score = value * opportunistBoost * 110 - d * 0.55;
        if (score > bestLootScore) {
          bestLootScore = score;
          bestLoot = loot;
        }
      }

      // 4.5 Injured AI seeks a nearby Healing Spring if safe
      let targetSpring: { x: number; y: number } | null = null;
      if (myHpRatio < 0.58) {
        let bestSpringDist = 620;
        for (const sp of ctx.springs) {
          const d = Math.hypot(sp.x - ai.x, sp.y - ai.y);
          if (d < bestSpringDist) {
            bestSpringDist = d;
            targetSpring = sp;
          }
        }
      }

      // 5. Landmark / Chest / Relic / Active Central Plaza contesting
      let targetLandmark: WorldLandmarkView | null = null;
      let landmarkDist = 780;
      for (const lm of ctx.landmarks) {
        if (!lm.active || lm.kind === 'merchant') continue;
        const d = Math.hypot(lm.x - ai.x, lm.y - ai.y);
        const maxRange = lm.kind === 'relic' ? 1350 : 780;
        const willing = lm.kind === 'relic' || ai.personality === 'treasure' || ai.personality === 'balanced' || mySwords >= 8;
        if (willing && d < maxRange && (lm.kind === 'relic' || d < landmarkDist)) {
          landmarkDist = d;
          targetLandmark = lm;
          if (lm.kind === 'relic') break;
        }
      }
      if (!targetLandmark && ctx.plazaActive && myHpRatio > 0.5 && mySwords >= 6) {
        const dPlaza = Math.hypot(ai.x, ai.y);
        if (dPlaza < 950 && dPlaza > 90) {
          targetLandmark = { x: 0, y: 0, active: true };
        }
      }

      // 5.5 Map-wide Relic Manhunt: healthy AI converges on whoever holds 八荒神剑!
      const relicTarget =
        ctx.relicHolder && ctx.relicHolder.alive && ctx.relicHolder.id !== ai.id && myHpRatio > 0.45 && mySwords >= 5
          ? ctx.relicHolder
          : null;
      const relicTargetDist = relicTarget ? Math.hypot(relicTarget.x - ai.x, relicTarget.y - ai.y) : Infinity;

      // Combine personality priorities
      const wantsHunt =
        bestPrey &&
        myHpRatio > 0.45 &&
        mySwords >= 5 &&
        (ai.personality === 'hunter' ||
          ai.isBoss ||
          bestPreyScore > 120 ||
          (ai.personality === 'opportunist' && bestPrey.hp < bestPrey.maxHp * 0.6));

      if (targetSpring && myHpRatio < 0.46) {
        const sx = targetSpring.x - ai.x;
        const sy = targetSpring.y - ai.y;
        const sd = Math.max(1, Math.hypot(sx, sy));
        steerX += (sx / sd) * 2.2;
        steerY += (sy / sd) * 2.2;
      } else if (targetLandmark && targetLandmark.kind === 'relic') {
        const rx = targetLandmark.x - ai.x;
        const ry = targetLandmark.y - ai.y;
        const rd = Math.max(1, Math.hypot(rx, ry));
        steerX += (rx / rd) * 2.4;
        steerY += (ry / rd) * 2.4;
      } else if (relicTarget && relicTargetDist < 1200) {
        const px = relicTarget.x - ai.x;
        const py = relicTarget.y - ai.y;
        const pd = Math.max(1, relicTargetDist);
        steerX += (px / pd) * 2.2 + (-py / pd) * 0.35;
        steerY += (py / pd) * 2.2 + (px / pd) * 0.35;
        if (pd < 250 && pd > 120 && ai.dashCd <= 0 && Math.random() < 0.3) {
          ai.triggerDash(px, py);
        }
      } else if (wantsHunt && bestPrey) {
        const px = bestPrey.x - ai.x;
        const py = bestPrey.y - ai.y;
        const pd = Math.max(1, Math.hypot(px, py));
        // Slight tangential offset so AI orbits/slices into flanks instead of only nose-bumping
        const tangentX = -py / pd;
        const tangentY = px / pd;
        steerX += (px / pd) * 2.0 + tangentX * 0.45;
        steerY += (py / pd) * 2.0 + tangentY * 0.45;

        if (pd < 240 && pd > 110 && ai.dashCd <= 0 && Math.random() < 0.35) {
          ai.triggerDash(px, py);
        }
        if (pd < ai.formation.outerRadius + bestPrey.formation.outerRadius + 45 && ai.burstCd <= 0) {
          ai.triggerBurst();
        }
      } else if (bestLoot && (bestLootScore > 45 || !targetLandmark)) {
        const lx = bestLoot.x - ai.x;
        const ly = bestLoot.y - ai.y;
        const ld = Math.max(1, Math.hypot(lx, ly));
        steerX += (lx / ld) * 2.0;
        steerY += (ly / ld) * 2.0;
      } else if (targetLandmark) {
        const tx = targetLandmark.x - ai.x;
        const ty = targetLandmark.y - ai.y;
        const td = Math.max(1, Math.hypot(tx, ty));
        steerX += (tx / td) * 1.8;
        steerY += (ty / td) * 1.8;
      } else {
        // Patrol toward arena interior with gentle wandering
        mem.wanderAngle += (Math.random() - 0.5) * 0.9;
        steerX += Math.cos(mem.wanderAngle);
        steerY += Math.sin(mem.wanderAngle);
        const toMid = Math.hypot(ctx.safeZoneX - ai.x, ctx.safeZoneY - ai.y);
        if (toMid > ctx.safeZoneRadius * 0.55) {
          steerX += ((ctx.safeZoneX - ai.x) / toMid) * 0.7;
          steerY += ((ctx.safeZoneY - ai.y) / toMid) * 0.7;
        }
      }
    }

    const mag = Math.hypot(steerX, steerY);
    if (mag > 0.01) {
      mem.desiredX = steerX / mag;
      mem.desiredY = steerY / mag;
    } else {
      mem.desiredX = 0;
      mem.desiredY = 0;
    }
    ai.setMoveInput(mem.desiredX, mem.desiredY);
  }
}
