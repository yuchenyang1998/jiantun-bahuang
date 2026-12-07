import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import { getCharacterById } from '../config/characters';
import { AI_CULTIVATOR_NAMES, AI_PERSONALITIES, GAME_MODES } from '../config/meta';
import { getQuality, rollQualityTier } from '../config/qualities';
import { getNextRealmProgress, REALMS } from '../config/realms';
import { rollSwordElement } from '../config/swordTypes';
import { rollTalentChoices, TALENTS } from '../config/talents';
import { getCultivatorTextureKey, getSwordTextureKey, TextureBakery } from '../graphics/TextureBakery';
import { saveManager } from '../storage/SaveManager';
import type { GameModeId, HudSnapshot, MatchSummary, QualityTier, SwordElement } from '../types';
import { AIController, type GroundLootView } from './AIController';
import { resolvePairCombat, type CombatStepResult } from './CombatResolver';
import { CultivatorEntity } from './CultivatorEntity';
import { gameBridge, type StartMatchPayload } from './GameBridge';
import { PerfMonitor } from './PerfMonitor';
import { SpatialGrid } from './SpatialGrid';
import { VirtualJoystick } from './VirtualJoystick';

interface GroundSword extends GroundLootView {
  id: number;
  quality: QualityTier;
  element: SwordElement;
  stack: number;
  vx: number;
  vy: number;
  homingTargetId: string | null;
  homingDelay: number;
  bobPhase: number;
  sprite: Phaser.GameObjects.Image;
  glowSprite?: Phaser.GameObjects.Image;
}

interface WorldLandmark {
  id: number;
  kind: 'tomb' | 'chest';
  x: number;
  y: number;
  active: boolean;
  hp: number;
  maxHp: number;
  ttl: number;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
}

interface FloatingVfx {
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Text | Phaser.GameObjects.Graphics;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  scaleFrom: number;
  scaleTo: number;
  fade: boolean;
}

export class BattleScene extends Phaser.Scene {
  private mode: GameModeId = 'survival';
  private mapRadius = 1850;
  private matchRunning = false;
  private matchPaused = false;
  private waitingForTalent = false;
  private elapsedSec = 0;

  // Safe zone (Battle Royale mode)
  private safeZoneX = 0;
  private safeZoneY = 0;
  private safeZoneRadius = 1850;
  private targetZoneRadius = 1850;
  private safeZoneShrinking = false;
  private zonePhase = 0;
  private zonePhaseTimer = 28;

  // Entities & systems
  private player: CultivatorEntity | null = null;
  private cultivators: CultivatorEntity[] = [];
  private groundSwords: GroundSword[] = [];
  private landmarks: WorldLandmark[] = [];
  private vfxList: FloatingVfx[] = [];
  private aiController = new AIController();
  private perfMonitor = new PerfMonitor();
  private lootGrid = new SpatialGrid<GroundSword>(180);
  private joystick: VirtualJoystick | null = null;

  // World visuals
  private arenaOverlay!: Phaser.GameObjects.Graphics;
  private centerBagua!: Phaser.GameObjects.Image;
  private edgeIndicators!: Phaser.GameObjects.Graphics;
  private scenerySprites: Phaser.GameObjects.Image[] = [];
  private ambientPetals: Array<{
    sprite: Phaser.GameObjects.Image;
    x: number;
    y: number;
    vx: number;
    vy: number;
    rotSpeed: number;
    sway: number;
  }> = [];

  // Live lobby showcase visuals
  private lobbyBody: Phaser.GameObjects.Image | null = null;
  private lobbyAura: Phaser.GameObjects.Image | null = null;
  private lobbyVortex: Phaser.GameObjects.Image | null = null;
  private lobbySwords: Array<{
    sprite: Phaser.GameObjects.Image;
    ring: number;
    baseAngle: number;
    radius: number;
  }> = [];
  private lobbyPhase = 0;

  // Timers & counters
  private nextLootId = 1;
  private nextLandmarkId = 1;
  private nextAiId = 1;
  private hudTimer = 0;
  private spawnLootTimer = 0;
  private worldEventTimer = 22;
  private endlessWaveTimer = 14;
  private endlessBossTimer = 50;
  private activeEventBanner: { title: string; subtitle: string; color: string; ttl: number } | null = null;
  private unsubscribers: Array<() => void> = [];
  private totalInitialCount = 16;

  constructor() {
    super('BattleScene');
  }

