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
  shieldHp?: number;
  alive: boolean;
  orbitSpeed: number;
  radiusMult: number;
  dashing: boolean;
  burstActive: boolean;
  shieldActive: boolean;
  compactMode?: boolean;
  burstAtkBonus?: number;
  burstDefFactor?: number;
  immuneControl?: boolean;
  critRate?: number;
  critDamageMult?: number;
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
  type: 'clash' | 'shatter' | 'thunder' | 'bodyHit' | 'iceHit' | 'fireHit' | 'vampireOrb' | 'heavyHit';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  color: number;
  damage?: number;
  shieldBlocked?: number;
  isCrit?: boolean;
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

function applyHpDamage(target: CombatantView, rawDmg: number): { hpLost: number; shieldBlocked: number } {
  let remaining = rawDmg;
  let shieldBlocked = 0;
  if (target.shieldHp && target.shieldHp > 0) {
    shieldBlocked = Math.min(target.shieldHp, remaining);
    target.shieldHp = Math.max(0, target.shieldHp - shieldBlocked);
    remaining -= shieldBlocked;
  }
  if (remaining > 0) {
    target.hp -= remaining;
  }
  return { hpLost: remaining, shieldBlocked };
}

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
  const aBurstBonus = a.burstActive ? (a.burstAtkBonus ?? 0.4) : 0;
  const bBurstBonus = b.burstActive ? (b.burstAtkBonus ?? 0.4) : 0;
  const aOffensive = (1 + Math.min(0.45, Math.hypot(a.vx, a.vy) / 520) + (a.dashing ? 0.35 : 0) + aBurstBonus) * aGiant;
  const bOffensive = (1 + Math.min(0.45, Math.hypot(b.vx, b.vy) / 520) + (b.dashing ? 0.35 : 0) + bBurstBonus) * bGiant;
  const aDefFactor = (a.shieldActive ? 0.52 : 1.0) * (a.compactMode ? 0.76 : 1.0) * (a.burstDefFactor ?? 1.0);
  const bDefFactor = (b.shieldActive ? 0.52 : 1.0) * (b.compactMode ? 0.76 : 1.0) * (b.burstDefFactor ?? 1.0);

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
      const isCrit = (a.critRate ?? 0) > 0 && Math.random() < (a.critRate ?? 0);
      const critMult = isCrit ? (a.critDamageMult ?? 1.65) : 1;
      const hpDmg = Math.max(5, Math.min(82, sa.sword.atk * 0.58 * aOffensive * bDefFactor * exposedMult * critMult));
      const { shieldBlocked } = applyHpDamage(b, hpDmg);
      b.triggerHitFlash?.();
      sa.sword.clashCooldown = 0.26;
      sa.sword.durability -= 6 * bDefFactor;
      if (sa.sword.element === 'vampire' || a.vampireBonus > 0) {
        const healAmt = hpDmg * (0.24 + a.vampireBonus * 0.22);
        a.healHp(healAmt);
        if (involvesPlayer && healAmt >= 3) {
          result.fx.push({
            type: 'vampireOrb',
            x: b.x,
            y: b.y,
            x2: a.x,
            y2: a.y,
            color: 0xff3b7f,
            damage: Math.round(healAmt),
            involvesPlayer,
          });
        }
      }
      if (sa.sword.element === 'ice' && !b.immuneControl) {
        b.applyChill(1.6 + a.iceBonus);
      }
      result.fx.push({
        type: 'bodyHit',
        x: b.x + (Math.random() - 0.5) * 18,
        y: b.y + (Math.random() - 0.5) * 18,
        color: shieldBlocked > 0 ? 0x70efff : b.isPlayer ? 0xff4d6d : isCrit ? 0xff9a36 : 0xffd859,
        damage: Math.round(hpDmg),
        shieldBlocked: Math.round(shieldBlocked),
        isCrit,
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
        const isCrit = (b.critRate ?? 0) > 0 && Math.random() < (b.critRate ?? 0);
        const critMult = isCrit ? (b.critDamageMult ?? 1.65) : 1;
        const hpDmg = Math.max(5, Math.min(82, sb.sword.atk * 0.58 * bOffensive * aDefFactor * exposedMult * critMult));
        const { shieldBlocked } = applyHpDamage(a, hpDmg);
        a.triggerHitFlash?.();
        sb.sword.clashCooldown = 0.26;
        sb.sword.durability -= 6 * aDefFactor;
        if (sb.sword.element === 'vampire' || b.vampireBonus > 0) {
          const healAmt = hpDmg * (0.24 + b.vampireBonus * 0.22);
          b.healHp(healAmt);
          if (involvesPlayer && healAmt >= 3) {
            result.fx.push({
              type: 'vampireOrb',
              x: a.x,
              y: a.y,
              x2: b.x,
              y2: b.y,
              color: 0xff3b7f,
              damage: Math.round(healAmt),
              involvesPlayer,
            });
          }
        }
        if (sb.sword.element === 'ice' && !a.immuneControl) {
          a.applyChill(1.6 + b.iceBonus);
        }
        result.fx.push({
          type: 'bodyHit',
          x: a.x + (Math.random() - 0.5) * 18,
          y: a.y + (Math.random() - 0.5) * 18,
          color: shieldBlocked > 0 ? 0x70efff : a.isPlayer ? 0xff4d6d : isCrit ? 0xff9a36 : 0xffd859,
          damage: Math.round(hpDmg),
          shieldBlocked: Math.round(shieldBlocked),
          isCrit,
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
    if (!defender.immuneControl) {
      defender.applyChill(1.6 + attacker.iceBonus * 0.9);
      if (involvesPlayer) {
        result.fx.push({
          type: 'iceHit',
          x: hitPos.x,
          y: hitPos.y,
          color: 0x52f2ff,
          involvesPlayer,
        });
      }
    }
  } else if (sword.element === 'fire') {
    hitPos.sword.burnTimer = Math.max(hitPos.sword.burnTimer, 2.4 + attacker.fireBonus * 1.1);
    if (involvesPlayer) {
      result.fx.push({
        type: 'fireHit',
        x: hitPos.x,
        y: hitPos.y,
        color: 0xff6229,
        involvesPlayer,
      });
    }
  } else if (sword.element === 'vampire') {
    const healAmt = Math.min(12, dmg * 0.16);
    attacker.healHp(healAmt);
    attacker.formation.repairRandom(dmg * 0.34);
    if (involvesPlayer && healAmt >= 2) {
      result.fx.push({
        type: 'vampireOrb',
        x: hitPos.x,
        y: hitPos.y,
        x2: attacker.x,
        y2: attacker.y,
        color: 0xff3b7f,
        damage: Math.round(healAmt),
        involvesPlayer,
      });
    }
  } else if (sword.element === 'heavy') {
    if (!defender.immuneControl) {
      const nx = defender.x - attacker.x;
      const ny = defender.y - attacker.y;
      const len = Math.max(1, Math.hypot(nx, ny));
      defender.applyKnockback((nx / len) * 105, (ny / len) * 105);
    }
    if (involvesPlayer) {
      result.fx.push({
        type: 'heavyHit',
        x: hitPos.x,
        y: hitPos.y,
        color: 0xffd04d,
        involvesPlayer,
      });
    }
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
