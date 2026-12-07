import type { QualityTier, SwordData, SwordElement } from '../types';
import type { SwordFormation } from './SwordFormation';

export interface CombatantView {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  orbitSpeed: number;
  radiusMult: number;
  dashing: boolean;
  burstActive: boolean;
  shieldActive: boolean;
  compactMode?: boolean;
  formation: SwordFormation;
  giantKillerBonus: number;
  thunderBonus: number;
  iceBonus: number;
  fireBonus: number;
  vampireBonus: number;
  isPlayer: boolean;
  applyChill(duration: number): void;
  healHp(amount: number): void;
  applyKnockback(kx: number, ky: number): void;
  triggerHitFlash?(): void;
}

export interface ClashFxEvent {
  type: 'clash' | 'shatter' | 'thunder' | 'bodyHit';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  color: number;
  damage?: number;
  quality?: QualityTier;
  element?: SwordElement;
  involvesPlayer: boolean;
}

export interface CombatStepResult {
  fx: ClashFxEvent[];
  kills: Array<{ killer: CombatantView; victim: CombatantView }>;
}

const SWORD_HIT_RADIUS = 24;
const BODY_RADIUS = 24;

export function resolvePairCombat(a: CombatantView, b: CombatantView, result: CombatStepResult): void {
  if (!a.alive || !b.alive) return;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const maxRange = a.formation.outerRadius + b.formation.outerRadius + 22;
  const distSq = dx * dx + dy * dy;
  if (distSq > maxRange * maxRange) return;

  const dist = Math.sqrt(Math.max(1, distSq));
  const involvesPlayer = a.isPlayer || b.isPlayer;

  const aSwords = a.formation.swords;
  const bSwords = b.formation.swords;

  const aPower = Math.max(1, a.formation.totalPower);
  const bPower = Math.max(1, b.formation.totalPower);

  // Tactical velocity/dash/burst multipliers
  const aGiant = bPower > aPower * 1.12 ? 1 + a.giantKillerBonus : 1;
  const bGiant = aPower > bPower * 1.12 ? 1 + b.giantKillerBonus : 1;
  const aOffensive =
    (1 + Math.min(0.45, Math.hypot(a.vx, a.vy) / 520) + (a.dashing ? 0.35 : 0) + (a.burstActive ? 0.4 : 0)) * aGiant;
  const bOffensive =
    (1 + Math.min(0.45, Math.hypot(b.vx, b.vy) / 520) + (b.dashing ? 0.35 : 0) + (b.burstActive ? 0.4 : 0)) * bGiant;
  const aDefFactor = (a.shieldActive ? 0.48 : 1.0) * (a.compactMode ? 0.78 : 1.0);
  const bDefFactor = (b.shieldActive ? 0.48 : 1.0) * (b.compactMode ? 0.78 : 1.0);

  // Precompute world positions only for swords on the facing half toward opponent (sector culling!)
  const aFacing: Array<{ sword: SwordData; x: number; y: number }> = [];
  const bFacing: Array<{ sword: SwordData; x: number; y: number }> = [];

  const aCheckDist = b.formation.outerRadius + SWORD_HIT_RADIUS + 20;
  const aCheckDistSq = aCheckDist * aCheckDist;
  for (let i = 0; i < aSwords.length; i++) {
    const s = aSwords[i];
    const sx = a.x + Math.cos(s.angle) * s.radius;
    const sy = a.y + Math.sin(s.angle) * s.radius;
    const ddx = sx - b.x;
    const ddy = sy - b.y;
    if (ddx * ddx + ddy * ddy <= aCheckDistSq) {
      aFacing.push({ sword: s, x: sx, y: sy });
    }
  }

  const bCheckDist = a.formation.outerRadius + SWORD_HIT_RADIUS + 20;
  const bCheckDistSq = bCheckDist * bCheckDist;
  for (let i = 0; i < bSwords.length; i++) {
    const s = bSwords[i];
    const sx = b.x + Math.cos(s.angle) * s.radius;
    const sy = b.y + Math.sin(s.angle) * s.radius;
    const ddx = sx - a.x;
    const ddy = sy - a.y;
    if (ddx * ddx + ddy * ddy <= bCheckDistSq) {
      bFacing.push({ sword: s, x: sx, y: sy });
    }
  }

  // 1) Sword-vs-Sword local clashes in overlapping sector
  const hitSq = SWORD_HIT_RADIUS * SWORD_HIT_RADIUS;
  let clashesThisPair = 0;
  const maxClashesPerFrame = 8;

  for (let i = 0; i < aFacing.length && clashesThisPair < maxClashesPerFrame; i++) {
    const sa = aFacing[i];
    if (sa.sword.clashCooldown > 0 || sa.sword.durability <= 0) continue;

    for (let j = 0; j < bFacing.length; j++) {
      const sb = bFacing[j];
      if (sb.sword.clashCooldown > 0 || sb.sword.durability <= 0) continue;

      const sdx = sa.x - sb.x;
      const sdy = sa.y - sb.y;
      if (sdx * sdx + sdy * sdy <= hitSq) {
        clashesThisPair++;

        const dmgToB = sa.sword.atk * aOffensive * bDefFactor * (sa.sword.element === 'heavy' ? 1.22 : 1);
        const dmgToA = sb.sword.atk * bOffensive * aDefFactor * (sb.sword.element === 'heavy' ? 1.22 : 1);

        sb.sword.durability -= dmgToB;
        sa.sword.durability -= dmgToA;
        sa.sword.clashCooldown = 0.22;
        sb.sword.clashCooldown = 0.22;
        sa.sword.hitFlash = 0.16;
        sb.sword.hitFlash = 0.16;

        const midX = (sa.x + sb.x) * 0.5;
        const midY = (sa.y + sb.y) * 0.5;
        result.fx.push({
          type: 'clash',
          x: midX,
          y: midY,
          color: 0xffe49e,
          element: a.isPlayer ? sa.sword.element : sb.sword.element,
          involvesPlayer,
        });

        applyElementalHit(sa.sword, a, b, bFacing, j, dmgToB, result, involvesPlayer);
        applyElementalHit(sb.sword, b, a, aFacing, i, dmgToA, result, involvesPlayer);
        break;
      }
    }
  }

  // 2) Sword-vs-Body direct strikes (exposed body or penetrated gap!)
  const bodyHitSq = (BODY_RADIUS + 16) * (BODY_RADIUS + 16);
  for (let i = 0; i < aFacing.length; i++) {
    const sa = aFacing[i];
    if (sa.sword.clashCooldown > 0 || sa.sword.durability <= 0) continue;
    const bdx = sa.x - b.x;
    const bdy = sa.y - b.y;
    if (bdx * bdx + bdy * bdy <= bodyHitSq) {
      // Exposed cultivator (0 swords) takes extra execution damage!
      const exposedMult = bSwords.length === 0 ? 1.85 : 1.0;
      const hpDmg = Math.max(5, Math.min(48, sa.sword.atk * 0.58 * aOffensive * bDefFactor * exposedMult));
      b.hp -= hpDmg;
      b.triggerHitFlash?.();
      sa.sword.clashCooldown = 0.26;
      sa.sword.durability -= 6 * bDefFactor;
      if (sa.sword.element === 'vampire' || a.vampireBonus > 0) {
        a.healHp(hpDmg * (0.24 + a.vampireBonus * 0.2));
      }
      if (sa.sword.element === 'ice') {
        b.applyChill(1.4 + a.iceBonus);
      }
      result.fx.push({
        type: 'bodyHit',
        x: b.x + (Math.random() - 0.5) * 18,
        y: b.y + (Math.random() - 0.5) * 18,
        color: b.isPlayer ? 0xff4d6d : 0xffd859,
        damage: Math.round(hpDmg),
        involvesPlayer,
      });
      if (b.hp <= 0 && b.alive) {
        b.alive = false;
        result.kills.push({ killer: a, victim: b });
        break;
      }
    }
  }

  if (b.alive) {
    for (let j = 0; j < bFacing.length; j++) {
      const sb = bFacing[j];
      if (sb.sword.clashCooldown > 0 || sb.sword.durability <= 0) continue;
      const adx = sb.x - a.x;
      const ady = sb.y - a.y;
      if (adx * adx + ady * ady <= bodyHitSq) {
        const exposedMult = aSwords.length === 0 ? 1.85 : 1.0;
        const hpDmg = Math.max(5, Math.min(48, sb.sword.atk * 0.58 * bOffensive * aDefFactor * exposedMult));
        a.hp -= hpDmg;
        a.triggerHitFlash?.();
        sb.sword.clashCooldown = 0.26;
        sb.sword.durability -= 6 * aDefFactor;
        if (sb.sword.element === 'vampire' || b.vampireBonus > 0) {
          b.healHp(hpDmg * (0.24 + b.vampireBonus * 0.2));
        }
        if (sb.sword.element === 'ice') {
          a.applyChill(1.4 + b.iceBonus);
        }
        result.fx.push({
          type: 'bodyHit',
          x: a.x + (Math.random() - 0.5) * 18,
          y: a.y + (Math.random() - 0.5) * 18,
          color: a.isPlayer ? 0xff4d6d : 0xffd859,
          damage: Math.round(hpDmg),
          involvesPlayer,
        });
        if (a.hp <= 0 && a.alive) {
          a.alive = false;
          result.kills.push({ killer: b, victim: a });
          break;
        }
      }
    }
  }

  // 3) Gentle body separation when two cultivators overlap
  if (dist < BODY_RADIUS * 2.1) {
    const nx = dx / dist;
    const ny = dy / dist;
    const push = (BODY_RADIUS * 2.1 - dist) * 0.42;
    a.applyKnockback(-nx * push * 4, -ny * push * 4);
    b.applyKnockback(nx * push * 4, ny * push * 4);
  }

  // 4) Cleanup shattered swords & record shatter FX
  cleanupShattered(a, b, result, involvesPlayer);
  cleanupShattered(b, a, result, involvesPlayer);
}

