import Phaser from 'phaser';
import { getQuality } from '../config/qualities';
import { getRealmByPower, REALMS } from '../config/realms';
import { computeActiveSynergies, sumSynergyEffects, type SynergyConfig } from '../config/synergies';
import { getCultivatorTextureKey, getSwordTextureKey } from '../graphics/TextureBakery';
import type {
  AIPersonality,
  CharacterConfig,
  QualityTier,
  SwordData,
  SwordElement,
  TalentConfig,
} from '../types';
import type { CombatantView } from './CombatResolver';
import { SwordFormation, type SwordStatModifiers, type SynthesisEvent } from './SwordFormation';

export interface CultivatorInit {
  id: string;
  name: string;
  x: number;
  y: number;
  isPlayer: boolean;
  isBoss?: boolean;
  character?: CharacterConfig;
  aiSkinId?: string;
  personality?: AIPersonality;
  aiHpMult?: number;
  aiSpeedMult?: number;
  metaBonuses?: {
    initSwordsLv: number;
    maxHpLv: number;
    orbitSpeedLv: number;
    magnetLv: number;
  };
  maxVisualSwords: number;
}

export class CultivatorEntity implements CombatantView {
  public readonly id: string;
  public readonly name: string;
  public readonly isPlayer: boolean;
  public readonly isBoss: boolean;
  public readonly personality: AIPersonality;
  public readonly character?: CharacterConfig;

  public x: number;
  public y: number;
  public vx = 0;
  public vy = 0;
  private knockVx = 0;
  private knockVy = 0;

  public hp: number;
  public maxHp: number;
  public baseMaxHp: number;
  public alive = true;
  public kills = 0;
  public swordsDevoured = 0;
  public peakPower = 0;
  public peakSwords = 0;
  public realmIndex = 0;

  public baseSpeed: number;
  public baseOrbitSpeed: number;
  public magnetRange: number;
  public devourBonusRate: number;

  // Talent-driven multipliers
  public talentStacks: Record<string, number> = {};
  public orbitSpeedMult = 1;
  public radiusMult = 1;
  public atkMult = 1;
  public durabilityMult = 1;
  public moveSpeedMult = 1;
  public magnetMult = 1;
  public dashCdMult = 1;
  public burstDurationMult = 1;
  public guardCdMult = 1;
  public giantKillerBonus = 0;
  private baseThunderBonus = 0;
  private baseIceBonus = 0;
  private baseFireBonus = 0;
  private baseVampireBonus = 0;
  public devourFrenzyBonus = 0;
  public synthesisThresholdReduction = 0;
  public maxVisualSwords: number;

  public activeSynergies: SynergyConfig[] = [];
  private synergyEffects = sumSynergyEffects([]);
  private lastSynergyCountCheck = -1;

  // Active skills & status timers
  public dashTimer = 0;
  public dashCd = 0;
  public readonly dashBaseCd = 4.2;
  private dashDirX = 1;
  private dashDirY = 0;

  public burstTimer = 0;
  public burstCd = 0;
  public readonly burstBaseCd = 11.0;

  public shieldTimer = 0;
  public shieldCd = 0;
  public readonly shieldBaseCd = 13.0;

  public chillTimer = 0;
  public frenzyTimer = 0;
  public windBoostTimer = 0;
  public plazaBuffActive = false;
  public inSpring = false;
  public compactMode = false;
  public springHealVfxCd = 0;
  public hitFlashTimer = 0;
  public isLeader = false;
  public lastDamagerId: string | null = null;
  public dangerDamageTick = 0;

  public readonly formation = new SwordFormation();

  // Phaser display objects
  private readonly scene: Phaser.Scene;
  private readonly bodySprite: Phaser.GameObjects.Image;
  private readonly auraSprite: Phaser.GameObjects.Image;
  private readonly vortexSprite: Phaser.GameObjects.Image;
  private readonly shieldGraphics: Phaser.GameObjects.Arc;
  private readonly labelText: Phaser.GameObjects.Text;
  private readonly hpBarGfx: Phaser.GameObjects.Graphics;
  private readonly crownSprite: Phaser.GameObjects.Image;
  private readonly swordSprites = new Map<number, Phaser.GameObjects.Image>();
  private readonly swordSpawnPop = new Map<number, number>();
  private walkPhase = Math.random() * Math.PI * 2;
  private dashGhostTimer = 0;
  private readonly baseBodyScale: number;

