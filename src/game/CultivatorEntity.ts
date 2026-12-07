import Phaser from 'phaser';
import { getQuality } from '../config/qualities';
import { getRealmByPower, REALMS } from '../config/realms';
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
  public thunderBonus = 0;
  public iceBonus = 0;
  public fireBonus = 0;
  public vampireBonus = 0;
  public devourFrenzyBonus = 0;
  public synthesisThresholdReduction = 0;
  public maxVisualSwords: number;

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
  private readonly hpBarBg: Phaser.GameObjects.Rectangle;
  private readonly hpBarFill: Phaser.GameObjects.Rectangle;
  private readonly swordSprites = new Map<number, Phaser.GameObjects.Image>();
  private walkPhase = Math.random() * Math.PI * 2;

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
      this.baseMaxHp = this.isBoss ? 520 : 120;
      this.baseSpeed = this.isBoss ? 196 : 206;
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

    // 2.5D upright Wulin hero avatar
    const texKey = init.character
      ? getCultivatorTextureKey(init.character.id)
      : getCultivatorTextureKey(this.isBoss ? 'boss' : init.aiSkinId ?? 'ai_0');
    this.bodySprite = scene.add
      .image(this.x, this.y, texKey)
      .setDepth(14)
      .setScale(this.isBoss ? 0.78 : 0.62);

    // Compact name & realm plate + HP bar
    this.labelText = scene.add
      .text(this.x, this.y - 36, this.name, {
        fontFamily: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
        fontSize: this.isBoss ? '13px' : '11px',
        fontStyle: 'bold',
        color: this.isPlayer ? '#fff7d6' : this.isBoss ? '#ff8598' : '#d8eef2',
        stroke: '#071018',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(22);

    const barW = this.isBoss ? 68 : 48;
    this.hpBarBg = scene.add.rectangle(this.x, this.y - 31, barW, 5, 0x071018, 0.82).setDepth(21);
    this.hpBarFill = scene.add
      .rectangle(this.x - barW / 2, this.y - 31, barW, 5, this.isPlayer ? 0x4ee3a1 : this.isBoss ? 0xff4d6d : 0xff8a5b, 1)
      .setOrigin(0, 0.5)
      .setDepth(22);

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

  public get orbitSpeed(): number {
    const realmBonus = REALMS[this.realmIndex]?.orbitSpeedBonus ?? 0;
    const chillFactor = this.chillTimer > 0 ? 0.62 : 1;
    const burstFactor = this.burstTimer > 0 ? 1.85 : 1;
    const frenzyFactor = this.frenzyTimer > 0 ? 1 + this.devourFrenzyBonus : 1;
    return (this.baseOrbitSpeed + realmBonus) * this.orbitSpeedMult * chillFactor * burstFactor * frenzyFactor;
  }

  public get effectiveMoveSpeed(): number {
    const realmBonus = REALMS[this.realmIndex]?.speedBonus ?? 0;
    const chillFactor = this.chillTimer > 0 ? 0.66 : 1;
    const frenzyFactor = this.frenzyTimer > 0 ? 1.24 : 1;
    // Slight nimble bonus when low sword count (allows retreat/kiting)
    const nimbleBonus = this.formation.swords.length <= 5 ? 1.09 : 1;
    return (this.baseSpeed + realmBonus) * this.moveSpeedMult * chillFactor * frenzyFactor * nimbleBonus;
  }

  public get effectiveMagnetRadius(): number {
    return (this.magnetRange + this.formation.outerRadius * 0.45) * this.magnetMult;
  }

  public getStatModifiers(): SwordStatModifiers {
    return {
      atkMult: this.atkMult * (this.burstTimer > 0 ? 1.28 : 1),
      durabilityMult: this.durabilityMult,
      radiusMult: this.radiusMult * (this.burstTimer > 0 ? 1.26 : 1),
      elementBonus: this.character?.elementBonus,
      synthesisThresholdReduction: this.synthesisThresholdReduction,
      maxVisualSwords: this.maxVisualSwords,
    };
  }

  public addSword(quality: QualityTier, element: SwordElement, stack = 1): { synthesized: SynthesisEvent[]; realmUp: number | null } {
    const { synthesized } = this.formation.addSword(quality, element, this.getStatModifiers(), stack);
    this.peakPower = Math.max(this.peakPower, this.formation.totalPower);
    this.peakSwords = Math.max(this.peakSwords, this.formation.totalLogicalSwords);
    const realmUp = this.checkRealmBreakthrough();
    this.syncSwordSprites();
    return { synthesized, realmUp };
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

  public applyTalent(talent: TalentConfig): void {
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
        this.thunderBonus += talent.value;
        for (let i = 0; i < 3; i++) this.addSword(2, 'thunder');
        break;
      case 'iceChill':
        this.iceBonus += talent.value;
        for (let i = 0; i < 3; i++) this.addSword(2, 'ice');
        break;
      case 'fireBurn':
        this.fireBonus += talent.value;
        for (let i = 0; i < 3; i++) this.addSword(2, 'fire');
        break;
      case 'vampireAura':
        this.vampireBonus += talent.value;
        for (let i = 0; i < 2; i++) this.addSword(3, 'vampire');
        break;
      case 'heavyGuard':
        this.guardCdMult *= 1 - talent.value;
        for (let i = 0; i < 2; i++) this.addSword(3, 'heavy');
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
          this.addSword(5, els[Math.floor(Math.random() * els.length)]);
        }
        this.formation.refreshStats(this.getStatModifiers());
        break;
      }
    }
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

  public onKillEnemy(): void {
    this.kills += 1;
    if (this.devourFrenzyBonus > 0) {
      this.frenzyTimer = 5.0;
    }
    this.healHp(this.maxHp * 0.16);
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

  public update(dt: number, mapRadius: number): void {
    if (!this.alive) return;

    const wasBurst = this.burstTimer > 0;
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
    if (this.dashCd > 0) this.dashCd = Math.max(0, this.dashCd - dt);
    if (this.burstTimer > 0) this.burstTimer = Math.max(0, this.burstTimer - dt);
    if (this.burstCd > 0) this.burstCd = Math.max(0, this.burstCd - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.shieldCd > 0) this.shieldCd = Math.max(0, this.shieldCd - dt);
    if (this.chillTimer > 0) this.chillTimer = Math.max(0, this.chillTimer - dt);
    if (this.frenzyTimer > 0) this.frenzyTimer = Math.max(0, this.frenzyTimer - dt);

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
    // 2.5D upright Wulin hero animation: lively running bounce + subtle tilt + horizontal flip
    const speed = Math.hypot(this.vx, this.vy);
    const moving = speed > 14 || this.dashTimer > 0;
    this.walkPhase += dt * (moving ? 13.5 : 3.2);
    const bobY = moving ? -Math.abs(Math.sin(this.walkPhase)) * 5.2 : Math.sin(this.walkPhase) * 1.6;
    const tilt = moving ? Math.sin(this.walkPhase) * 0.085 : 0;

    this.bodySprite.setPosition(this.x, this.y - 6 + bobY);
    this.bodySprite.rotation = Phaser.Math.Linear(this.bodySprite.rotation, tilt, dt * 14);
    if (this.vx < -10) {
      this.bodySprite.setFlipX(true);
    } else if (this.vx > 10) {
      this.bodySprite.setFlipX(false);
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
    const realm = REALMS[this.realmIndex] ?? REALMS[0];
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

    // Floating name + realm + HP bar above 2.5D hero head
    const barW = this.isBoss ? 68 : 50;
    const hpRatio = Math.max(0, Math.min(1, this.hp / Math.max(1, this.maxHp)));
    const headOffset = this.isBoss ? 58 : 48;
    this.labelText.setPosition(this.x, this.y - headOffset);
    this.labelText.setText(`${realm.name.slice(0, 2)}·${this.name}`);
    this.hpBarBg.setPosition(this.x, this.y - headOffset + 6);
    this.hpBarFill.setPosition(this.x - barW / 2, this.y - headOffset + 6);
    this.hpBarFill.width = barW * hpRatio;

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
      sprite.setScale(0.46 * qCfg.scale * stackBoost);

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
      } else if (sprite.texture.key !== expectedKey) {
        sprite.setTexture(expectedKey);
      }
    }

    for (const [uid, sprite] of this.swordSprites.entries()) {
      if (!activeUids.has(uid)) {
        sprite.destroy();
        this.swordSprites.delete(uid);
      }
    }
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
    this.hpBarBg.destroy();
    this.hpBarFill.destroy();
    for (const sprite of this.swordSprites.values()) {
      sprite.destroy();
    }
    this.swordSprites.clear();
  }
}