function applyElementalHit(
  sword: SwordData,
  attacker: CombatantView,
  defender: CombatantView,
  defenderFacing: Array<{ sword: SwordData; x: number; y: number }>,
  hitIndex: number,
  dmg: number,
  result: ClashFxEvent[] extends never ? never : CombatStepResult,
  involvesPlayer: boolean
): void {
  const hitPos = defenderFacing[hitIndex];
  if (sword.element === 'thunder') {
    const chainDmg = dmg * (0.42 + attacker.thunderBonus * 0.35);
    let chained = 0;
    for (let k = 0; k < defenderFacing.length && chained < 2; k++) {
      if (k === hitIndex) continue;
      const other = defenderFacing[k];
      if (other.sword.durability <= 0) continue;
      const d = Math.hypot(other.x - hitPos.x, other.y - hitPos.y);
      if (d < 85) {
        other.sword.durability -= chainDmg;
        other.sword.hitFlash = 0.2;
        chained++;
        result.fx.push({
          type: 'thunder',
          x: hitPos.x,
          y: hitPos.y,
          x2: other.x,
          y2: other.y,
          color: 0x7cc6ff,
          involvesPlayer,
        });
      }
    }
  } else if (sword.element === 'ice') {
    defender.applyChill(1.5 + attacker.iceBonus * 0.9);
  } else if (sword.element === 'fire') {
    hitPos.sword.burnTimer = Math.max(hitPos.sword.burnTimer, 2.2 + attacker.fireBonus * 1.1);
  } else if (sword.element === 'vampire') {
    attacker.healHp(Math.min(10, dmg * 0.14));
    attacker.formation.repairRandom(dmg * 0.3);
  } else if (sword.element === 'heavy') {
    const nx = defender.x - attacker.x;
    const ny = defender.y - attacker.y;
    const len = Math.max(1, Math.hypot(nx, ny));
    defender.applyKnockback((nx / len) * 95, (ny / len) * 95);
  }
}

function cleanupShattered(
  owner: CombatantView,
  opponent: CombatantView,
  result: CombatStepResult,
  involvesPlayer: boolean
): void {
  let removed = false;
  for (let i = owner.formation.swords.length - 1; i >= 0; i--) {
    const s = owner.formation.swords[i];
    if (s.durability <= 0) {
      const sx = owner.x + Math.cos(s.angle) * s.radius;
      const sy = owner.y + Math.sin(s.angle) * s.radius;
      owner.formation.swords.splice(i, 1);
      removed = true;
      result.fx.push({
        type: 'shatter',
        x: sx,
        y: sy,
        color: 0xffffff,
        quality: s.quality,
        element: s.element,
        involvesPlayer,
      });
      if (opponent.vampireBonus > 0 && opponent.alive) {
        opponent.healHp(4 + opponent.vampireBonus * 6);
        opponent.formation.repairRandom(12);
      }
    }
  }
  if (removed) {
    owner.formation.recomputeLayout(owner.radiusMult);
    owner.formation.recomputeMetrics(owner.radiusMult);
  }
}