  constructor(scene: Phaser.Scene, init: CultivatorInit) {
    this.scene = scene;
    this.id = init.id;
    this.name = init.name;
    this.x = init.x;
    this.y = init.y;
    this.isPlayer = init.isPlayer;
    this.isBoss = Boolean(init.isBoss);
    this.personality = init.personality ?? 'balanced';
    this.character = init.character;
    this.maxVisualSwords = init.maxVisualSwords;

    const meta = init.metaBonuses ?? { initSwordsLv: 0, maxHpLv: 0, orbitSpeedLv: 0, magnetLv: 0 };

    if (init.character) {
      this.baseMaxHp = init.character.baseHp + meta.maxHpLv * 18;
      this.baseSpeed = init.character.baseSpeed;
      this.baseOrbitSpeed = init.character.baseOrbitSpeed * (1 + meta.orbitSpeedLv * 0.05);
      this.magnetRange = 98 * init.character.magnetMult * (1 + meta.magnetLv * 0.1);
      this.dashCdMult = init.character.dashCooldownMult;
      this.devourBonusRate = init.character.devourBonusRate;
    } else {
      const hpMult = init.aiHpMult ?? 1;
      const spdMult = init.aiSpeedMult ?? 1;
      this.baseMaxHp = Math.round((this.isBoss ? 520 : 120) * hpMult);
      this.baseSpeed = Math.round((this.isBoss ? 196 : 206) * spdMult);
      this.baseOrbitSpeed = this.isBoss ? 2.6 : 2.22;
      this.magnetRange = 92;
      this.devourBonusRate = 1.0;
    }

    this.maxHp = this.baseMaxHp;
    this.hp = this.maxHp;

    // Rotating Bagua formation ring + spinning blade-wind vortex under cultivator
    this.auraSprite = scene.add
      .image(this.x, this.y, 'formation_bagua')
      .setDepth(4)
      .setAlpha(this.isPlayer ? 0.42 : 0.24)
      .setScale(0.45)
      .setTint(this.isBoss ? 0xff4d6d : this.character?.primaryInt ?? 0xffe49e);

    this.vortexSprite = scene.add
      .image(this.x, this.y, 'vfx_vortex')
      .setDepth(8)
      .setAlpha(this.isPlayer ? 0.42 : 0.24)
      .setScale(0.5);

    // Shield dome graphic
    this.shieldGraphics = scene.add
      .arc(this.x, this.y, 64, 0, 360, false, 0x5ce6dc, 0.14)
      .setStrokeStyle(3, 0x9cfcf4, 0.85)
      .setDepth(16)
      .setVisible(false);

    // 2.5D upright Wulin hero avatar (high-res painted Guoman sprite)
    const texKey = init.character
      ? getCultivatorTextureKey(init.character.id)
      : getCultivatorTextureKey(this.isBoss ? 'boss' : init.aiSkinId ?? 'ai_0');
    this.baseBodyScale = this.isBoss ? 0.54 : 0.45;
    this.bodySprite = scene.add
      .image(this.x, this.y, texKey)
      .setDepth(14)
      .setScale(this.baseBodyScale);

    // Compact name & realm plate + crisp rounded capsule HP bar
    this.labelText = scene.add
      .text(this.x, this.y - 48, this.name, {
        fontFamily: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
        fontSize: this.isBoss ? '13px' : '11px',
        fontStyle: 'bold',
        color: this.isPlayer ? '#fff9dc' : this.isBoss ? '#ffe28c' : '#f0faf4',
        stroke: '#10261c',
        strokeThickness: 3.2,
      })
      .setOrigin(0.5, 1)
      .setDepth(22);

    this.hpBarGfx = scene.add.graphics().setDepth(21);

    this.crownSprite = scene.add
      .image(this.x, this.y - 72, 'vfx_crown')
      .setDepth(23)
      .setScale(0.76)
      .setVisible(false);

    // Spawn starting swords
    if (init.character) {
      for (const batch of init.character.startingSwords) {
        for (let i = 0; i < batch.count; i++) {
          this.addSword(batch.quality, batch.element);
        }
      }
      // Extra swords from meta upgrades
      const extraCount = meta.initSwordsLv * 2;
      for (let i = 0; i < extraCount; i++) {
        this.addSword(i % 3 === 2 ? 1 : 0, 'standard');
      }
    }
  }