  public create(): void {
    TextureBakery.bakeAll(this);

    // Rich sunlit emerald Wulin grass background
    this.add
      .tileSprite(0, 0, 5600, 5600, 'arena_tile')
      .setDepth(0)
      .setOrigin(0.5);

    // Central carved stone Taiji martial arts plaza (青石演武台)
    this.add
      .image(0, 0, 'wulin_plaza')
      .setDepth(1)
      .setScale(1.18);

    this.centerBagua = this.add
      .image(0, 0, 'formation_bagua')
      .setDepth(2)
      .setScale(1.75)
      .setAlpha(0.18)
      .setTint(0xfff2c2);

    this.populateWulinScenery();
    this.initAmbientPetals();

    this.arenaOverlay = this.add.graphics().setDepth(3);
    this.edgeIndicators = this.add.graphics().setScrollFactor(0).setDepth(180);

    this.joystick = new VirtualJoystick(this);

    // Desktop keyboard skill shortcuts (Space=Dash, E=Burst, Q=Shield)
    if (this.input.keyboard) {
      this.input.keyboard.on('keydown-SPACE', () => this.handlePlayerDash());
      this.input.keyboard.on('keydown-E', () => this.handlePlayerBurst());
      this.input.keyboard.on('keydown-Q', () => this.handlePlayerShield());
    }

    // Bridge subscriptions
    this.unsubscribers.push(
      gameBridge.on('startMatch', (payload) => this.startMatch(payload)),
      gameBridge.on('selectTalent', (id) => this.handleTalentPicked(id)),
      gameBridge.on('setPaused', (p) => this.setMatchPaused(p)),
      gameBridge.on('quitMatch', () => this.stopMatchToMenu()),
      gameBridge.on('previewCharacter', (charId) => {
        if (!this.matchRunning) this.setupLobbyShowcase(charId);
      }),
      gameBridge.on('skillDash', () => this.handlePlayerDash()),
      gameBridge.on('skillBurst', () => this.handlePlayerBurst()),
      gameBridge.on('skillShield', () => this.handlePlayerShield())
    );

    // Live Xianxia sword-array showcase behind home screen
    this.setupLobbyShowcase(saveManager.get().selectedCharacterId);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const unsub of this.unsubscribers) unsub();
      this.unsubscribers = [];
      this.joystick?.destroy();
    });
  }

  private clearWorld(): void {
    for (const c of this.cultivators) c.destroy();
    this.cultivators = [];
    this.player = null;

    for (const g of this.groundSwords) {
      g.sprite.destroy();
      g.glowSprite?.destroy();
    }
    this.groundSwords = [];

    for (const lm of this.landmarks) {
      lm.sprite.destroy();
      lm.label.destroy();
    }
    this.landmarks = [];

    for (const fx of this.vfxList) {
      fx.sprite.destroy();
    }
    this.vfxList = [];
    this.edgeIndicators.clear();
  }

  private populateWulinScenery(): void {
    for (const s of this.scenerySprites) s.destroy();
    this.scenerySprites = [];

    // 4 Wulin Martial Arts Crimson Banners framing the central stone arena entrances!
    const bannerAngles = [-Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.25, Math.PI * 0.75];
    for (const a of bannerAngles) {
      const b = this.add
        .image(Math.cos(a) * 285, Math.sin(a) * 285, 'prop_banner')
        .setDepth(2)
        .setScale(0.95);
      this.scenerySprites.push(b);
    }

    // 4 Serene Jade Lotus Ponds in the outer meadow quadrants
    const pondCoords = [
      { x: -720, y: -640 },
      { x: 760, y: -580 },
      { x: -680, y: 700 },
      { x: 740, y: 680 },
    ];
    for (const p of pondCoords) {
      const pond = this.add.image(p.x, p.y, 'prop_pond').setDepth(1).setScale(1.12);
      this.scenerySprites.push(pond);
    }

    // Ring of upright 2.5D bamboo & peach blossom trees around the central plaza
    const innerRingCount = 8;
    for (let i = 0; i < innerRingCount; i++) {
      const a = (i / innerRingCount) * Math.PI * 2 + 0.12;
      const dist = 365 + (i % 2) * 40;
      const key = i % 3 === 0 ? 'prop_peach' : 'prop_bamboo';
      const img = this.add
        .image(Math.cos(a) * dist, Math.sin(a) * dist, key)
        .setDepth(2)
        .setScale(0.84 + (i % 3) * 0.08)
        .setAlpha(0.95);
      this.scenerySprites.push(img);
    }

    // Scenic upright bamboo groves, peach trees, banners & sword steles across the outer Wulin map
    const outerCount = 52;
    for (let i = 0; i < outerCount; i++) {
      const a = i * 2.39996;
      const r = 490 + Math.sqrt((i + 1) / outerCount) * 1380;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      // Avoid placing trees directly on top of lotus ponds
      if (pondCoords.some((p) => Math.hypot(x - p.x, y - p.y) < 170)) continue;
      const kindRoll = i % 9;
      const key =
        kindRoll === 0 || kindRoll === 3
          ? 'prop_peach'
          : kindRoll === 5
            ? 'prop_stele'
            : kindRoll === 7
              ? 'prop_banner'
              : 'prop_bamboo';
      const img = this.add
        .image(x, y, key)
        .setDepth(2)
        .setScale(key === 'prop_stele' || key === 'prop_banner' ? 0.92 : 0.8 + (i % 4) * 0.09)
        .setAlpha(0.94);
      this.scenerySprites.push(img);
    }
  }

  private initAmbientPetals(): void {
    for (const p of this.ambientPetals) p.sprite.destroy();
    this.ambientPetals = [];
    const w = Math.max(400, this.cameras.main.width);
    const h = Math.max(700, this.cameras.main.height);

    for (let i = 0; i < 16; i++) {
      const isPetal = i % 2 === 0;
      const x = Math.random() * w;
      const y = Math.random() * h;
      const sprite = this.add
        .image(x, y, isPetal ? 'vfx_petal' : 'vfx_leaf')
        .setScrollFactor(0)
        .setDepth(170)
        .setScale(0.75 + Math.random() * 0.45)
        .setAlpha(0.68);
      this.ambientPetals.push({
        sprite,
        x,
        y,
        vx: -18 - Math.random() * 24,
        vy: 16 + Math.random() * 22,
        rotSpeed: (Math.random() - 0.5) * 2.4,
        sway: Math.random() * Math.PI * 2,
      });
    }
  }

  private stepAmbientPetals(dt: number): void {
    const w = Math.max(360, this.cameras.main.width);
    const h = Math.max(600, this.cameras.main.height);
    for (let i = 0; i < this.ambientPetals.length; i++) {
      const p = this.ambientPetals[i];
      p.sway += dt * 1.8;
      p.x += (p.vx + Math.sin(p.sway) * 10) * dt;
      p.y += p.vy * dt;
      if (p.x < -24) p.x = w + 20;
      if (p.y > h + 24) {
        p.y = -20;
        p.x = Math.random() * (w + 80);
      }
      p.sprite.setPosition(p.x, p.y);
      p.sprite.rotation += p.rotSpeed * dt;
    }
  }

  private clearLobbyShowcase(): void {
    this.lobbyBody?.destroy();
    this.lobbyBody = null;
    this.lobbyAura?.destroy();
    this.lobbyAura = null;
    this.lobbyVortex?.destroy();
    this.lobbyVortex = null;
    for (const s of this.lobbySwords) s.sprite.destroy();
    this.lobbySwords = [];
  }

  private setupLobbyShowcase(characterId: string): void {
    this.clearLobbyShowcase();
    const char = getCharacterById(characterId);

    // Position camera so the showcase sits cleanly in the open middle-upper stage above the home bottom deck
    this.cameras.main.stopFollow();
    this.cameras.main.setZoom(0.92);
    this.cameras.main.centerOn(0, 62);

    this.centerBagua.setAlpha(0.2).setTint(0xfff2c2);
    this.arenaOverlay.clear();

    this.lobbyAura = this.add
      .image(0, 4, 'formation_bagua')
      .setDepth(4)
      .setScale(1.1)
      .setAlpha(0.45)
      .setTint(char.primaryInt);

    this.lobbyVortex = this.add
      .image(0, 0, 'vfx_vortex')
      .setDepth(8)
      .setScale(1.22)
      .setAlpha(0.5);

    this.lobbyBody = this.add
      .image(0, -6, getCultivatorTextureKey(char.id))
      .setDepth(14)
      .setScale(0.76);

    const specialEl: SwordElement = char.elementBonus?.element ?? 'saber';
    // 3-ring blooming radial chrysanthemum showcasing BOTH Sabers (刀) & Swords (剑) across tiers!
    const showcaseRings: Array<{ count: number; radius: number; qualities: QualityTier[]; elements: SwordElement[] }> = [
      { count: 14, radius: 64, qualities: [0, 1], elements: ['standard', 'saber'] },
      { count: 20, radius: 106, qualities: [2, 3, 4], elements: ['saber', 'standard', specialEl, 'heavy'] },
      { count: 12, radius: 150, qualities: [4, 5, 6], elements: [specialEl, 'heavy', 'standard', 'fire'] },
    ];

    showcaseRings.forEach((ringSpec, ringIdx) => {
      for (let i = 0; i < ringSpec.count; i++) {
        const q = ringSpec.qualities[i % ringSpec.qualities.length];
        const el = ringSpec.elements[i % ringSpec.elements.length];
        const sprite = this.add
          .image(0, 0, getSwordTextureKey(q, el))
          .setDepth(10 + ringIdx)
          .setScale(0.46 * getQuality(q).scale);
        const stagger = ringIdx % 2 === 1 ? Math.PI / ringSpec.count : 0;
        this.lobbySwords.push({
          sprite,
          ring: ringIdx,
          baseAngle: (i / ringSpec.count) * Math.PI * 2 + stagger,
          radius: ringSpec.radius,
        });
      }
    });
  }

  private stepLobbyShowcase(dt: number): void {
    this.lobbyPhase += dt * 0.98;
    if (this.lobbyAura) {
      this.lobbyAura.rotation += dt * 0.35;
    }
    if (this.lobbyVortex) {
      this.lobbyVortex.rotation += dt * 2.2;
    }
    if (this.lobbyBody) {
      this.lobbyBody.y = -6 + Math.sin(this.lobbyPhase * 2.2) * 3.2;
    }
    for (const s of this.lobbySwords) {
      const spd = s.ring === 0 ? 1.05 : s.ring === 1 ? 0.85 : 0.68;
      const angle = s.baseAngle + this.lobbyPhase * spd;
      const x = Math.cos(angle) * s.radius;
      const y = Math.sin(angle) * s.radius + Math.sin(this.lobbyPhase * 1.5) * 3;
      s.sprite.setPosition(x, y);
      // Radially outward blooming chrysanthemum petals!
      s.sprite.rotation = angle + Math.PI / 2;
    }
  }

  public startMatch(payload: StartMatchPayload): void {
    soundEngine.unlock();
    soundEngine.setBgm('battle');
    soundEngine.playVoice(payload.mode === 'survival' ? 'start_survival' : 'start_endless', 4, 0);
    this.clearLobbyShowcase();
    this.clearWorld();

    this.mode = payload.mode;
    const modeCfg = GAME_MODES[this.mode];
    this.mapRadius = modeCfg.mapRadius;
    this.safeZoneX = 0;
    this.safeZoneY = 0;
    this.safeZoneRadius = this.mapRadius;
    this.targetZoneRadius = this.mapRadius;
    this.safeZoneShrinking = false;
    this.zonePhase = 0;
    this.zonePhaseTimer = 26;

    this.elapsedSec = 0;
    this.matchRunning = true;
    this.matchPaused = false;
    this.waitingForTalent = false;
    this.worldEventTimer = 18;
    this.endlessWaveTimer = 12;
    this.endlessBossTimer = 48;
    this.activeEventBanner = null;

    const save = saveManager.get();
    this.perfMonitor.setMode(save.settings.graphics);

    const charCfg = getCharacterById(payload.characterId);
    const meta = save.metaUpgrades;

    // Spawn player near a comfortable mid-ring spot
    const pAngle = Math.random() * Math.PI * 2;
    const pDist = this.mapRadius * 0.25;
    this.player = new CultivatorEntity(this, {
      id: 'player',
      name: charCfg.name,
      x: Math.cos(pAngle) * pDist,
      y: Math.sin(pAngle) * pDist,
      isPlayer: true,
      character: charCfg,
      metaBonuses: {
        initSwordsLv: meta.initSwords,
        maxHpLv: meta.maxHp,
        orbitSpeedLv: meta.orbitSpeed,
        magnetLv: meta.magnet,
      },
      maxVisualSwords: this.perfMonitor.getMaxVisualSwords(true),
    });
    this.cultivators.push(this.player);

    // Record starting sword discoveries
    for (const s of this.player.formation.swords) {
      saveManager.recordDiscovery(s.quality, s.element);
    }

    // Spawn AI opponents distributed across the arena
    const shuffledNames = [...AI_CULTIVATOR_NAMES].sort(() => Math.random() - 0.5);
    this.totalInitialCount = modeCfg.aiCount + 1;
    for (let i = 0; i < modeCfg.aiCount; i++) {
      const name = shuffledNames[i % shuffledNames.length];
      this.spawnAICultivator(name, 0, false);
    }

    // Abundant field of wild floating swords for instant pickup gratification
    for (let i = 0; i < 210; i++) {
      this.spawnRandomGroundSword();
    }

    // Camera initial lock-on (smoothly tracked in updateCamera)
    this.cameras.main.stopFollow();
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.joystick?.setEnabled(true);
    this.emitHud();
  }

  private spawnAICultivator(name: string, powerScaleLevel: number, isBoss: boolean): CultivatorEntity {
    const safeR = Math.max(360, this.safeZoneRadius * 0.86);
    let ax = 0;
    let ay = 0;
    for (let attempt = 0; attempt < 12; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * safeR;
      ax = this.safeZoneX + Math.cos(a) * r;
      ay = this.safeZoneY + Math.sin(a) * r;
      if (!this.player || Math.hypot(ax - this.player.x, ay - this.player.y) > 460) break;
    }

    const personality = isBoss
      ? 'hunter'
      : AI_PERSONALITIES[Math.floor(Math.random() * AI_PERSONALITIES.length)];
    const skinIdx = Math.floor(Math.random() * 6);
    const ai = new CultivatorEntity(this, {
      id: `ai_${this.nextAiId++}`,
      name,
      x: ax,
      y: ay,
      isPlayer: false,
      isBoss,
      aiSkinId: `ai_${skinIdx}`,
      personality,
      maxVisualSwords: this.perfMonitor.getMaxVisualSwords(false),
    });

    // Give initial swords scaled by match progression
    const swordCount = isBoss ? 22 + powerScaleLevel * 5 : 5 + Math.floor(Math.random() * 4) + powerScaleLevel * 3;
    const minQ = Math.min(4, Math.floor(powerScaleLevel / 2)) as QualityTier;
    const maxQ = Math.min(6, 2 + powerScaleLevel) as QualityTier;
    for (let i = 0; i < swordCount; i++) {
      const q = rollQualityTier(isBoss ? 1.4 : powerScaleLevel * 0.35, minQ, maxQ);
      const el = rollSwordElement(isBoss ? 0.45 : 0.1);
      ai.addSword(q, el);
    }

    this.cultivators.push(ai);
    return ai;
  }

  private spawnRandomGroundSword(
    x?: number,
    y?: number,
    forcedQuality?: QualityTier,
    forcedElement?: SwordElement,
    fromKill = false,
    homingTargetId: string | null = null,
    burstVel?: { vx: number; vy: number }
  ): GroundSword | null {
    if (this.groundSwords.length >= 320 && !fromKill) return null;

    let sx = x;
    let sy = y;
    if (sx === undefined || sy === undefined) {
      const rLimit = Math.max(280, this.safeZoneRadius * 0.94);
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * rLimit;
      sx = this.safeZoneX + Math.cos(angle) * dist;
      sy = this.safeZoneY + Math.sin(angle) * dist;
    }

    const luck = Math.min(1.5, this.elapsedSec / 140);
    const quality = forcedQuality ?? rollQualityTier(luck, 0, this.elapsedSec > 70 ? 5 : 4);
    const element = forcedElement ?? rollSwordElement(this.elapsedSec > 60 ? 0.16 : 0.04);
    const qCfg = getQuality(quality);

    const sprite = this.add
      .image(sx, sy, getSwordTextureKey(quality, element))
      .setDepth(6 + Math.min(3, quality))
      .setScale(0.42 * qCfg.scale)
      .setRotation(Math.random() * Math.PI * 2);

    let glowSprite: Phaser.GameObjects.Image | undefined;
    if (quality >= 3) {
      glowSprite = this.add
        .image(sx, sy, 'vfx_spark')
        .setDepth(5)
        .setTint(qCfg.glowInt)
        .setScale(1.1 + quality * 0.25)
        .setAlpha(0.55)
        .setBlendMode(Phaser.BlendModes.ADD);
    }

    const loot: GroundSword = {
      id: this.nextLootId++,
      x: sx,
      y: sy,
      quality,
      element,
      stack: 1,
      vx: burstVel?.vx ?? 0,
      vy: burstVel?.vy ?? 0,
      homingTargetId,
      homingDelay: homingTargetId ? 0.28 + Math.random() * 0.24 : 0,
      bobPhase: Math.random() * Math.PI * 2,
      fromKill,
      active: true,
      sprite,
      glowSprite,
    };
    this.groundSwords.push(loot);
    return loot;
  }

  private setMatchPaused(paused: boolean): void {
    if (!this.matchRunning) return;
    if (this.waitingForTalent && !paused) return;
    this.matchPaused = paused;
    gameBridge.emit('pausedChanged', paused);
  }

  private stopMatchToMenu(): void {
    this.matchRunning = false;
    this.matchPaused = false;
    this.waitingForTalent = false;
    this.joystick?.setEnabled(false);
    this.clearWorld();
    soundEngine.setBgm('lobby');
    this.setupLobbyShowcase(saveManager.get().selectedCharacterId);
  }

  private handleTalentPicked(talentId: string): void {
    if (!this.player || !this.waitingForTalent) return;
    const talent = TALENTS.find((t) => t.id === talentId);
    if (talent) {
      this.player.applyTalent(talent);
      soundEngine.playSynthesis();
      this.spawnShockwave(this.player.x, this.player.y, 0xffd859, 1.9);
      gameBridge.emit('toast', {
        text: `领悟神通 · ${talent.name}`,
        accent: '#ffd859',
      });
    }
    this.waitingForTalent = false;
    this.matchPaused = false;
  }

  private handlePlayerDash(): void {
    if (!this.matchRunning || this.matchPaused || !this.player?.alive) return;
    const vec = this.joystick?.getVector() ?? { x: 0, y: 0 };
    if (this.player.triggerDash(vec.x, vec.y)) {
      soundEngine.playDash();
      const isFemale = this.player.character?.id === 'su_hanyue';
      soundEngine.playVoice(isFemale ? 'skill_dash_f' : 'skill_dash_m', 2, 2600);
      soundEngine.vibrate(15);
      this.spawnShockwave(this.player.x, this.player.y, 0x62e8dc, 1.15);
    }
  }

  private handlePlayerBurst(): void {
    if (!this.matchRunning || this.matchPaused || !this.player?.alive) return;
    if (this.player.triggerBurst()) {
      soundEngine.playSkillBurst();
      const isFemale = this.player.character?.id === 'su_hanyue';
      soundEngine.playVoice(isFemale ? 'skill_burst_f' : 'skill_burst_m', 3, 1200);
      soundEngine.vibrate([22, 20, 28]);
      this.cameras.main.shake(180, 0.006);
      this.spawnShockwave(this.player.x, this.player.y, 0xffd859, 2.4);
      // Emit radial sword-qi slash arcs
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        this.spawnSlashVfx(
          this.player.x + Math.cos(a) * 55,
          this.player.y + Math.sin(a) * 55,
          a,
          0xffd859
        );
      }
    }
  }

  private handlePlayerShield(): void {
    if (!this.matchRunning || this.matchPaused || !this.player?.alive) return;
    if (this.player.triggerShield()) {
      soundEngine.playShield();
      const isFemale = this.player.character?.id === 'su_hanyue';
      soundEngine.playVoice(isFemale ? 'skill_shield_f' : 'skill_shield_m', 3, 1400);
      soundEngine.vibrate(20);
      this.spawnShockwave(this.player.x, this.player.y, 0x7be8ff, 1.6);
    }
  }

  public update(_time: number, deltaMs: number): void {
    const dt = Math.min(0.05, deltaMs / 1000);
    this.centerBagua.rotation += dt * 0.05;
    this.stepAmbientPetals(dt);

    if (!this.matchRunning) {
      this.stepLobbyShowcase(dt);
      return;
    }

    if (this.matchPaused) {
      return;
    }

    this.elapsedSec += dt;
    this.perfMonitor.update(dt);

    // Dynamically adjust visual sword caps when quality tier shifts
    const playerCap = this.perfMonitor.getMaxVisualSwords(true);
    const aiCap = this.perfMonitor.getMaxVisualSwords(false);
    for (const c of this.cultivators) {
      c.setMaxVisualSwords(c.isPlayer ? playerCap : aiCap);
    }

    // 1. Update safe zone (Survival mode) or endless waves (Endless mode)
    if (this.mode === 'survival') {
      this.updateSafeZone(dt);
    } else {
      this.updateEndlessSpawns(dt);
    }

    // 2. Random world events (Sword Tomb, Spirit Chest, Immortal Sword)
    this.updateWorldEvents(dt);

    // 3. Rebuild loot spatial grid
    this.lootGrid.clear();
    for (let i = 0; i < this.groundSwords.length; i++) {
      if (this.groundSwords[i].active) {
        this.lootGrid.insert(this.groundSwords[i]);
      }
    }

    // 4. Player input & AI decisions
    if (this.player?.alive) {
      const vec = this.joystick?.getVector() ?? { x: 0, y: 0 };
      this.player.setMoveInput(vec.x, vec.y);
    }

    const aiCtx = {
      cultivators: this.cultivators,
      lootGrid: this.lootGrid,
      landmarks: this.landmarks,
      safeZoneX: this.safeZoneX,
      safeZoneY: this.safeZoneY,
      safeZoneRadius: this.safeZoneRadius,
      hasShrinkZone: GAME_MODES[this.mode].hasShrinkZone,
    };

    for (let i = 0; i < this.cultivators.length; i++) {
      const c = this.cultivators[i];
      if (!c.alive) continue;
      if (!c.isPlayer) {
        this.aiController.update(c, dt, aiCtx);
      }
      c.update(dt, this.mapRadius);

      // Apply safe zone storm damage outside shrinking circle
      if (this.mode === 'survival') {
        const dZone = Math.hypot(c.x - this.safeZoneX, c.y - this.safeZoneY);
        if (dZone > this.safeZoneRadius) {
          c.dangerDamageTick += dt;
          if (c.dangerDamageTick >= 0.45) {
            c.dangerDamageTick = 0;
            const stormDmg = 9 + this.zonePhase * 5;
            c.hp -= stormDmg;
            if (c.isPlayer) {
              this.spawnDamageText(c.x, c.y - 24, `-${stormDmg}`, '#ff5e78');
            }
            if (c.hp <= 0 && c.alive) {
              c.alive = false;
              this.handleCultivatorDeath(c, null);
            }
          }
        }
      }
    }

    // 5. Resolve sword-array combat across cultivator pairs
    const combatRes: CombatStepResult = { fx: [], kills: [] };
    for (let i = 0; i < this.cultivators.length; i++) {
      const a = this.cultivators[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.cultivators.length; j++) {
        const b = this.cultivators[j];
        if (!b.alive) continue;
        resolvePairCombat(a, b, combatRes);
      }
    }
    this.processCombatResults(combatRes);

    // 6. Update ground swords (homing devour arcs + magnet pickup)
    this.updateGroundSwords(dt);

    // 7. Update landmarks (contesting chests & sword tombs)
    this.updateLandmarks(dt);

    // 8. Respawn ambient wild swords steadily
    this.spawnLootTimer += dt;
    if (this.spawnLootTimer >= 0.5) {
      this.spawnLootTimer = 0;
      const desired = this.mode === 'survival' ? Math.max(85, Math.floor((this.safeZoneRadius / this.mapRadius) * 220)) : 220;
      if (this.groundSwords.length < desired) {
        for (let k = 0; k < 4; k++) this.spawnRandomGroundSword();
      }
    }

    // 9. Update VFX & camera zoom
    this.updateVfx(dt);
    this.updateCamera(dt);
    this.drawArenaBoundaries();
    this.drawOffscreenIndicators();

    // 10. Check survival victory
    if (this.mode === 'survival' && this.player?.alive) {
      const aliveCount = this.cultivators.filter((c) => c.alive).length;
      if (aliveCount <= 1) {
        this.finishMatch(true);
        return;
      }
    }

    // 11. Periodically emit HUD snapshot to DOM layer (~12 Hz)
    this.hudTimer += dt;
    if (this.hudTimer >= 0.085) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private processCombatResults(res: CombatStepResult): void {
    const pScale = this.perfMonitor.getParticleScale();
    const showDmg = saveManager.get().settings.showDamageNumbers;

    for (let i = 0; i < res.fx.length; i++) {
      const ev = res.fx[i];
      if (!this.isNearCamera(ev.x, ev.y, 120)) continue;

      if (ev.type === 'clash') {
        if (ev.involvesPlayer) soundEngine.playClash(1, ev.element);
        if (Math.random() <= pScale) {
          this.spawnSparkBurst(ev.x, ev.y, ev.color, Math.max(2, Math.round(4 * pScale)));
        }
      } else if (ev.type === 'shatter') {
        if (ev.involvesPlayer) soundEngine.playShatter();
        const qColor = ev.quality !== undefined ? getQuality(ev.quality).colorInt : 0xffffff;
        this.spawnSparkBurst(ev.x, ev.y, qColor, Math.max(3, Math.round(7 * pScale)));
      } else if (ev.type === 'thunder' && ev.x2 !== undefined && ev.y2 !== undefined) {
        this.spawnLightningArc(ev.x, ev.y, ev.x2, ev.y2);
      } else if (ev.type === 'bodyHit') {
        if (ev.involvesPlayer) {
          soundEngine.playClash(1.4);
          this.cameras.main.shake(80, 0.003);
        }
        if (showDmg && ev.damage && ev.involvesPlayer) {
          this.spawnDamageText(ev.x, ev.y - 16, `-${ev.damage}`, ev.color === 0xff4d6d ? '#ff627d' : '#ffe07d');
        }
      }
    }

    for (const { killer, victim } of res.kills) {
      const kEnt = this.cultivators.find((c) => c.id === killer.id) ?? null;
      const vEnt = this.cultivators.find((c) => c.id === victim.id);
      if (vEnt) {
        this.handleCultivatorDeath(vEnt, kEnt);
      }
    }
  }

  private handleCultivatorDeath(victim: CultivatorEntity, killer: CultivatorEntity | null): void {
    // Dramatic burst of victim's swords outward, magnetically curving into the killer!
    const dropBonusRate = killer ? killer.devourBonusRate : 1;
    const swords = victim.formation.swords;
    const dropCount = Math.min(48, Math.max(4, Math.round((swords.length + (victim.isBoss ? 14 : 3)) * dropBonusRate)));

    for (let i = 0; i < dropCount; i++) {
      const src = swords[i % Math.max(1, swords.length)];
      const q: QualityTier = src
        ? src.quality
        : rollQualityTier(victim.isBoss ? 1.8 : 0.4, victim.isBoss ? 3 : 0, victim.isBoss ? 6 : 4);
      const el: SwordElement = src ? src.element : rollSwordElement(0.2);

      const angle = (i / dropCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const speed = 150 + Math.random() * 210;
      const shouldAutoHome = killer !== null && killer.alive && i < Math.ceil(dropCount * 0.72);
      this.spawnRandomGroundSword(
        victim.x,
        victim.y,
        q,
        el,
        true,
        shouldAutoHome ? killer.id : null,
        { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed }
      );
    }

    this.spawnShockwave(victim.x, victim.y, victim.isBoss ? 0xff4d6d : 0xffd859, victim.isBoss ? 3.2 : 2.1);
    this.spawnSparkBurst(victim.x, victim.y, 0xffd859, 16);

    if (killer && killer.alive) {
      killer.onKillEnemy();
      if (killer.isPlayer) {
        soundEngine.playKillDevour();
        if (victim.isBoss) {
          soundEngine.playVoice('kill_boss', 5, 0);
        } else if (killer.kills >= 5) {
          soundEngine.playVoice('kill_5', 4, 1400);
        } else if (killer.kills >= 3) {
          soundEngine.playVoice('kill_3', 4, 1400);
        } else if (killer.kills === 2) {
          soundEngine.playVoice('kill_2', 3, 1400);
        } else {
          soundEngine.playVoice('kill_1', 3, 1400);
        }
        soundEngine.vibrate([25, 25, 45]);
        this.cameras.main.shake(220, 0.008);
        gameBridge.emit('toast', {
          text: victim.isBoss ? `斩杀剑尊 · ${victim.name}！` : `斩杀 ${victim.name}`,
          subtext: `万剑归宗 · 吞噬 ${dropCount} 剑`,
          accent: victim.isBoss ? '#ff4d6d' : '#ffd859',
        });
      }
    }

    this.aiController.remove(victim.id);
    victim.destroy();

    if (victim.isPlayer) {
      this.finishMatch(false, killer?.name ?? '天劫煞气');
    }
  }

  private updateGroundSwords(dt: number): void {
    const aliveCultivators = this.cultivators.filter((c) => c.alive);

    for (let i = this.groundSwords.length - 1; i >= 0; i--) {
      const loot = this.groundSwords[i];
      if (!loot.active) continue;

      loot.bobPhase += dt * 3.2;

      // Initial explosion velocity decays smoothly
      if (Math.abs(loot.vx) > 2 || Math.abs(loot.vy) > 2) {
        loot.x += loot.vx * dt;
        loot.y += loot.vy * dt;
        loot.vx *= Math.pow(0.06, dt);
        loot.vy *= Math.pow(0.06, dt);
      }

      // Check homing toward killer or nearest magnetizing cultivator
      let collector: CultivatorEntity | null = null;
      if (loot.homingTargetId) {
        if (loot.homingDelay > 0) {
          loot.homingDelay -= dt;
        } else {
          const target = aliveCultivators.find((c) => c.id === loot.homingTargetId);
          if (target) {
            collector = target;
          } else {
            loot.homingTargetId = null;
          }
        }
      }

      if (!collector) {
        let bestDist = Infinity;
        for (let k = 0; k < aliveCultivators.length; k++) {
          const c = aliveCultivators[k];
          const magnetR = c.effectiveMagnetRadius;
          const d = Math.hypot(c.x - loot.x, c.y - loot.y);
          if (d < magnetR && d < bestDist) {
            bestDist = d;
            collector = c;
          }
        }
      }

      if (collector) {
        const dx = collector.x - loot.x;
        const dy = collector.y - loot.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        const pullSpeed = loot.homingTargetId ? 680 : 460;
        loot.x += (dx / d) * pullSpeed * dt;
        loot.y += (dy / d) * pullSpeed * dt;
        loot.sprite.rotation = Math.atan2(dy, dx) + Math.PI / 2;

        if (d < 34) {
          // Absorb sword into cultivator's formation!
          const { synthesized, realmUp } = collector.addSword(loot.quality, loot.element, loot.stack);
          collector.swordsDevoured += loot.stack;

          if (collector.isPlayer) {
            saveManager.recordDiscovery(loot.quality, loot.element);
            soundEngine.playPickup(loot.quality);
            if (synthesized.length > 0) {
              const highest = synthesized[synthesized.length - 1];
              const qCfg = getQuality(highest.toTier);
              saveManager.recordDiscovery(highest.toTier, highest.element);
              soundEngine.playSynthesis();
              if (highest.toTier >= 3) {
                soundEngine.playVoice('synth_high', 3, 3200);
              }
              this.spawnShockwave(collector.x, collector.y, qCfg.colorInt, 1.6);
              gameBridge.emit('toast', {
                text: `剑意凝练 · 晋升${qCfg.name}飞剑！`,
                accent: qCfg.colorHex,
              });
            }
            if (realmUp !== null) {
              this.triggerPlayerBreakthrough(realmUp);
            }
          }

          loot.active = false;
          loot.sprite.destroy();
          loot.glowSprite?.destroy();
          this.groundSwords.splice(i, 1);
          continue;
        }
      } else {
        loot.sprite.rotation += dt * 0.7;
      }

      const bobY = Math.sin(loot.bobPhase) * 3;
      loot.sprite.setPosition(loot.x, loot.y + bobY);
      if (loot.glowSprite) {
        loot.glowSprite.setPosition(loot.x, loot.y + bobY);
        loot.glowSprite.setAlpha(0.4 + Math.sin(loot.bobPhase * 1.4) * 0.22);
      }
    }
  }

  private triggerPlayerBreakthrough(realmIndex: number): void {
    if (!this.player) return;
    const realm = REALMS[realmIndex];
    if (!realm) return;

    soundEngine.playBreakthrough();
    soundEngine.playVoice('breakthrough', 5, 0);
    soundEngine.vibrate([30, 30, 60]);
    this.cameras.main.shake(260, 0.009);
    this.spawnShockwave(this.player.x, this.player.y, realm.colorInt, 3.0);
    this.spawnShockwave(this.player.x, this.player.y, 0xffffff, 2.1);

    if (realm.triggersTalent) {
      const choices = rollTalentChoices(this.player.talentStacks, 3, realmIndex);
      if (choices.length > 0) {
        this.waitingForTalent = true;
        this.matchPaused = true;
        this.joystick?.reset();
        gameBridge.emit('breakthrough', {
          realmName: realm.name,
          realmTitle: realm.title,
          realmColor: realm.colorHex,
          choices,
        });
        return;
      }
    }

    gameBridge.emit('toast', {
      text: `境界突破 · ${realm.name}！`,
      subtext: realm.title,
      accent: realm.colorHex,
    });
  }

  private updateSafeZone(dt: number): void {
    if (this.safeZoneShrinking) {
      const shrinkSpeed = 24 + this.zonePhase * 5;
      this.safeZoneRadius = Math.max(this.targetZoneRadius, this.safeZoneRadius - shrinkSpeed * dt);
      if (this.safeZoneRadius <= this.targetZoneRadius + 1) {
        this.safeZoneShrinking = false;
        this.zonePhaseTimer = 22;
      }
    } else {
      this.zonePhaseTimer -= dt;
      if (this.zonePhaseTimer <= 0 && this.zonePhase < 5) {
        this.zonePhase += 1;
        this.safeZoneShrinking = true;
        const ratios = [0.74, 0.54, 0.36, 0.2, 0.08];
        this.targetZoneRadius = this.mapRadius * (ratios[this.zonePhase - 1] ?? 0.08);
        soundEngine.playEventHorn();
        soundEngine.playVoice('zone_shrink', 4, 2000);
        this.setEventBanner(
          `第 ${this.zonePhase} 重天劫缩圈`,
          '安全剑域正在收缩，请速向中心靠拢！',
          '#ff5e78',
          6
        );
      }
    }
  }

  private updateEndlessSpawns(dt: number): void {
    this.endlessWaveTimer -= dt;
    if (this.endlessWaveTimer <= 0) {
      this.endlessWaveTimer = 9;
      const aliveAi = this.cultivators.filter((c) => c.alive && !c.isPlayer).length;
      const desired = GAME_MODES.endless.aiCount;
      const scaleLv = Math.min(6, Math.floor(this.elapsedSec / 40));
      const toSpawn = Math.min(3, desired - aliveAi);
      for (let i = 0; i < toSpawn; i++) {
        const name = AI_CULTIVATOR_NAMES[Math.floor(Math.random() * AI_CULTIVATOR_NAMES.length)];
        this.spawnAICultivator(name, scaleLv, false);
      }
    }

    this.endlessBossTimer -= dt;
    if (this.endlessBossTimer <= 0) {
      this.endlessBossTimer = 55;
      const scaleLv = Math.min(6, 1 + Math.floor(this.elapsedSec / 45));
      const bossNames = ['太虚剑尊', '血煞剑皇', '九霄雷帝', '幽冥剑圣'];
      const name = bossNames[Math.floor(Math.random() * bossNames.length)];
      this.spawnAICultivator(name, scaleLv, true);
      soundEngine.playEventHorn();
      soundEngine.playVoice('event_boss', 4, 1500);
      this.setEventBanner(`强敌降临 · ${name}`, '击败剑尊可吞噬海量高阶仙剑！', '#ff4d6d', 7);
    }
  }

  private updateWorldEvents(dt: number): void {
    if (this.activeEventBanner) {
      this.activeEventBanner.ttl -= dt;
      if (this.activeEventBanner.ttl <= 0) {
        this.activeEventBanner = null;
      }
    }

    this.worldEventTimer -= dt;
    if (this.worldEventTimer > 0) return;
    this.worldEventTimer = 26 + Math.random() * 10;

    if (this.landmarks.length >= 2) return;

    const roll = Math.random();
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.random() * Math.max(220, this.safeZoneRadius * 0.65);
    const ex = this.safeZoneX + Math.cos(angle) * dist;
    const ey = this.safeZoneY + Math.sin(angle) * dist;

    if (roll < 0.45) {
      // Spawn Spirit Chest
      const sprite = this.add.image(ex, ey, 'landmark_chest').setDepth(7).setScale(0.9);
      const label = this.add
        .text(ex, ey - 42, '秘境神匣', {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffd859',
          stroke: '#08121a',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(20);
      this.landmarks.push({
        id: this.nextLandmarkId++,
        kind: 'chest',
        x: ex,
        y: ey,
        active: true,
        hp: 100,
        maxHp: 100,
        ttl: 45,
        sprite,
        label,
      });
      soundEngine.playEventHorn();
      soundEngine.playVoice('event_chest', 3, 2500);
      this.setEventBanner('秘境神匣降临', '触碰开启即可爆出大量高阶飞剑！', '#ffd859', 6);
    } else if (roll < 0.8) {
      // Spawn Ancient Sword Tomb
      const sprite = this.add.image(ex, ey, 'landmark_tomb').setDepth(5).setScale(1.0);
      const label = this.add
        .text(ex, ey - 56, '上古剑冢', {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#5ee8dc',
          stroke: '#08121a',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(20);
      this.landmarks.push({
        id: this.nextLandmarkId++,
        kind: 'tomb',
        x: ex,
        y: ey,
        active: true,
        hp: 100,
        maxHp: 100,
        ttl: 38,
        sprite,
        label,
      });
      soundEngine.playEventHorn();
      soundEngine.playVoice('event_tomb', 3, 2500);
      this.setEventBanner('上古剑冢现世', '靠近剑冢将持续喷涌灵剑与属性神剑！', '#5ee8dc', 6);
    } else {
      // Rare Immortal/Divine sword drop
      const tier: QualityTier = this.elapsedSec > 95 && Math.random() < 0.35 ? 6 : 5;
      const el = rollSwordElement(0.65);
      this.spawnRandomGroundSword(ex, ey, tier, el, true);
      this.spawnShockwave(ex, ey, getQuality(tier).colorInt, 2.5);
      soundEngine.playEventHorn();
      soundEngine.playVoice('event_divine', 4, 2000);
      this.setEventBanner(
        `${getQuality(tier).name}飞剑现世！`,
        '稀有神兵已降落八荒，速去争夺！',
        getQuality(tier).colorHex,
        6
      );
    }
  }

  private updateLandmarks(dt: number): void {
    for (let i = this.landmarks.length - 1; i >= 0; i--) {
      const lm = this.landmarks[i];
      lm.ttl -= dt;
      lm.sprite.rotation += dt * (lm.kind === 'tomb' ? 0.3 : 0);

      let expired = lm.ttl <= 0;

      for (const c of this.cultivators) {
        if (!c.alive) continue;
        const d = Math.hypot(c.x - lm.x, c.y - lm.y);
        if (lm.kind === 'chest' && d < c.formation.outerRadius + 32) {
          // Burst open chest!
          const count = 9;
          for (let k = 0; k < count; k++) {
            const a = (k / count) * Math.PI * 2;
            const q = rollQualityTier(1.8, 2, this.elapsedSec > 85 ? 6 : 5);
            const el = rollSwordElement(0.55);
            this.spawnRandomGroundSword(lm.x, lm.y, q, el, true, c.id, {
              vx: Math.cos(a) * (170 + Math.random() * 90),
              vy: Math.sin(a) * (170 + Math.random() * 90),
            });
          }
          this.spawnShockwave(lm.x, lm.y, 0xffd859, 2.3);
          if (c.isPlayer) {
            soundEngine.playChestOpen();
            gameBridge.emit('toast', { text: '开启秘境神匣 · 获得高阶神兵！', accent: '#ffd859' });
          }
          expired = true;
          break;
        } else if (lm.kind === 'tomb' && d < 220) {
          // Tomb periodically spits swords while contested
          lm.hp -= dt * 28;
          if (lm.hp <= 0) {
            lm.hp = 35;
            const a = Math.random() * Math.PI * 2;
            const q = rollQualityTier(1.1, 1, 5);
            const el = rollSwordElement(0.45);
            this.spawnRandomGroundSword(lm.x, lm.y, q, el, true, null, {
              vx: Math.cos(a) * 160,
              vy: Math.sin(a) * 160,
            });
          }
        }
      }

      if (expired) {
        lm.active = false;
        lm.sprite.destroy();
        lm.label.destroy();
        this.landmarks.splice(i, 1);
      }
    }
  }

  private setEventBanner(title: string, subtitle: string, color: string, ttl: number): void {
    this.activeEventBanner = { title, subtitle, color, ttl };
  }

  private updateCamera(dt: number): void {
    if (!this.player?.alive) return;
    const cam = this.cameras.main;
    // Smooth follow
    const nextX = Phaser.Math.Linear(cam.scrollX + cam.width / 2, this.player.x, Math.min(1, dt * 8));
    const nextY = Phaser.Math.Linear(cam.scrollY + cam.height / 2, this.player.y, Math.min(1, dt * 8));
    cam.centerOn(nextX, nextY);

    // Dynamic zoom-out as player's sword formation expands so massive rings feel glorious!
    const baseScale = Math.min(cam.width / 410, 1.05);
    const radiusFactor = Math.max(0.56, 1 - Math.max(0, this.player.formation.outerRadius - 85) / 480);
    const targetZoom = Math.max(0.48, Math.min(1.02, baseScale * radiusFactor));
    cam.setZoom(Phaser.Math.Linear(cam.zoom, targetZoom, dt * 2.2));
  }

  private drawArenaBoundaries(): void {
    const g = this.arenaOverlay;
    g.clear();

    // Outer Wulin boundary fence ring in warm carved gold-jade
    g.lineStyle(8, 0x265433, 0.55);
    g.strokeCircle(0, 0, this.mapRadius + 4);
    g.lineStyle(4, 0xf2cf72, 0.72);
    g.strokeCircle(0, 0, this.mapRadius);

    // Subtle concentric arena distance rings
    g.lineStyle(2, 0xf5ecd2, 0.18);
    g.strokeCircle(0, 0, this.mapRadius * 0.65);
    g.strokeCircle(0, 0, this.mapRadius * 0.34);

    // Safe zone boundary (Battle Royale mode) — super vivid crimson on green grass
    if (this.mode === 'survival') {
      const pulse = 0.75 + Math.sin(this.elapsedSec * 4) * 0.22;
      g.lineStyle(7, 0xff2e55, pulse);
      g.strokeCircle(this.safeZoneX, this.safeZoneY, this.safeZoneRadius);
      g.lineStyle(22, 0xb8183b, 0.18);
      g.strokeCircle(this.safeZoneX, this.safeZoneY, this.safeZoneRadius + 12);
    }
  }

  private drawOffscreenIndicators(): void {
    const g = this.edgeIndicators;
    g.clear();
    if (!this.player?.alive) return;

    const cam = this.cameras.main;
    const hw = cam.width / 2;
    const hh = cam.height / 2;
    const padX = hw - 28;
    const padY = hh - 92;

    const drawArrow = (wx: number, wy: number, color: number, size: number) => {
      const dx = wx - this.player!.x;
      const dy = wy - this.player!.y;
      const worldHalfW = (cam.width / cam.zoom) * 0.46;
      const worldHalfH = (cam.height / cam.zoom) * 0.44;
      if (Math.abs(dx) < worldHalfW && Math.abs(dy) < worldHalfH) return;

      const angle = Math.atan2(dy, dx);
      const sx = hw + Math.cos(angle) * Math.min(padX, Math.abs(padX));
      const sy = hh + Math.sin(angle) * Math.min(padY, Math.abs(padY));

      g.fillStyle(color, 0.9);
      g.fillTriangle(
        sx + Math.cos(angle) * size,
        sy + Math.sin(angle) * size,
        sx + Math.cos(angle + 2.4) * size * 0.72,
        sy + Math.sin(angle + 2.4) * size * 0.72,
        sx + Math.cos(angle - 2.4) * size * 0.72,
        sy + Math.sin(angle - 2.4) * size * 0.72
      );
    };

    // Point toward landmarks
    for (const lm of this.landmarks) {
      if (lm.active) {
        drawArrow(lm.x, lm.y, lm.kind === 'chest' ? 0xffd859 : 0x5ee8dc, 10);
      }
    }

    // Point toward Bosses or last remaining rivals in survival
    const aliveEnemies = this.cultivators.filter((c) => c.alive && !c.isPlayer);
    for (const enemy of aliveEnemies) {
      if (enemy.isBoss || (this.mode === 'survival' && aliveEnemies.length <= 4)) {
        drawArrow(enemy.x, enemy.y, enemy.isBoss ? 0xff4d6d : 0xff9e3d, enemy.isBoss ? 12 : 9);
      }
    }
  }

  private spawnSparkBurst(x: number, y: number, color: number, count: number): void {
    if (this.vfxList.length > 130) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 160;
      const img = this.add
        .image(x, y, 'vfx_spark')
        .setDepth(24)
        .setTint(color)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.vfxList.push({
        sprite: img,
        life: 0,
        maxLife: 0.24 + Math.random() * 0.18,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        scaleFrom: 0.55 + Math.random() * 0.45,
        scaleTo: 0.05,
        fade: true,
      });
    }
  }

  private spawnSlashVfx(x: number, y: number, angle: number, color: number): void {
    const img = this.add
      .image(x, y, 'vfx_slash')
      .setDepth(23)
      .setRotation(angle + Math.PI / 2)
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.vfxList.push({
      sprite: img,
      life: 0,
      maxLife: 0.34,
      vx: Math.cos(angle) * 280,
      vy: Math.sin(angle) * 280,
      scaleFrom: 0.9,
      scaleTo: 1.8,
      fade: true,
    });
  }

  private spawnShockwave(x: number, y: number, color: number, scaleTo: number): void {
    const img = this.add
      .image(x, y, 'vfx_ring')
      .setDepth(22)
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.vfxList.push({
      sprite: img,
      life: 0,
      maxLife: 0.45,
      vx: 0,
      vy: 0,
      scaleFrom: 0.25,
      scaleTo,
      fade: true,
    });
  }

  private spawnLightningArc(x1: number, y1: number, x2: number, y2: number): void {
    if (this.vfxList.length > 130) return;
    const gfx = this.add.graphics().setDepth(25);
    const midX = (x1 + x2) / 2 + (Math.random() - 0.5) * 26;
    const midY = (y1 + y2) / 2 + (Math.random() - 0.5) * 26;
    gfx.lineStyle(3, 0x7cc6ff, 0.95);
    gfx.beginPath();
    gfx.moveTo(x1, y1);
    gfx.lineTo(midX, midY);
    gfx.lineTo(x2, y2);
    gfx.strokePath();
    gfx.lineStyle(1.2, 0xffffff, 1);
    gfx.strokePath();

    this.vfxList.push({
      sprite: gfx,
      life: 0,
      maxLife: 0.14,
      vx: 0,
      vy: 0,
      scaleFrom: 1,
      scaleTo: 1,
      fade: true,
    });
  }

  private spawnDamageText(x: number, y: number, text: string, color: string): void {
    if (this.vfxList.length > 120) return;
    const t = this.add
      .text(x, y, text, {
        fontFamily: '"PingFang SC", sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color,
        stroke: '#071018',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(30);

    this.vfxList.push({
      sprite: t,
      life: 0,
      maxLife: 0.62,
      vx: (Math.random() - 0.5) * 24,
      vy: -52,
      scaleFrom: 1.05,
      scaleTo: 0.85,
      fade: true,
    });
  }

  private updateVfx(dt: number): void {
    for (let i = this.vfxList.length - 1; i >= 0; i--) {
      const fx = this.vfxList[i];
      fx.life += dt;
      if (fx.life >= fx.maxLife) {
        fx.sprite.destroy();
        this.vfxList.splice(i, 1);
        continue;
      }
      const t = fx.life / fx.maxLife;
      if (fx.sprite instanceof Phaser.GameObjects.Image || fx.sprite instanceof Phaser.GameObjects.Text) {
        fx.sprite.x += fx.vx * dt;
        fx.sprite.y += fx.vy * dt;
        fx.sprite.setScale(Phaser.Math.Linear(fx.scaleFrom, fx.scaleTo, t));
      }
      if (fx.fade) {
        fx.sprite.setAlpha(1 - t);
      }
    }
  }

  private isNearCamera(x: number, y: number, margin: number): boolean {
    const view = this.cameras.main.worldView;
    return (
      x >= view.left - margin &&
      x <= view.right + margin &&
      y >= view.top - margin &&
      y <= view.bottom + margin
    );
  }

  private emitHud(): void {
    if (!this.player) return;

    const alive = this.cultivators.filter((c) => c.alive);
    const ranked = [...alive].sort((a, b) => b.formation.totalPower - a.formation.totalPower);
    const rank = Math.max(1, ranked.findIndex((c) => c.id === this.player!.id) + 1);
    const realm = REALMS[this.player.realmIndex] ?? REALMS[0];

    const dZone = Math.hypot(this.player.x - this.safeZoneX, this.player.y - this.safeZoneY);
    const inDangerZone = this.mode === 'survival' && dZone > this.safeZoneRadius;

    const dashTotal = Math.max(1.4, this.player.dashBaseCd * this.player.dashCdMult);
    const burstTotal = this.player.burstBaseCd * (this.player.character?.burstCooldownMult ?? 1);
    const shieldTotal = this.player.shieldBaseCd * this.player.guardCdMult;

    const snapshot: HudSnapshot = {
      mode: this.mode,
      power: this.player.formation.totalPower,
      swordCount: this.player.formation.totalLogicalSwords,
      visualSwordCount: this.player.formation.swords.length,
      hp: Math.max(0, Math.ceil(this.player.hp)),
      maxHp: Math.ceil(this.player.maxHp),
      realmName: realm.name,
      realmIndex: realm.index,
      realmColor: realm.colorHex,
      nextRealmProgress: getNextRealmProgress(this.player.formation.totalPower, realm.index),
      aliveCount: alive.length,
      totalCount: this.totalInitialCount,
      rank,
      kills: this.player.kills,
      elapsedSec: Math.floor(this.elapsedSec),
      remainingSec: this.mode === 'survival' ? Math.max(0, Math.ceil(300 - this.elapsedSec)) : null,
      safeZoneShrinking: this.safeZoneShrinking,
      inDangerZone,
      dashCdRatio: this.player.dashCd / dashTotal,
      burstCdRatio: this.player.burstCd / burstTotal,
      burstActive: this.player.burstActive,
      shieldActive: this.player.shieldActive,
      shieldCdRatio: this.player.shieldCd / shieldTotal,
      fps: this.perfMonitor.getAverageFps(),
      qualityLevel: this.perfMonitor.getQuality(),
      leaderboard: ranked.slice(0, 4).map((c) => ({
        id: c.id,
        name: c.name,
        power: c.formation.totalPower,
        isPlayer: c.isPlayer,
        realmShort: (REALMS[c.realmIndex] ?? REALMS[0]).name.slice(0, 2),
      })),
      activeEventBanner: this.activeEventBanner
        ? {
            title: this.activeEventBanner.title,
            subtitle: this.activeEventBanner.subtitle,
            color: this.activeEventBanner.color,
          }
        : null,
      topQualityTier: this.player.formation.highestTier,
      talentsCount: Object.values(this.player.talentStacks).reduce((a, b) => a + b, 0),
    };

    gameBridge.emit('hud', snapshot);
  }

  private finishMatch(victory: boolean, killerName?: string): void {
    if (!this.matchRunning || !this.player) return;
    this.matchRunning = false;
    this.matchPaused = false;
    this.waitingForTalent = false;
    this.joystick?.setEnabled(false);

    const alive = this.cultivators.filter((c) => c.alive);
    const finalRank = victory ? 1 : Math.max(2, alive.length + 1);
    const realm = REALMS[this.player.realmIndex] ?? REALMS[0];

    const { earnedStones, newAchievements } = saveManager.recordMatchResult({
      mode: this.mode,
      victory,
      rank: finalRank,
      peakPower: Math.max(this.player.peakPower, this.player.formation.totalPower),
      kills: this.player.kills,
      swordsDevoured: this.player.swordsDevoured,
      survivalSec: this.elapsedSec,
      realmIndex: this.player.realmIndex,
    });

    soundEngine.setBgm('lobby');
    if (victory) {
      soundEngine.playVictory();
      soundEngine.playVoice('victory', 5, 0);
    } else {
      soundEngine.playDefeat();
      soundEngine.playVoice('defeat', 5, 0);
    }

    const summary: MatchSummary = {
      mode: this.mode,
      victory,
      rank: finalRank,
      totalCount: this.totalInitialCount,
      power: this.player.formation.totalPower,
      peakPower: Math.max(this.player.peakPower, this.player.formation.totalPower),
      kills: this.player.kills,
      swordsDevoured: this.player.swordsDevoured,
      peakSwords: this.player.peakSwords,
      survivalSec: Math.round(this.elapsedSec),
      realmIndex: this.player.realmIndex,
      realmName: realm.name,
      earnedStones,
      newAchievements,
      characterName: this.player.name,
      killerName,
    };

    gameBridge.emit('matchEnd', summary);
  }
}