  public get dashing(): boolean {
    return this.dashTimer > 0;
  }

  public get burstActive(): boolean {
    return this.burstTimer > 0;
  }

  public get shieldActive(): boolean {
    return this.shieldTimer > 0;
  }

  public get thunderBonus(): number {
    return this.baseThunderBonus + this.synergyEffects.thunderBonus;
  }

  public get iceBonus(): number {
    return this.baseIceBonus + this.synergyEffects.iceBonus;
  }

  public get fireBonus(): number {
    return this.baseFireBonus + this.synergyEffects.fireBonus;
  }

  public get vampireBonus(): number {
    const burstVamp =
      this.burstTimer > 0 && this.character?.signatureId === 'crimson_frenzy' ? 0.55 : 0;
    return this.baseVampireBonus + this.synergyEffects.vampireBonus + burstVamp;
  }

  public getBodyTextureKey(): string {
    return this.bodySprite.texture.key;
  }

  public getBodyScale(): number {
    return this.baseBodyScale;
  }

  public get orbitSpeed(): number {
    const realmBonus = REALMS[this.realmIndex]?.orbitSpeedBonus ?? 0;
    const chillFactor = this.chillTimer > 0 ? 0.62 : 1;
    const burstFactor = this.burstTimer > 0 ? 1.85 : 1;
    const frenzyFactor = this.frenzyTimer > 0 ? 1 + this.devourFrenzyBonus : 1;
    const windFactor = this.windBoostTimer > 0 ? 1.32 : 1;
    const plazaFactor = this.plazaBuffActive ? 1.12 : 1;
    const synergyFactor = 1 + this.synergyEffects.orbitSpeedBonus;
    const stanceFactor = this.compactMode ? 1.35 : 1;
    return (
      (this.baseOrbitSpeed + realmBonus) *
      this.orbitSpeedMult *
      chillFactor *
      burstFactor *
      frenzyFactor *
      windFactor *
      plazaFactor *
      synergyFactor *
      stanceFactor
    );
  }

  public get effectiveMoveSpeed(): number {
    const realmBonus = REALMS[this.realmIndex]?.speedBonus ?? 0;
    const chillFactor = this.chillTimer > 0 ? 0.66 : 1;
    const frenzyFactor = this.frenzyTimer > 0 ? 1.24 : 1;
    const windFactor = this.windBoostTimer > 0 ? 1.38 : 1;
    // Slight nimble bonus when low sword count (allows retreat/kiting)
    const nimbleBonus = this.formation.swords.length <= 5 ? 1.09 : 1;
    return (this.baseSpeed + realmBonus) * this.moveSpeedMult * chillFactor * frenzyFactor * windFactor * nimbleBonus;
  }

  public healInSpring(dt: number): number {
    if (!this.alive) return 0;
    const before = this.hp;
    const healRate = this.maxHp * 0.14;
    if (this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + healRate * dt);
    }
    // Also gently repair damaged orbiting blades while bathed in Spirit Spring
    const swords = this.formation.swords;
    for (let i = 0; i < swords.length; i++) {
      const s = swords[i];
      if (s.durability < s.maxDurability) {
        s.durability = Math.min(s.maxDurability, s.durability + s.maxDurability * 0.18 * dt);
      }
    }
    return this.hp - before;
  }

  public get effectiveMagnetRadius(): number {
    return (this.magnetRange + this.formation.outerRadius * 0.45) * this.magnetMult;
  }

  public getStatModifiers(): SwordStatModifiers {
    const stanceRadius = this.compactMode ? 0.68 : 1;
    return {
      atkMult: (this.atkMult + this.synergyEffects.atkMultBonus) * (this.burstTimer > 0 ? 1.28 : 1),
      durabilityMult: this.durabilityMult + this.synergyEffects.durabilityMultBonus,
      radiusMult: this.radiusMult * (this.burstTimer > 0 ? 1.26 : 1) * stanceRadius,
      elementBonus: this.character?.elementBonus,
      synthesisThresholdReduction: this.synthesisThresholdReduction,
      maxVisualSwords: this.maxVisualSwords,
    };
  }

  public toggleCompactMode(): boolean {
    this.compactMode = !this.compactMode;
    const rm = this.getStatModifiers().radiusMult;
    this.formation.recomputeLayout(rm);
    this.formation.recomputeMetrics(rm);
    return this.compactMode;
  }

  public recomputeSynergies(): SynergyConfig[] {
    const prevIds = new Set(this.activeSynergies.map((s) => s.id));
    const next = computeActiveSynergies(this.formation.swords);
    const newlyActivated = next.filter((s) => !prevIds.has(s.id));
    const changed = next.length !== this.activeSynergies.length || newlyActivated.length > 0;
    this.activeSynergies = next;
    this.synergyEffects = sumSynergyEffects(next);
    this.lastSynergyCountCheck = this.formation.totalLogicalSwords;
    if (changed) {
      this.formation.refreshStats(this.getStatModifiers());
    }
    return newlyActivated;
  }

  public addSword(
    quality: QualityTier,
    element: SwordElement,
    stack = 1
  ): { synthesized: SynthesisEvent[]; realmUp: number | null; newSynergies: SynergyConfig[] } {
    const { synthesized } = this.formation.addSword(quality, element, this.getStatModifiers(), stack);
    const newSynergies = this.recomputeSynergies();
    this.peakPower = Math.max(this.peakPower, this.formation.totalPower);
    this.peakSwords = Math.max(this.peakSwords, this.formation.totalLogicalSwords);
    const realmUp = this.checkRealmBreakthrough();
    this.syncSwordSprites();
    return { synthesized, realmUp, newSynergies };
  }

  public checkRealmBreakthrough(): number | null {
    const targetRealm = getRealmByPower(this.formation.totalPower);
    if (targetRealm.index > this.realmIndex) {
      const oldHpBonus = REALMS[this.realmIndex]?.maxHpBonus ?? 0;
      this.realmIndex = targetRealm.index;
      const hpDelta = targetRealm.maxHpBonus - oldHpBonus;
      this.maxHp += hpDelta;
      this.hp = Math.min(this.maxHp, this.hp + hpDelta + this.maxHp * 0.25);
      this.auraSprite.setTint(targetRealm.colorInt);
      return this.realmIndex;
    }
    return null;
  }

  public applyTalent(talent: TalentConfig): SynergyConfig[] {
    const activated: SynergyConfig[] = [];
    const addAndTrack = (q: QualityTier, el: SwordElement) => {
      const res = this.addSword(q, el);
      for (const syn of res.newSynergies) {
        if (!activated.some((a) => a.id === syn.id)) activated.push(syn);
      }
    };
    this.talentStacks[talent.id] = (this.talentStacks[talent.id] ?? 0) + 1;
    switch (talent.applyKey) {
      case 'orbitSpeed':
        this.orbitSpeedMult += talent.value;
        break;
      case 'orbitRadius':
        this.radiusMult += talent.value;
        this.formation.recomputeLayout(this.getStatModifiers().radiusMult);
        this.formation.recomputeMetrics(this.getStatModifiers().radiusMult);
        break;
      case 'swordAtk':
        this.atkMult += talent.value;
        this.formation.refreshStats(this.getStatModifiers());
        break;
      case 'swordDurability':
        this.durabilityMult += talent.value;
        this.formation.refreshStats(this.getStatModifiers(), 0.5);
        break;
      case 'moveSpeed':
        this.moveSpeedMult += talent.value;
        break;
      case 'magnetRange':
        this.magnetMult += talent.value;
        break;
      case 'maxHp':
        this.maxHp += talent.value;
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.45);
        break;
      case 'dashCd':
        this.dashCdMult *= 1 - talent.value;
        break;
      case 'burstPower':
        this.burstDurationMult += talent.value;
        break;
      case 'thunderChain':
        this.baseThunderBonus += talent.value;
        for (let i = 0; i < 3; i++) addAndTrack(2, 'thunder');
        break;
      case 'iceChill':
        this.baseIceBonus += talent.value;
        for (let i = 0; i < 3; i++) addAndTrack(2, 'ice');
        break;
      case 'fireBurn':
        this.baseFireBonus += talent.value;
        for (let i = 0; i < 3; i++) addAndTrack(2, 'fire');
        break;
      case 'vampireAura':
        this.baseVampireBonus += talent.value;
        for (let i = 0; i < 2; i++) addAndTrack(3, 'vampire');
        break;
      case 'heavyGuard':
        this.guardCdMult *= 1 - talent.value;
        for (let i = 0; i < 2; i++) addAndTrack(3, 'heavy');
        break;
      case 'giantKiller':
        this.giantKillerBonus += talent.value;
        break;
      case 'devourFrenzy':
        this.devourFrenzyBonus += talent.value;
        break;
      case 'synthesisBoost':
        this.synthesisThresholdReduction += talent.value;
        this.formation.upgradeLowestSwords(3, 4, this.getStatModifiers());
        this.syncSwordSprites();
        break;
      case 'spawnEliteSwords': {
        this.atkMult += 0.12;
        const els: SwordElement[] = ['thunder', 'ice', 'fire', 'vampire', 'heavy'];
        for (let i = 0; i < talent.value; i++) {
          addAndTrack(5, els[Math.floor(Math.random() * els.length)]);
        }
        this.formation.refreshStats(this.getStatModifiers());
        break;
      }
    }
    return activated;
  }

  public triggerDash(dirX: number, dirY: number): boolean {
    if (!this.alive || this.dashCd > 0) return false;
    const len = Math.hypot(dirX, dirY);
    if (len > 0.05) {
      this.dashDirX = dirX / len;
      this.dashDirY = dirY / len;
    } else if (Math.hypot(this.vx, this.vy) > 5) {
      const vl = Math.hypot(this.vx, this.vy);
      this.dashDirX = this.vx / vl;
      this.dashDirY = this.vy / vl;
    }
    this.dashTimer = 0.24;
    this.dashCd = Math.max(1.4, this.dashBaseCd * this.dashCdMult);
    return true;
  }

  public triggerBurst(): boolean {
    if (!this.alive || this.burstCd > 0) return false;
    this.burstTimer = 2.8 * this.burstDurationMult;
    this.burstCd = this.burstBaseCd * (this.character?.burstCooldownMult ?? 1);
    this.formation.recomputeLayout(this.getStatModifiers().radiusMult);
    this.formation.recomputeMetrics(this.getStatModifiers().radiusMult);
    return true;
  }

  public triggerShield(): boolean {
    if (!this.alive || this.shieldCd > 0) return false;
    this.shieldTimer = 3.0;
    this.shieldCd = this.shieldBaseCd * this.guardCdMult;
    this.formation.refreshStats(this.getStatModifiers(), 0.22);
    return true;
  }

  public onKillEnemy(finalShowdown = false): void {
    this.kills += 1;
    if (this.devourFrenzyBonus > 0) {
      this.frenzyTimer = 5.0;
    }
    if (this.character?.signatureId === 'crimson_frenzy' && this.burstCd > 0) {
      this.burstCd = Math.max(0, this.burstCd * 0.6);
    }
    const baseHeal = finalShowdown ? 0.45 : 0.16;
    this.healHp(this.maxHp * (baseHeal + this.synergyEffects.killHealPct));
  }

  public applyChill(duration: number): void {
    this.chillTimer = Math.max(this.chillTimer, duration);
  }

  public healHp(amount: number): void {
    if (!this.alive) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  public applyKnockback(kx: number, ky: number): void {
    this.knockVx += kx;
    this.knockVy += ky;
  }

  public setMoveInput(ix: number, iy: number): void {
    const mag = Math.hypot(ix, iy);
    const speed = this.effectiveMoveSpeed;
    if (mag > 0.02) {
      const clamped = Math.min(1, mag);
      this.vx = (ix / mag) * speed * clamped;
      this.vy = (iy / mag) * speed * clamped;
      this.dashDirX = ix / mag;
      this.dashDirY = iy / mag;
    } else {
      this.vx *= 0.78;
      this.vy *= 0.78;
      if (Math.abs(this.vx) < 2) this.vx = 0;
      if (Math.abs(this.vy) < 2) this.vy = 0;
    }
  }

  public update(dt: number, mapRadius: number, cdHaste = 1): void {
    if (!this.alive) return;

    const wasBurst = this.burstTimer > 0;
    const cdDt = dt * cdHaste;
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
    if (this.dashCd > 0) this.dashCd = Math.max(0, this.dashCd - cdDt);
    if (this.burstTimer > 0) this.burstTimer = Math.max(0, this.burstTimer - dt);
    if (this.burstCd > 0) this.burstCd = Math.max(0, this.burstCd - cdDt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.shieldCd > 0) this.shieldCd = Math.max(0, this.shieldCd - cdDt);
    if (this.chillTimer > 0) this.chillTimer = Math.max(0, this.chillTimer - dt);
    if (this.frenzyTimer > 0) this.frenzyTimer = Math.max(0, this.frenzyTimer - dt);
    if (this.windBoostTimer > 0) this.windBoostTimer = Math.max(0, this.windBoostTimer - dt);
    if (this.springHealVfxCd > 0) this.springHealVfxCd = Math.max(0, this.springHealVfxCd - dt);
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);

    if (wasBurst && this.burstTimer <= 0) {
      this.formation.recomputeLayout(this.getStatModifiers().radiusMult);
      this.formation.recomputeMetrics(this.getStatModifiers().radiusMult);
    }

    // Apply movement + dash + knockback
    let moveX = this.vx;
    let moveY = this.vy;
    if (this.dashTimer > 0) {
      const dashSpeed = this.effectiveMoveSpeed * 2.55;
      moveX = this.dashDirX * dashSpeed;
      moveY = this.dashDirY * dashSpeed;
    }

    this.x += (moveX + this.knockVx) * dt;
    this.y += (moveY + this.knockVy) * dt;
    this.knockVx *= Math.pow(0.05, dt);
    this.knockVy *= Math.pow(0.05, dt);

    // Clamp inside circular arena boundary
    const distFromOrigin = Math.hypot(this.x, this.y);
    const maxAllowed = mapRadius - 28;
    if (distFromOrigin > maxAllowed) {
      const s = maxAllowed / distFromOrigin;
      this.x *= s;
      this.y *= s;
    }

    // Passive slight HP regeneration when out of danger
    if (this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + dt * 2.2);
    }

    // Step orbiting sword formation
    this.formation.step(dt, this.orbitSpeed, this.getStatModifiers().radiusMult);
    this.peakPower = Math.max(this.peakPower, this.formation.totalPower);
    this.peakSwords = Math.max(this.peakSwords, this.formation.totalLogicalSwords);

    // Update visuals
    this.updateVisuals(dt);
  }

  private updateVisuals(dt: number): void {
    // 2.5D upright Wulin hero animation: lively running bounce + elastic squash/stretch + lean + flip
    const speed = Math.hypot(this.vx, this.vy);
    const moving = speed > 14 || this.dashTimer > 0;
    this.walkPhase += dt * (moving ? 14 : 3.2);
    const stepWave = Math.sin(this.walkPhase);
    const bobY = moving ? -Math.abs(stepWave) * 5.6 : stepWave * 1.8;
    const tilt = moving ? stepWave * 0.095 : 0;
    const squash = moving ? Math.abs(stepWave) * 0.045 : stepWave * 0.015;

    this.bodySprite.setPosition(this.x, this.y - 8 + bobY);
    this.bodySprite.rotation = Phaser.Math.Linear(this.bodySprite.rotation, tilt, dt * 14);
    this.bodySprite.setScale(this.baseBodyScale * (1 - squash * 0.65), this.baseBodyScale * (1 + squash));
    if (this.vx < -10) {
      this.bodySprite.setFlipX(true);
    } else if (this.vx > 10) {
      this.bodySprite.setFlipX(false);
    }

    if (this.hitFlashTimer > 0) {
      this.bodySprite.setTintFill(0xffffff);
    } else if (this.chillTimer > 0) {
      this.bodySprite.setTint(0x9beeff);
    } else {
      this.bodySprite.clearTint();
    }

    // Spawn translucent dash or wind-boost afterimages!
    if (this.dashTimer > 0 || (this.windBoostTimer > 0 && moving)) {
      this.dashGhostTimer -= dt;
      if (this.dashGhostTimer <= 0) {
        this.dashGhostTimer = this.dashTimer > 0 ? 0.045 : 0.11;
        const ghost = this.scene.add
          .image(this.bodySprite.x, this.bodySprite.y, this.bodySprite.texture.key)
          .setDepth(13)
          .setScale(this.bodySprite.scaleX, this.bodySprite.scaleY)
          .setFlipX(this.bodySprite.flipX)
          .setAlpha(this.dashTimer > 0 ? 0.46 : 0.3)
          .setTint(this.dashTimer > 0 ? (this.character?.primaryInt ?? 0x62eadc) : 0x7ef7e0);
        this.scene.tweens.add({
          targets: ghost,
          alpha: 0,
          scaleX: this.bodySprite.scaleX * 0.9,
          scaleY: this.bodySprite.scaleY * 0.9,
          duration: 210,
          onComplete: () => ghost.destroy(),
        });
      }
    } else {
      this.dashGhostTimer = 0;
    }

    // Chill blue tint or frenzy red-gold tint
    if (this.chillTimer > 0) {
      this.bodySprite.setTint(0x7beeff);
    } else if (this.frenzyTimer > 0) {
      this.bodySprite.setTint(0xffd27a);
    } else {
      this.bodySprite.clearTint();
    }

    // Aura Bagua + spinning blade-wind vortex ring scale with formation radius
    const targetAuraScale = Math.max(0.45, (this.formation.outerRadius * 1.65) / 256);
    this.auraSprite.setPosition(this.x, this.y + 4);
    this.auraSprite.rotation += dt * (0.45 + this.realmIndex * 0.12);
    this.auraSprite.setScale(Phaser.Math.Linear(this.auraSprite.scaleX, targetAuraScale, dt * 4));
    this.auraSprite.setAlpha(
      this.burstTimer > 0 ? 0.62 : this.isPlayer ? 0.36 + this.realmIndex * 0.04 : 0.2 + this.realmIndex * 0.04
    );

    const targetVortexScale = Math.max(0.48, (this.formation.outerRadius * 1.95) / 256);
    this.vortexSprite.setPosition(this.x, this.y);
    this.vortexSprite.rotation += dt * this.orbitSpeed * 1.35;
    this.vortexSprite.setScale(Phaser.Math.Linear(this.vortexSprite.scaleX, targetVortexScale, dt * 5));
    this.vortexSprite.setAlpha(
      this.formation.swords.length === 0
        ? 0
        : this.burstTimer > 0
          ? 0.78
          : this.isPlayer
            ? 0.44
            : 0.24
    );

    // Shield dome
    if (this.shieldTimer > 0) {
      this.shieldGraphics.setVisible(true).setPosition(this.x, this.y);
      this.shieldGraphics.setRadius(Math.max(48, this.formation.outerRadius * 0.92));
    } else {
      this.shieldGraphics.setVisible(false);
    }

    // Floating name + realm + crisp rounded capsule HP bar above 2.5D hero head
    const barW = this.isBoss ? 72 : 52;
    const barH = this.isBoss ? 8 : 6.5;
    const hpRatio = Math.max(0, Math.min(1, this.hp / Math.max(1, this.maxHp)));
    const headOffset = this.isBoss ? 62 : 50;
    this.labelText.setPosition(this.x, this.y - headOffset);
    this.labelText.setText(this.name);

    if (this.isLeader) {
      const floatY = Math.sin(this.walkPhase * 0.35) * 2.5;
      this.crownSprite.setVisible(true).setPosition(this.x, this.y - headOffset - 22 + floatY);
    } else {
      this.crownSprite.setVisible(false);
    }

    const bx = this.x - barW / 2;
    const by = this.y - headOffset + 3;
    const fillColor = this.isPlayer ? 0x47e69b : this.isBoss ? 0xff3b5c : 0xff8a47;
    this.hpBarGfx.clear();
    this.hpBarGfx.fillStyle(0x0d2117, 0.82);
    this.hpBarGfx.fillRoundedRect(bx - 1, by - 1, barW + 2, barH + 2, 4);
    if (hpRatio > 0.01) {
      const fw = Math.max(4, barW * hpRatio);
      this.hpBarGfx.fillStyle(fillColor, 1);
      this.hpBarGfx.fillRoundedRect(bx, by, fw, barH, 3);
      // Glossy top highlight strip
      this.hpBarGfx.fillStyle(0xffffff, 0.32);
      this.hpBarGfx.fillRoundedRect(bx + 1, by + 0.8, Math.max(2, fw - 2), barH * 0.36, 1.5);
    }
    this.hpBarGfx.lineStyle(1, this.isPlayer ? 0xffe49c : 0x10261c, 0.78);
    this.hpBarGfx.strokeRoundedRect(bx - 1, by - 1, barW + 2, barH + 2, 4);

    // Sync & position orbiting sword sprites in a radial blooming chrysanthemum formation!
    this.syncSwordSprites();
    for (let i = 0; i < this.formation.swords.length; i++) {
      const s = this.formation.swords[i];
      const sprite = this.swordSprites.get(s.uid);
      if (!sprite) continue;
      const sx = this.x + Math.cos(s.angle) * s.radius;
      const sy = this.y + Math.sin(s.angle) * s.radius;
      sprite.setPosition(sx, sy);
      // Point sword tip radially outward like blooming chrysanthemum petals!
      sprite.rotation = s.angle + Math.PI / 2;

      const qCfg = getQuality(s.quality);
      const stackBoost = s.stack > 1 ? Math.min(1.42, 1 + Math.log2(s.stack) * 0.12) : 1;
      let popMult = 1;
      const popRemain = this.swordSpawnPop.get(s.uid);
      if (popRemain !== undefined && popRemain > 0) {
        const nextPop = Math.max(0, popRemain - dt);
        if (nextPop <= 0) {
          this.swordSpawnPop.delete(s.uid);
        } else {
          this.swordSpawnPop.set(s.uid, nextPop);
          popMult = 1 + (nextPop / 0.18) * 0.48;
        }
      }
      sprite.setScale(0.46 * qCfg.scale * stackBoost * popMult);

      if (s.hitFlash > 0) {
        sprite.setTintFill(0xffffff);
      } else if (s.burnTimer > 0) {
        sprite.setTint(0xff6b3d);
      } else {
        sprite.clearTint();
      }
    }
  }

  public syncSwordSprites(): void {
    const activeUids = new Set<number>();
    for (let i = 0; i < this.formation.swords.length; i++) {
      const s: SwordData = this.formation.swords[i];
      activeUids.add(s.uid);
      const expectedKey = getSwordTextureKey(s.quality, s.element);
      let sprite = this.swordSprites.get(s.uid);
      if (!sprite) {
        sprite = this.scene.add
          .image(this.x, this.y, expectedKey)
          .setDepth(10 + Math.min(5, s.quality));
        this.swordSprites.set(s.uid, sprite);
        this.swordSpawnPop.set(s.uid, 0.18);
      } else if (sprite.texture.key !== expectedKey) {
        sprite.setTexture(expectedKey);
      }
    }

    for (const [uid, sprite] of this.swordSprites.entries()) {
      if (!activeUids.has(uid)) {
        sprite.destroy();
        this.swordSprites.delete(uid);
        this.swordSpawnPop.delete(uid);
      }
    }

    if (this.formation.totalLogicalSwords !== this.lastSynergyCountCheck) {
      this.recomputeSynergies();
    }
  }

  public triggerHitFlash(): void {
    this.hitFlashTimer = 0.11;
  }

  public setMaxVisualSwords(cap: number): void {
    this.maxVisualSwords = cap;
  }

  public destroy(): void {
    this.alive = false;
    this.bodySprite.destroy();
    this.auraSprite.destroy();
    this.vortexSprite.destroy();
    this.shieldGraphics.destroy();
    this.labelText.destroy();
    this.hpBarGfx.destroy();
    this.crownSprite.destroy();
    for (const sprite of this.swordSprites.values()) {
      sprite.destroy();
    }
    this.swordSprites.clear();
  }
}
