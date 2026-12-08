import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import { BEASTS, computeWorkforceBattleBonuses, rollWildBeastId } from '../config/beasts';
import { getCharacterById } from '../config/characters';
import { computeCodexSummary } from '../config/codex';
import { AI_CULTIVATOR_NAMES, AI_PERSONALITIES, DIFFICULTIES, GAME_MODES } from '../config/meta';
import { getQuality, rollQualityTier } from '../config/qualities';
import { evaluateRank } from '../config/ranks';
import { getNextRealmProgress, REALMS } from '../config/realms';
import { MERCHANT_REROLL_COST, RELICS, rollMerchantOffers } from '../config/relics';
import { evaluateTalentSynergyHint, SYNERGIES, type ActiveSynergy } from '../config/synergies';
import { rollSwordElement } from '../config/swordTypes';
import { rollTalentChoices, TALENTS } from '../config/talents';
import { getBeastTextureKey, getCultivatorTextureKey, getSwordTextureKey, TextureBakery } from '../graphics/TextureBakery';
import { cloudSaveService } from '../storage/CloudSaveService';
import { saveManager } from '../storage/SaveManager';
import type {
  ArtifactId,
  BeastId,
  DifficultyId,
  GameModeId,
  HudSnapshot,
  MatchSummary,
  MerchantOffer,
  QualityTier,
  RelicId,
  SwordElement,
} from '../types';
import { AIController, type GroundLootView } from './AIController';
import { resolvePairCombat, type CombatStepResult } from './CombatResolver';
import { CultivatorEntity } from './CultivatorEntity';
import { gameBridge, type BreakthroughChoiceHint, type StartMatchPayload } from './GameBridge';
import { PerfMonitor } from './PerfMonitor';
import { RENDER_DPR } from './renderScale';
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
  kind: 'tomb' | 'chest' | 'relic' | 'merchant';
  x: number;
  y: number;
  active: boolean;
  hp: number;
  maxHp: number;
  ttl: number;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
}

interface WildBeastEntity {
  id: number;
  beastId: BeastId;
  shiny: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  wanderTimer: number;
  capturing: boolean;
  sprite: Phaser.GameObjects.Image;
  hpGfx: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  shinyRing?: Phaser.GameObjects.Arc;
}

interface CompanionBeast {
  beastId: BeastId;
  shiny: boolean;
  stars: number;
  x: number;
  y: number;
  cd: number;
  lungeTimer: number;
  orbitOff: number;
  sprite: Phaser.GameObjects.Image;
  shinyRing?: Phaser.GameObjects.Arc;
}

interface FireZone {
  x: number;
  y: number;
  radius: number;
  ownerId: string;
  ttl: number;
  maxTtl: number;
  tick: number;
  sprite: Phaser.GameObjects.Arc;
}

interface BossTelegraph {
  kind: 'circle' | 'line';
  bossId: string;
  x: number;
  y: number;
  radius: number;
  angle: number;
  length: number;
  width: number;
  ttl: number;
  maxTtl: number;
  damage: number;
  gfx: Phaser.GameObjects.Graphics;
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

interface HealingSpring {
  x: number;
  y: number;
  radius: number;
  aura: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
}

interface WindPad {
  x: number;
  y: number;
  radius: number;
  cooldown: number;
  sprite: Phaser.GameObjects.Image;
}

interface SwordProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ownerId: string;
  damage: number;
  ttl: number;
  hitIds: Set<string>;
  sprite: Phaser.GameObjects.Image;
}

interface SwordRainDrop {
  x: number;
  y: number;
  ttl: number;
  maxTtl: number;
  ring: Phaser.GameObjects.Image;
}

export class BattleScene extends Phaser.Scene {
  private mode: GameModeId = 'survival';
  private difficulty: DifficultyId = 'normal';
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
  private projectiles: SwordProjectile[] = [];
  private rainDrops: SwordRainDrop[] = [];
  private fireZones: FireZone[] = [];
  private bossTelegraphs: BossTelegraph[] = [];
  private bossSkillCooldowns = new Map<string, number>();
  private bossSkillToggle = new Map<string, number>();
  private swordRainTimer = 0;
  private swordRainTick = 0;
  private crimsonBurnTick = 0;
  private awakenThunderTick = 0;
  private awakenIceTick = 0;
  private awakenFireDropTick = 0;
  private awakenHeavyTick = 0;
  private survivalBossSpawned = false;
  private relicSpawnedThisMatch = false;
  private relicBonusStones = 0;
  private finalShowdownActive = false;

  // Palworld-style Spirit Beasts & Roguelike Merchant/Relics state
  private wildBeasts: WildBeastEntity[] = [];
  private squadBeasts: CompanionBeast[] = [];
  private capturedThisMatch: Array<{ id: BeastId; name: string; shiny: boolean }> = [];
  private wildBeastSpawnTimer = 4;
  private nextWildBeastId = 1;

  private soulCoins = 0;
  private ownedRelics: RelicId[] = [];
  private phoenixUsed = false;
  private waitingForMerchant = false;
  private currentMerchantOffers: MerchantOffer[] = [];
  private pendingMerchantBreakthrough: number | null = null;
  private merchantSpawnTimer = 24;
  private equippedArtifactLevels: Partial<Record<ArtifactId, number>> = {};
  private artifactSheathTimer = 0;
  private artifactSoulBellCd = 0;
  private wanjianBeastFrenzyTimer = 0;
  private matchChestsOpened = 0;
  private matchMerchantBuys = 0;
  private matchPerfectDodges = 0;
  private matchCritHits = 0;
  private matchMaxStreak = 0;
  private breakthroughRealmIndex = 0;
  private breakthroughRerollsLeft = 0;
  private lastBreakthroughIds: string[] = [];
  private aiController = new AIController();
  private perfMonitor = new PerfMonitor();
  private lootGrid = new SpatialGrid<GroundSword>(180);
  private joystick: VirtualJoystick | null = null;

  // World visuals & tactical map hotspots
  private biomeFloor!: Phaser.GameObjects.Graphics;
  private arenaOverlay!: Phaser.GameObjects.Graphics;
  private centerBagua!: Phaser.GameObjects.Image;
  private plazaLabel!: Phaser.GameObjects.Text;
  private healingSprings: HealingSpring[] = [];
  private windPads: WindPad[] = [];
  private plazaActive = false;
  private plazaTimer = 15;
  private plazaSpawnTick = 0;
  private hotspotAnimTime = 0;
  private edgeIndicators!: Phaser.GameObjects.Graphics;
  private indicatorLabels: Array<{
    mainText: Phaser.GameObjects.Text;
    distText: Phaser.GameObjects.Text;
    lastLabel: string;
    lastColor: string;
    lastDist: string;
  }> = [];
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
  private cloudShadows: Array<{
    sprite: Phaser.GameObjects.Image;
    vx: number;
    vy: number;
  }> = [];
  private hitstopTimer = 0;
  private victoryCinematicTimer = 0;
  private killStreak = 0;
  private killStreakTimer = 0;

  // Live lobby showcase visuals
  private lobbyBody: Phaser.GameObjects.Image | null = null;
  private lobbyAura: Phaser.GameObjects.Image | null = null;
  private lobbyVortex: Phaser.GameObjects.Image | null = null;
  private lobbyBeast: Phaser.GameObjects.Image | null = null;
  private lobbyBeastRing: Phaser.GameObjects.Arc | null = null;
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
  private endlessTribulationWave = 1;
  private dualElementBurnCd = 0;
  private activeEventBanner: { title: string; subtitle: string; color: string; ttl: number } | null = null;
  private unsubscribers: Array<() => void> = [];
  private totalInitialCount = 16;
  private playerHeadingAngle = -Math.PI / 2;

  constructor() {
    super('BattleScene');
  }

  public preload(): void {
    this.load.on('loaderror', () => {
      // Gracefully fall back to procedural TextureBakery art if any sprite fails to load
    });

    const charSprites = [
      'lin_qingxuan',
      'su_hanyue',
      'lei_zhenzi',
      'chi_yuan',
      'bai_wuxia',
      'mo_yuan',
      'boss',
      'ai_0',
      'ai_1',
      'ai_2',
      'ai_3',
    ];
    for (const id of charSprites) {
      this.load.image(`raw_char_${id}`, `./assets/sprites/char_${id}.webp`);
    }

    const weaponSprites = ['standard', 'saber', 'heavy', 'ice', 'fire', 'thunder', 'vampire'];
    for (const el of weaponSprites) {
      this.load.image(`raw_weapon_${el}`, `./assets/sprites/weapon_${el}.webp`);
    }

    const beastSprites = [
      'frost_fox',
      'thunder_bird',
      'flame_qilin',
      'jade_turtle',
      'blood_bat',
      'jade_deer',
      'iron_tiger',
      'celestial_dragon',
    ];
    for (const bid of beastSprites) {
      this.load.image(`raw_beast_${bid}`, `./assets/sprites/beast_${bid}.webp`);
    }

    const propSprites = ['merchant', 'chest', 'tomb', 'gourd', 'bamboo', 'peach', 'maple', 'rock', 'banner'];
    for (const pid of propSprites) {
      this.load.image(`raw_prop_${pid}`, `./assets/sprites/prop_${pid}.webp`);
    }
  }

  public create(): void {
    TextureBakery.bakeAll(this);

    // Rich sunlit emerald Wulin grass background
    this.add
      .tileSprite(0, 0, 5600, 5600, 'arena_tile')
      .setDepth(0)
      .setOrigin(0.5);

    // Subtle 4-quadrant Wulin biome terrain washes & cardinal stone paths
    this.biomeFloor = this.add.graphics().setDepth(0.5);
    this.drawBiomeFloor();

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

    this.plazaLabel = this.add
      .text(0, -258, '聚灵演武台', {
        fontFamily: '"Songti SC", "PingFang SC", serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffe88c',
        stroke: '#10281c',
        strokeThickness: 3.5,
        resolution: RENDER_DPR,
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.populateWulinScenery();
    this.initAmbientPetals();
    this.initCloudShadows();

    this.arenaOverlay = this.add.graphics().setDepth(3);
    this.edgeIndicators = this.add.graphics().setScrollFactor(0).setDepth(180);

    // Pre-allocate 8 crisp Retina-resolution pooled labels for off-screen enemy & treasure radar badges
    this.indicatorLabels = [];
    for (let i = 0; i < 8; i++) {
      const mainText = this.add
        .text(0, 0, '', {
          fontFamily: '"PingFang SC", "Hiragino Sans GB", sans-serif',
          fontSize: `${Math.round(10 * RENDER_DPR)}px`,
          fontStyle: 'bold',
          color: '#fffdf5',
          stroke: '#0d261a',
          strokeThickness: 2.5 * RENDER_DPR,
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(182)
        .setVisible(false);

      const distText = this.add
        .text(0, 0, '', {
          fontFamily: '"PingFang SC", sans-serif',
          fontSize: `${Math.round(9 * RENDER_DPR)}px`,
          fontStyle: 'bold',
          color: '#fff6d6',
          stroke: '#0d261a',
          strokeThickness: 2.5 * RENDER_DPR,
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(182)
        .setVisible(false);

      this.indicatorLabels.push({ mainText, distText, lastLabel: '', lastColor: '', lastDist: '' });
    }

    this.joystick = new VirtualJoystick(this);

    // Desktop keyboard skill shortcuts (Space=Dash, E=Burst, Q=Shield)
    if (this.input.keyboard) {
      const isTyping = () => {
        const tag = document.activeElement?.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA';
      };
      this.input.keyboard.on('keydown-SPACE', () => {
        if (!isTyping()) this.handlePlayerDash();
      });
      this.input.keyboard.on('keydown-E', () => {
        if (!isTyping()) this.handlePlayerBurst();
      });
      this.input.keyboard.on('keydown-Q', () => {
        if (!isTyping()) this.handlePlayerShield();
      });
      this.input.keyboard.on('keydown-F', () => {
        if (!isTyping()) this.handleToggleStance();
      });
      this.input.keyboard.on('keydown-R', () => {
        if (!isTyping()) this.handleToggleStance();
      });
    }

    // Bridge subscriptions
    this.unsubscribers.push(
      gameBridge.on('startMatch', (payload) => this.startMatch(payload)),
      gameBridge.on('selectTalent', (id) => this.handleTalentPicked(id)),
      gameBridge.on('rerollBreakthrough', () => this.handleRerollBreakthrough()),
      gameBridge.on('merchantBuy', (offerId) => this.handleMerchantBuy(offerId)),
      gameBridge.on('merchantReroll', () => this.handleMerchantReroll()),
      gameBridge.on('merchantClose', () => this.handleMerchantClose()),
      gameBridge.on('setPaused', (p) => this.setMatchPaused(p)),
      gameBridge.on('quitMatch', () => this.stopMatchToMenu()),
      gameBridge.on('previewCharacter', (charId) => {
        if (!this.matchRunning) this.setupLobbyShowcase(charId);
      }),
      gameBridge.on('refreshLobby', () => {
        if (!this.matchRunning) this.setupLobbyShowcase(saveManager.get().selectedCharacterId);
      }),
      gameBridge.on('skillDash', () => this.handlePlayerDash()),
      gameBridge.on('skillBurst', () => this.handlePlayerBurst()),
      gameBridge.on('skillShield', () => this.handlePlayerShield()),
      gameBridge.on('toggleStance', () => this.handleToggleStance())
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
    this.aiController.clear();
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
    for (const p of this.projectiles) {
      p.sprite.destroy();
    }
    this.projectiles = [];
    for (const rd of this.rainDrops) {
      rd.ring.destroy();
    }
    this.rainDrops = [];
    for (const fz of this.fireZones) {
      fz.sprite.destroy();
    }
    this.fireZones = [];
    for (const bt of this.bossTelegraphs) {
      bt.gfx.destroy();
    }
    this.bossTelegraphs = [];
    this.bossSkillCooldowns.clear();
    this.bossSkillToggle.clear();
    for (const wb of this.wildBeasts) {
      wb.sprite.destroy();
      wb.hpGfx.destroy();
      wb.label.destroy();
      wb.shinyRing?.destroy();
    }
    this.wildBeasts = [];
    for (const cb of this.squadBeasts) {
      cb.sprite.destroy();
      cb.shinyRing?.destroy();
    }
    this.squadBeasts = [];
    this.edgeIndicators.clear();
    for (const slot of this.indicatorLabels) {
      slot.mainText.setVisible(false);
      slot.distText.setVisible(false);
    }
  }

  private drawBiomeFloor(): void {
    const g = this.biomeFloor;
    g.clear();
    const r = 2150;

    // 4 subtle translucent quadrant biome tints:
    // NW: 桃花坞 (warm blossom spring), NE: 翠竹幽林 (lush emerald),
    // SW: 苍石剑崖 (misty slate crag), SE: 赤枫演武坡 (golden-autumn maple)
    const quadrants: Array<{ start: number; end: number; color: number; alpha: number }> = [
      { start: Math.PI, end: Math.PI * 1.5, color: 0xf7b2c4, alpha: 0.14 },
      { start: Math.PI * 1.5, end: Math.PI * 2, color: 0x3ec28a, alpha: 0.12 },
      { start: Math.PI * 0.5, end: Math.PI, color: 0x7a969e, alpha: 0.16 },
      { start: 0, end: Math.PI * 0.5, color: 0xe69a45, alpha: 0.15 },
    ];
    for (const q of quadrants) {
      g.fillStyle(q.color, q.alpha);
      g.slice(0, 0, r, q.start, q.end, false);
      g.fillPath();
    }

    // Subtle 4 cardinal flagstone paths radiating outward from the central plaza
    g.lineStyle(26, 0xe8dec2, 0.16);
    g.lineBetween(-r * 0.88, 0, -250, 0);
    g.lineBetween(250, 0, r * 0.88, 0);
    g.lineBetween(0, -r * 0.88, 0, -250);
    g.lineBetween(0, 250, 0, r * 0.88);
  }

  private populateWulinScenery(): void {
    for (const s of this.scenerySprites) s.destroy();
    this.scenerySprites = [];
    for (const sp of this.healingSprings) {
      sp.aura.destroy();
      sp.label.destroy();
    }
    this.healingSprings = [];
    for (const wp of this.windPads) {
      wp.sprite.destroy();
    }
    this.windPads = [];

    // 4 Wulin Martial Arts Crimson Banners framing the central stone arena entrances
    const bannerAngles = [-Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.25, Math.PI * 0.75];
    for (const a of bannerAngles) {
      const b = this.add
        .image(Math.cos(a) * 285, Math.sin(a) * 285, 'prop_banner')
        .setDepth(2)
        .setScale(0.95);
      this.scenerySprites.push(b);
    }

    // 4 Interactive Jade Healing Springs (灵泉疗伤池) in the 4 quadrants
    const pondCoords = [
      { x: -720, y: -640 },
      { x: 760, y: -580 },
      { x: -680, y: 700 },
      { x: 740, y: 680 },
    ];
    for (const p of pondCoords) {
      const pond = this.add.image(p.x, p.y, 'prop_pond').setDepth(1).setScale(1.12);
      this.scenerySprites.push(pond);
      const aura = this.add.image(p.x, p.y, 'prop_spring_aura').setDepth(1.5).setScale(1.0).setAlpha(0.75);
      const label = this.add
        .text(p.x, p.y - 94, '灵泉', {
          fontFamily: '"Songti SC", "PingFang SC", serif',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#a8ffea',
          stroke: '#0d2e24',
          strokeThickness: 3,
          resolution: RENDER_DPR,
        })
        .setOrigin(0.5)
        .setDepth(19)
        .setAlpha(0.88);
      this.healingSprings.push({ x: p.x, y: p.y, radius: 112, aura, label });
    }

    // 6 Tactical Wind Boost Arrays (御风阵眼) in a mid-ring hexagon
    const windRadius = 1040;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const wx = Math.cos(a) * windRadius;
      const wy = Math.sin(a) * windRadius;
      const sprite = this.add.image(wx, wy, 'prop_wind_array').setDepth(2).setScale(0.94).setAlpha(0.92);
      this.windPads.push({ x: wx, y: wy, radius: 66, cooldown: 0, sprite });
    }

    // Ring of biome-matched trees framing the central plaza
    const innerRingCount = 8;
    for (let i = 0; i < innerRingCount; i++) {
      const a = (i / innerRingCount) * Math.PI * 2 + 0.2;
      const dist = 375 + (i % 2) * 40;
      const x = Math.cos(a) * dist;
      const y = Math.sin(a) * dist;
      const key =
        x < 0 && y < 0
          ? 'prop_peach'
          : x >= 0 && y < 0
            ? 'prop_bamboo'
            : x < 0 && y >= 0
              ? 'prop_rock'
              : 'prop_maple';
      const img = this.add
        .image(x, y, key)
        .setDepth(2)
        .setScale(0.84 + (i % 3) * 0.08)
        .setAlpha(0.95);
      this.scenerySprites.push(img);
    }

    // Biome-distinctive props across the 4 quadrants:
    // NW: 桃花坞, NE: 翠竹幽林, SW: 苍石剑崖, SE: 赤枫演武坡
    const outerCount = 56;
    for (let i = 0; i < outerCount; i++) {
      const a = i * 2.39996;
      const r = 490 + Math.sqrt((i + 1) / outerCount) * 1400;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      // Keep clear of Healing Springs & Wind Pads
      if (pondCoords.some((p) => Math.hypot(x - p.x, y - p.y) < 175)) continue;
      if (this.windPads.some((wp) => Math.hypot(x - wp.x, y - wp.y) < 125)) continue;

      let key: string;
      const sub = i % 5;
      if (x < 0 && y < 0) {
        // NW: Peach Blossom Valley
        key = sub === 4 ? 'prop_stele' : sub === 3 ? 'prop_bamboo' : 'prop_peach';
      } else if (x >= 0 && y < 0) {
        // NE: Emerald Bamboo Grove
        key = sub === 4 ? 'prop_stele' : sub === 3 ? 'prop_peach' : 'prop_bamboo';
      } else if (x < 0 && y >= 0) {
        // SW: Ancient Sword Crag
        key = sub === 0 || sub === 2 ? 'prop_rock' : sub === 4 ? 'prop_stele' : 'prop_bamboo';
      } else {
        // SE: Crimson Maple Slope
        key = sub === 4 ? 'prop_banner' : sub === 3 ? 'prop_rock' : 'prop_maple';
      }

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

  private initCloudShadows(): void {
    for (const c of this.cloudShadows) c.sprite.destroy();
    this.cloudShadows = [];
    const presets = [
      { x: -1100, y: -620, sx: 2.6, sy: 2.1, vx: 22, vy: 11 },
      { x: 420, y: -980, sx: 3.1, sy: 2.4, vx: 18, vy: 9 },
      { x: -340, y: 780, sx: 2.8, sy: 2.2, vx: 25, vy: 12 },
      { x: 1180, y: 540, sx: 2.5, sy: 2.0, vx: 20, vy: 10 },
    ];
    for (const p of presets) {
      const sprite = this.add
        .image(p.x, p.y, 'vfx_cloud_shadow')
        .setDepth(18)
        .setScale(p.sx, p.sy)
        .setAlpha(0.16);
      this.cloudShadows.push({ sprite, vx: p.vx, vy: p.vy });
    }
  }

  private stepCloudShadows(dt: number): void {
    const bound = 2450;
    for (let i = 0; i < this.cloudShadows.length; i++) {
      const c = this.cloudShadows[i];
      c.sprite.x += c.vx * dt;
      c.sprite.y += c.vy * dt;
      if (c.sprite.x > bound) c.sprite.x = -bound;
      if (c.sprite.y > bound) c.sprite.y = -bound;
    }
  }

  private clearLobbyShowcase(): void {
    this.lobbyBody?.destroy();
    this.lobbyBody = null;
    this.lobbyAura?.destroy();
    this.lobbyAura = null;
    this.lobbyVortex?.destroy();
    this.lobbyVortex = null;
    this.lobbyBeast?.destroy();
    this.lobbyBeast = null;
    this.lobbyBeastRing?.destroy();
    this.lobbyBeastRing = null;
    for (const s of this.lobbySwords) s.sprite.destroy();
    this.lobbySwords = [];
  }

  private setupLobbyShowcase(characterId: string): void {
    this.clearLobbyShowcase();
    const char = getCharacterById(characterId);

    // Position camera so the showcase sits cleanly in the open middle-upper stage above the home bottom deck
    this.cameras.main.stopFollow();
    this.cameras.main.setZoom(0.92 * RENDER_DPR);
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
      .image(0, -10, getCultivatorTextureKey(char.id))
      .setDepth(14)
      .setScale(0.56);

    const save = saveManager.get();
    if (save.deployedBeastId && save.beasts[save.deployedBeastId]) {
      const owned = save.beasts[save.deployedBeastId]!;
      this.lobbyBeast = this.add
        .image(72, -16, getBeastTextureKey(owned.id))
        .setDepth(15)
        .setScale(owned.shiny ? 0.56 : 0.48);
      if (owned.shiny) {
        this.lobbyBeastRing = this.add
          .arc(72, -16, 30, 0, 360, false, 0xffe46b, 0.14)
          .setStrokeStyle(2.4, 0xffe46b, 0.9)
          .setDepth(14);
      }
    }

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
          .setScale(0.29 * getQuality(q).scale);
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
    if (this.lobbyBeast) {
      const bx = 76 + Math.cos(this.lobbyPhase * 1.1) * 10;
      const by = -18 + Math.sin(this.lobbyPhase * 2.6) * 7;
      this.lobbyBeast.setPosition(bx, by);
      this.lobbyBeastRing?.setPosition(bx, by);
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
    this.difficulty = payload.difficulty ?? 'normal';
    const modeCfg = GAME_MODES[this.mode];
    const diffCfg = DIFFICULTIES[this.difficulty];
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
    this.endlessBossTimer = diffCfg.bossIntervalSec;
    this.endlessTribulationWave = 1;
    this.dualElementBurnCd = 0;
    this.activeEventBanner = null;
    this.plazaActive = false;
    this.plazaTimer = 15;
    this.plazaSpawnTick = 0;
    this.hitstopTimer = 0;
    this.victoryCinematicTimer = 0;
    this.killStreak = 0;
    this.killStreakTimer = 0;
    this.swordRainTimer = 0;
    this.swordRainTick = 0;
    this.crimsonBurnTick = 0;
    this.awakenThunderTick = 0.6;
    this.awakenIceTick = 0.4;
    this.awakenFireDropTick = 0.2;
    this.awakenHeavyTick = 1.0;
    this.survivalBossSpawned = false;
    this.relicSpawnedThisMatch = false;
    this.relicBonusStones = 0;
    this.finalShowdownActive = false;
    this.capturedThisMatch = [];
    this.wildBeastSpawnTimer = 5;
    this.soulCoins = 0;
    this.ownedRelics = [];
    this.phoenixUsed = false;
    this.waitingForMerchant = false;
    this.currentMerchantOffers = [];
    this.pendingMerchantBreakthrough = null;
    this.merchantSpawnTimer = 22;
    this.breakthroughRerollsLeft = 0;
    this.lastBreakthroughIds = [];
    this.plazaLabel.setVisible(false);
    this.centerBagua.setAlpha(0.18).setTint(0xfff2c2);
    for (const wp of this.windPads) {
      wp.cooldown = 0;
      wp.sprite.setAlpha(0.94).setScale(0.94);
    }

    const save = saveManager.get();
    this.perfMonitor.setMode(save.settings.graphics);

    const charCfg = getCharacterById(payload.characterId);
    const meta = save.metaUpgrades;
    const ascLv = save.characterLevels[charCfg.id] ?? 0;
    this.soulCoins = (meta.startingSouls ?? 0) * 10;
    this.equippedArtifactLevels = {};
    for (const aid of save.equippedArtifacts) {
      const lv = save.artifacts[aid] ?? 0;
      if (lv > 0) this.equippedArtifactLevels[aid] = lv;
    }
    const sheathLv = this.getArtifactLv('sword_sheath');
    this.artifactSheathTimer = sheathLv > 0 ? Math.max(4, 12.4 - sheathLv * 1.2) : 0;
    this.artifactSoulBellCd = 0;
    this.wanjianBeastFrenzyTimer = 0;
    this.matchChestsOpened = 0;
    this.matchMerchantBuys = 0;
    this.matchPerfectDodges = 0;
    this.matchCritHits = 0;
    this.matchMaxStreak = 0;

    const workBonuses = computeWorkforceBattleBonuses(save.beasts, save.workStations, save.workStationLevels);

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
        critRateLv: meta.critRate ?? 0,
        skillHasteLv: meta.skillHaste ?? 0,
        ascensionLv: ascLv,
      },
      maxVisualSwords: this.perfMonitor.getMaxVisualSwords(true),
    });
    // Apply Cave Abode Spirit Beast Workforce & Artifact passive buffs!
    if (workBonuses.maxHpFlat > 0) {
      this.player.maxHp += workBonuses.maxHpFlat;
      this.player.hp = this.player.maxHp;
    }
    if (workBonuses.speedPct > 0) this.player.moveSpeedMult += workBonuses.speedPct;
    if (workBonuses.orbitSpeedPct > 0) this.player.orbitSpeedMult += workBonuses.orbitSpeedPct;
    if (workBonuses.magnetPct > 0) this.player.magnetMult += workBonuses.magnetPct;
    if (workBonuses.critDmgPct > 0) this.player.critDamageMult += workBonuses.critDmgPct;
    if (workBonuses.atkPct > 0) this.player.atkMult += workBonuses.atkPct;
    if (sheathLv > 0) this.player.atkMult += 0.1 + sheathLv * 0.04;
    const codexAtkBonus = computeCodexSummary(save).atkBonusPct;
    if (codexAtkBonus > 0) this.player.atkMult += codexAtkBonus;
    this.player.formation.refreshStats(this.player.getStatModifiers());

    for (let b = 0; b < workBonuses.bonusStartSwords; b++) {
      this.player.addSword(2, rollSwordElement(0.75), 1);
    }
    for (let b = 0; b < workBonuses.bonusTier3Swords; b++) {
      this.player.addSword(3, rollSwordElement(0.9), 1);
    }
    this.cultivators.push(this.player);

    // Spawn player's Deployed Companion Spirit Beast (+ 2nd highest-star beast if 山海万妖幡 equipped!)
    const deployedIds: BeastId[] = [];
    if (save.deployedBeastId && save.beasts[save.deployedBeastId]) {
      const owned = save.beasts[save.deployedBeastId]!;
      this.addCompanionBeast(owned.id, owned.shiny, owned.stars);
      deployedIds.push(owned.id);
    }
    if (this.getArtifactLv('beast_banner') > 0) {
      const extraCandidates = Object.values(save.beasts)
        .filter((b): b is NonNullable<typeof b> => Boolean(b && b.count > 0 && !deployedIds.includes(b.id)))
        .sort((a, b) => b.stars - a.stars || Number(b.shiny) - Number(a.shiny));
      if (extraCandidates[0]) {
        this.addCompanionBeast(extraCandidates[0].id, extraCandidates[0].shiny, extraCandidates[0].stars);
      }
    }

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

    // Spawn 3 Wild Spirit Beasts roaming the biomes (Palworld capture loop!)
    for (let wb = 0; wb < 3; wb++) {
      this.spawnWildBeast();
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
    const diffCfg = DIFFICULTIES[this.difficulty];
    const ai = new CultivatorEntity(this, {
      id: `ai_${this.nextAiId++}`,
      name,
      x: ax,
      y: ay,
      isPlayer: false,
      isBoss,
      aiSkinId: `ai_${skinIdx}`,
      personality,
      aiHpMult: diffCfg.aiHpMult,
      aiSpeedMult: diffCfg.aiSpeedMult,
      maxVisualSwords: this.perfMonitor.getMaxVisualSwords(false),
    });

    // Give initial swords scaled by match progression & selected difficulty
    const rawSwordCount = isBoss
      ? 22 + powerScaleLevel * 5 + Math.max(0, diffCfg.aiBonusSwords)
      : 5 + Math.floor(Math.random() * 4) + powerScaleLevel * 3 + diffCfg.aiBonusSwords;
    const swordCount = Math.max(3, rawSwordCount);
    const diffQBonus = this.difficulty === 'immortal' ? 2 : this.difficulty === 'master' ? 1 : 0;
    const diffLuck = this.difficulty === 'immortal' ? 0.85 : this.difficulty === 'master' ? 0.4 : 0;
    const diffElRate = this.difficulty === 'immortal' ? 0.42 : this.difficulty === 'master' ? 0.25 : 0.1;
    const minQ = Math.min(4, Math.max(diffCfg.aiMinQuality, Math.floor(powerScaleLevel / 2))) as QualityTier;
    const maxQ = Math.min(6, 2 + powerScaleLevel + diffQBonus) as QualityTier;
    for (let i = 0; i < swordCount; i++) {
      const q = rollQualityTier(isBoss ? 1.4 : powerScaleLevel * 0.35 + diffLuck, minQ, maxQ);
      const el = rollSwordElement(isBoss ? 0.5 : diffElRate);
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
      .setScale(0.27 * qCfg.scale)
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
    if ((this.waitingForTalent || this.waitingForMerchant) && !paused) return;
    this.matchPaused = paused;
    gameBridge.emit('pausedChanged', paused);
  }

  private stopMatchToMenu(): void {
    this.matchRunning = false;
    this.matchPaused = false;
    this.victoryCinematicTimer = 0;
    this.waitingForTalent = false;
    this.waitingForMerchant = false;
    this.currentMerchantOffers = [];
    this.pendingMerchantBreakthrough = null;
    this.plazaActive = false;
    this.swordRainTimer = 0;
    this.finalShowdownActive = false;
    this.plazaLabel.setVisible(false);
    this.joystick?.setEnabled(false);
    this.clearWorld();
    soundEngine.setBgm('lobby');
    this.setupLobbyShowcase(saveManager.get().selectedCharacterId);
  }

  private handleTalentPicked(talentId: string): void {
    if (!this.player || !this.waitingForTalent) return;
    const talent = TALENTS.find((t) => t.id === talentId);
    if (talent) {
      const newSynergies = this.player.applyTalent(talent);
      soundEngine.playSynthesis();
      this.spawnShockwave(this.player.x, this.player.y, 0xffd859, 1.9);
      gameBridge.emit('toast', {
        text: `领悟 · ${talent.name}`,
        accent: '#ffd859',
      });
      this.announceSynergies(newSynergies);
    }
    this.waitingForTalent = false;
    this.matchPaused = false;
  }

  private announceSynergies(synergies: ActiveSynergy[]): void {
    if (!this.player || synergies.length === 0) return;
    for (const syn of synergies) {
      if (syn.awakened) {
        soundEngine.playBreakthrough();
        soundEngine.vibrate([25, 25, 45]);
        this.cameras.main.shake(200, 0.007);
        this.spawnShockwave(this.player.x, this.player.y, 0xffe478, 3.0);
        this.spawnShockwave(this.player.x, this.player.y, 0xffffff, 2.0);
        this.spawnDamageText(this.player.x, this.player.y - 42, `✨流派觉醒·${syn.awakenedName}！`, syn.color);
        gameBridge.emit('toast', {
          text: `流派觉醒 · ${syn.awakenedName}！`,
          subtext: syn.awakenedDesc,
          accent: syn.color,
        });
      } else {
        this.spawnShockwave(this.player.x, this.player.y, 0xffe48c, 2.2);
        gameBridge.emit('toast', {
          text: `羁绊激活 · ${syn.name}`,
          subtext: syn.desc,
          accent: syn.color,
        });
      }
    }
  }

  private checkPerfectDodgeThreat(): { triggered: boolean; threatAngle: number } {
    const p = this.player;
    if (!p?.alive) return { triggered: false, threatAngle: this.playerHeadingAngle };

    // 1. Dodging right out of a Boss red-zone telegraph circle or charge lane!
    for (let i = 0; i < this.bossTelegraphs.length; i++) {
      const tg = this.bossTelegraphs[i];
      if (tg.kind === 'circle') {
        const d = Math.hypot(p.x - tg.x, p.y - tg.y);
        if (d <= tg.radius + 32) {
          const boss = this.cultivators.find((c) => c.id === tg.bossId && c.alive);
          const ang = boss ? Math.atan2(boss.y - p.y, boss.x - p.x) : Math.atan2(tg.y - p.y, tg.x - p.x);
          return { triggered: true, threatAngle: ang };
        }
      } else {
        const cos = Math.cos(tg.angle);
        const sin = Math.sin(tg.angle);
        const rx = p.x - tg.x;
        const ry = p.y - tg.y;
        const along = rx * cos + ry * sin;
        const perp = Math.abs(-rx * sin + ry * cos);
        if (along >= -28 && along <= tg.length + 28 && perp <= tg.width * 0.5 + 30) {
          return { triggered: true, threatAngle: tg.angle + Math.PI };
        }
      }
    }

    // 2. Dodging right as an enemy's blade array or rushing Boss closes in!
    let closestEnemy: CultivatorEntity | null = null;
    let closestGap = 44;
    for (let i = 0; i < this.cultivators.length; i++) {
      const c = this.cultivators[i];
      if (!c.alive || c.isPlayer) continue;
      if (!c.isBoss && c.formation.swords.length === 0) continue;
      const dist = Math.hypot(c.x - p.x, c.y - p.y);
      const dangerRange = c.formation.outerRadius + 56 + (c.dashing || c.bossChargeTimer > 0 ? 55 : 0);
      if (dist <= dangerRange) {
        const gap = Math.max(0, dist - c.formation.outerRadius);
        if (gap < closestGap) {
          closestGap = gap;
          closestEnemy = c;
        }
      }
    }
    if (closestEnemy) {
      return {
        triggered: true,
        threatAngle: Math.atan2(closestEnemy.y - p.y, closestEnemy.x - p.x),
      };
    }

    return { triggered: false, threatAngle: this.playerHeadingAngle };
  }

  private handlePlayerDash(): void {
    if (!this.matchRunning || this.matchPaused || !this.player?.alive) return;
    const perfectDodge = this.checkPerfectDodgeThreat();
    const vec = this.joystick?.getVector() ?? { x: 0, y: 0 };
    if (this.player.triggerDash(vec.x, vec.y)) {
      soundEngine.playDash();
      const ch = this.player.character;
      const isFemale = ch?.id === 'su_hanyue';
      soundEngine.playVoice(isFemale ? 'skill_dash_f' : 'skill_dash_m', 2, 2600);
      soundEngine.vibrate(perfectDodge.triggered ? [14, 18, 22] : 15);
      this.spawnShockwave(this.player.x, this.player.y, ch?.primaryInt ?? 0x62e8dc, 1.3);

      // ⚡ 凌波微步 · 完美闪避: Refund 45% dash CD + micro-hitstop + 3 counter sword-qi waves!
      if (perfectDodge.triggered) {
        this.matchPerfectDodges += 1;
        this.player.dashCd *= 0.55;
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
        soundEngine.playPerfectDodge();
        this.spawnShockwave(this.player.x, this.player.y, 0xffe478, 2.2);
        this.spawnSparkBurst(this.player.x, this.player.y, 0x7ef7e0, 12);
        this.spawnDamageText(this.player.x, this.player.y - 38, '⚡完美闪避！冷却-45%', '#7ef7f0');
        const counterDmg = 24 + this.player.realmIndex * 9;
        const savedHeading = this.playerHeadingAngle;
        this.playerHeadingAngle = perfectDodge.threatAngle;
        this.emitBurstProjectiles([-0.26, 0, 0.26], counterDmg, 820, 0x7ef7f0);
        this.playerHeadingAngle = savedHeading;
      }

      // 乾坤遁空符 artifact: post-dash speed surge + CC immunity!
      const voidLv = this.getArtifactLv('void_talisman');
      if (voidLv > 0) {
        const dur = 1.75 + voidLv * 0.45;
        this.player.windBoostTimer = Math.max(this.player.windBoostTimer, dur);
        this.player.voidImmuneTimer = Math.max(this.player.voidImmuneTimer, dur);
      }

      // Lei Zhenzi signature OR 九霄引雷诏 relic: strike nearby enemies with lightning on dash!
      if (ch?.signatureId === 'thunder_blink' || this.hasRelic('dash_thunder')) {
        const showDmg = saveManager.get().settings.showDamageNumbers;
        const maxTargets =
          (ch?.signatureId === 'thunder_blink' ? 3 : 0) + (this.hasRelic('dash_thunder') ? 2 : 0);
        const targets = this.cultivators
          .filter((c) => c.alive && !c.isPlayer && Math.hypot(c.x - this.player!.x, c.y - this.player!.y) <= 360)
          .sort(
            (a, b) =>
              Math.hypot(a.x - this.player!.x, a.y - this.player!.y) -
              Math.hypot(b.x - this.player!.x, b.y - this.player!.y)
          )
          .slice(0, maxTargets);
        const baseDmg = 28 + this.player.realmIndex * 10;
        for (const t of targets) {
          if (!this.matchRunning || !t.alive) break;
          const def = (t.shieldActive ? 0.55 : 1) * (t.compactMode ? 0.78 : 1);
          const dmg = Math.max(10, Math.round(baseDmg * def));
          this.spawnLightningArc(this.player.x, this.player.y, t.x, t.y);
          this.spawnSparkBurst(t.x, t.y, 0xb388ff, 8);
          t.takeDirectDamage(dmg);
          t.triggerHitFlash();
          if (showDmg) {
            this.spawnDamageText(t.x, t.y - 24, `⚡-${dmg}`, '#c6a4ff');
          }
          if (t.hp <= 0 && t.alive) {
            t.alive = false;
            this.handleCultivatorDeath(t, this.player);
          }
        }
      }
    }
  }

  private handlePlayerBurst(): void {
    if (!this.matchRunning || this.matchPaused || !this.player?.alive) return;
    if (!this.player.triggerBurst()) return;

    const ch = this.player.character;
    const sig = ch?.signatureId ?? 'lotus_heal';
    const showDmg = saveManager.get().settings.showDamageNumbers;
    soundEngine.playSkillBurst();
    soundEngine.playVoice(ch?.id === 'su_hanyue' ? 'skill_burst_f' : 'skill_burst_m', 3, 1200);
    soundEngine.vibrate([26, 20, 36]);

    const burstColor = ch?.primaryInt ?? 0xffd859;
    this.cameras.main.shake(sig === 'thunder_blink' || sig === 'crimson_frenzy' ? 240 : 180, 0.0075);
    this.spawnShockwave(this.player.x, this.player.y, burstColor, sig === 'frost_nova' ? 3.8 : 2.9);

    // MOBA-style hero ultimate callout!
    if (ch) {
      gameBridge.emit('toast', {
        text: `${ch.ultimateName}！`,
        subtext:
          sig === 'lotus_heal'
            ? '回血+25% · 减伤30% · 强力吸剑'
            : sig === 'frost_nova'
              ? '360范围冰封减速60% · 八方冰锥'
              : sig === 'thunder_blink'
                ? '5道天雷轰顶 · 召唤2把天品雷剑'
                : sig === 'taiji_mirror'
                  ? '55%超级太极盾 · 震退敌阵 · 护盾反伤65%'
                  : sig === 'wanjian_emperor'
                    ? '12道帝剑齐射 · 灵兽瞬间刷新且伤害翻倍'
                    : '血狱魔神 · 攻+75% · 32%吸血 · 免控',
        accent: ch.primaryHex,
      });
    }

    // Radial slash ring
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.spawnSlashVfx(this.player.x + Math.cos(a) * 58, this.player.y + Math.sin(a) * 58, a, burstColor);
    }

    if (sig === 'lotus_heal') {
      // 林青玄 · 青莲剑域: Instant 25% heal + emerald lotus double ring + 6 piercing jade sword-qi waves
      const healAmt = Math.round(this.player.maxHp * 0.25);
      this.player.healHp(healAmt);
      this.spawnShockwave(this.player.x, this.player.y, 0x62f5c0, 2.2);
      this.spawnDamageText(this.player.x, this.player.y - 34, `🌿+${healAmt}`, '#62f5c0');
      this.emitBurstProjectiles([-0.82, -0.44, -0.14, 0.14, 0.44, 0.82], 30 + this.player.realmIndex * 11, 760, 0x4ef0d4);
    } else if (sig === 'frost_nova') {
      // 苏寒月 · 千里冰封: Giant 360px frost explosion freezing/slowing all enemies for 3.2s + 8 piercing ice spears!
      this.spawnShockwave(this.player.x, this.player.y, 0xa8f8ff, 4.4);
      this.spawnSparkBurst(this.player.x, this.player.y, 0x5cf0ff, 20);
      const novaDmg = 34 + this.player.realmIndex * 12;
      for (const t of this.cultivators) {
        if (!this.matchRunning) break;
        if (!t.alive || t.isPlayer) continue;
        const d = Math.hypot(t.x - this.player.x, t.y - this.player.y);
        if (d <= 360) {
          const def = (t.shieldActive ? 0.55 : 1) * (t.compactMode ? 0.78 : 1);
          const dmg = Math.max(12, Math.round(novaDmg * def));
          t.applyChill(3.2);
          t.takeDirectDamage(dmg);
          t.triggerHitFlash();
          this.spawnSparkBurst(t.x, t.y, 0x7ef7ff, 10);
          if (showDmg) {
            this.spawnDamageText(t.x, t.y - 26, `❄️-${dmg}`, '#8ceeff');
          }
          if (t.hp <= 0 && t.alive) {
            t.alive = false;
            this.handleCultivatorDeath(t, this.player);
          }
        }
      }
      this.emitBurstProjectiles(
        [-1.05, -0.75, -0.45, -0.15, 0.15, 0.45, 0.75, 1.05],
        28 + this.player.realmIndex * 10,
        790,
        0x5cf0ff
      );
    } else if (sig === 'thunder_blink') {
      // 雷震子 · 九霄天雷劫: 5 vertical sky lightning pillars locking onto enemies + summon 2 Tier-4 thunder swords!
      const enemies = this.cultivators
        .filter((c) => c.alive && !c.isPlayer && Math.hypot(c.x - this.player!.x, c.y - this.player!.y) <= 460)
        .sort(
          (a, b) =>
            Math.hypot(a.x - this.player!.x, a.y - this.player!.y) -
            Math.hypot(b.x - this.player!.x, b.y - this.player!.y)
        );
      const strikeDmg = 42 + this.player.realmIndex * 14;
      for (let k = 0; k < 5; k++) {
        if (!this.matchRunning) break;
        const target = enemies[k % Math.max(1, enemies.length)];
        const tx = target && target.alive ? target.x : this.player.x + Math.cos((k / 5) * Math.PI * 2) * 180;
        const ty = target && target.alive ? target.y : this.player.y + Math.sin((k / 5) * Math.PI * 2) * 180;
        this.spawnSkyLightningPillar(tx, ty);
        for (const t of this.cultivators) {
          if (!this.matchRunning || !t.alive || t.isPlayer) continue;
          if (Math.hypot(t.x - tx, t.y - ty) <= 86) {
            const def = (t.shieldActive ? 0.55 : 1) * (t.compactMode ? 0.78 : 1);
            const dmg = Math.max(14, Math.round(strikeDmg * def));
            t.takeDirectDamage(dmg);
            t.triggerHitFlash();
            if (showDmg) {
              this.spawnDamageText(t.x, t.y - 28, `⚡-${dmg}`, '#d2b4ff');
            }
            if (t.hp <= 0 && t.alive) {
              t.alive = false;
              this.handleCultivatorDeath(t, this.player);
            }
          }
        }
      }
      // Summon 2 Tian-tier (Tier 4) Nine-Heavens Thunder Swords right into formation!
      saveManager.recordDiscovery(4, 'thunder');
      let latestRealmUp: number | null = null;
      for (let sIdx = 0; sIdx < 2; sIdx++) {
        const res = this.player.addSword(4, 'thunder', 1);
        if (res.realmUp !== null) latestRealmUp = res.realmUp;
        this.announceSynergies(res.newSynergies);
      }
      this.spawnDamageText(this.player.x, this.player.y - 36, '⚡唤剑+2天品雷剑', '#c4a6ff');
      this.emitBurstProjectiles([-0.75, -0.42, -0.14, 0.14, 0.42, 0.75], 30 + this.player.realmIndex * 11, 820, 0xb388ff);
      if (latestRealmUp !== null && this.matchRunning) {
        this.triggerPlayerBreakthrough(latestRealmUp);
      }
    } else if (sig === 'taiji_mirror') {
      // 白无瑕 · 太极阴阳阵: 55% maxHp super shield + massive radial knockback + 8 Taiji sword waves!
      const shieldAdd = Math.round(this.player.maxHp * 0.55);
      this.player.shieldMaxHp = Math.max(this.player.shieldMaxHp, shieldAdd);
      this.player.shieldHp = Math.min(this.player.shieldMaxHp, this.player.shieldHp + shieldAdd);
      this.player.shieldTimer = Math.max(this.player.shieldTimer, 4.0);
      this.spawnShockwave(this.player.x, this.player.y, 0xffe38c, 4.2);
      this.spawnShockwave(this.player.x, this.player.y, 0xd8f4ff, 2.8);
      this.spawnDamageText(this.player.x, this.player.y - 36, `☯护盾+${shieldAdd}`, '#ffe896');
      for (const t of this.cultivators) {
        if (!this.matchRunning || !t.alive || t.isPlayer) continue;
        const dx = t.x - this.player.x;
        const dy = t.y - this.player.y;
        const d = Math.hypot(dx, dy);
        if (d < 340 && d > 1) {
          t.applyKnockback((dx / d) * 340, (dy / d) * 340);
          const dmg = 26 + this.player.realmIndex * 10;
          t.takeDirectDamage(dmg);
          t.triggerHitFlash();
          if (showDmg) this.spawnDamageText(t.x, t.y - 22, `☯-${dmg}`, '#ffe896');
          if (t.hp <= 0 && t.alive) {
            t.alive = false;
            this.handleCultivatorDeath(t, this.player);
          }
        }
      }
      this.emitBurstProjectiles(
        [-1.12, -0.8, -0.48, -0.16, 0.16, 0.48, 0.8, 1.12],
        32 + this.player.realmIndex * 12,
        800,
        0xffe38c
      );
    } else if (sig === 'wanjian_emperor') {
      // 墨渊 · 万剑归宗: 12 radial imperial slashes + reset all squad beast CDs + 4.5s 2x beast frenzy!
      this.wanjianBeastFrenzyTimer = 4.5;
      for (const cb of this.squadBeasts) {
        cb.cd = 0;
        this.spawnShockwave(cb.x, cb.y, 0xffd84d, 1.5);
      }
      this.spawnShockwave(this.player.x, this.player.y, 0xffd84d, 4.4);
      this.spawnSparkBurst(this.player.x, this.player.y, 0xd48cff, 26);
      this.spawnDamageText(this.player.x, this.player.y - 40, '⚔万剑归宗！', '#ffe46b');
      const fan12: number[] = [];
      for (let i = 0; i < 12; i++) {
        fan12.push((i / 12) * Math.PI * 2);
      }
      this.emitBurstProjectiles(fan12, 40 + this.player.realmIndex * 14, 860, 0xffcf54);
    } else {
      // 赤渊 · 修罗血狱: Demon transformation + 8 crimson-gold wide blood slashes + ongoing AoE burn aura!
      this.crimsonBurnTick = 0.25;
      this.spawnShockwave(this.player.x, this.player.y, 0xff2b54, 3.6);
      this.spawnSparkBurst(this.player.x, this.player.y, 0xff5a36, 22);
      this.spawnDamageText(this.player.x, this.player.y - 38, '🔥修罗降临！', '#ff6278');
      this.emitBurstProjectiles(
        [-1.12, -0.8, -0.48, -0.16, 0.16, 0.48, 0.8, 1.12],
        36 + this.player.realmIndex * 13,
        780,
        0xff445e
      );
    }
  }

  private emitBurstProjectiles(fanOffsets: number[], projDmg: number, projSpeed: number, tint: number): void {
    if (!this.player) return;
    for (const off of fanOffsets) {
      const a = this.playerHeadingAngle + off;
      const sprite = this.add
        .image(this.player.x + Math.cos(a) * 44, this.player.y + Math.sin(a) * 44, 'vfx_slash')
        .setDepth(17)
        .setScale(1.32, 0.92)
        .setRotation(a + Math.PI / 2)
        .setTint(tint)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.projectiles.push({
        x: sprite.x,
        y: sprite.y,
        vx: Math.cos(a) * projSpeed,
        vy: Math.sin(a) * projSpeed,
        ownerId: this.player.id,
        damage: projDmg,
        ttl: 0.72,
        hitIds: new Set<string>(),
        sprite,
      });
    }
  }

  private handleToggleStance(): void {
    if (!this.matchRunning || this.matchPaused || !this.player?.alive) return;
    const isCompact = this.player.toggleCompactMode();
    soundEngine.playUiClick();
    soundEngine.vibrate(12);
    this.spawnShockwave(this.player.x, this.player.y, isCompact ? 0xffd859 : 0x5ee8dc, isCompact ? 1.25 : 1.9);
    this.spawnDamageText(
      this.player.x,
      this.player.y - 34,
      isCompact ? '🛡️收剑·减伤24% 攻速↑' : '⚔️放剑·大范围扫荡',
      isCompact ? '#ffe066' : '#7ef7e0'
    );
    gameBridge.emit('toast', {
      text: isCompact ? '收剑聚阵 · 减伤24% 转速+35%' : '放剑散阵 · 广域扫荡',
      accent: isCompact ? '#ffe066' : '#7ef7e0',
    });
  }

  private handlePlayerShield(): void {
    if (!this.matchRunning || this.matchPaused || !this.player?.alive) return;
    if (this.player.triggerShield()) {
      soundEngine.playShield();
      const ch = this.player.character;
      const isFemale = ch?.id === 'su_hanyue';
      soundEngine.playVoice(isFemale ? 'skill_shield_f' : 'skill_shield_m', 3, 1400);
      soundEngine.vibrate(22);
      this.spawnShockwave(this.player.x, this.player.y, 0x7be8ff, 2.0);
      this.spawnDamageText(this.player.x, this.player.y - 34, `🛡️护盾 +${Math.round(this.player.shieldHp)}`, '#8cf8ff');

      const showDmg = saveManager.get().settings.showDamageNumbers;
      const isFrost = ch?.signatureId === 'frost_nova';
      const pulseRadius = isFrost ? 320 : 200;
      if (isFrost) {
        this.spawnShockwave(this.player.x, this.player.y, 0x9ef6ff, 3.4);
      }

      // Universal close-range barrier knockback (plus Su Hanyue's 2.6s Frost Nova chill & damage!)
      const frostDmg = 20 + this.player.realmIndex * 8;
      for (const t of this.cultivators) {
        if (!this.matchRunning) break;
        if (!t.alive || t.isPlayer) continue;
        const dx = t.x - this.player.x;
        const dy = t.y - this.player.y;
        const d = Math.hypot(dx, dy);
        if (d <= pulseRadius) {
          if (d > 1) {
            t.applyKnockback((dx / d) * (isFrost ? 230 : 185), (dy / d) * (isFrost ? 230 : 185));
          }
          if (isFrost) {
            const def = (t.shieldActive ? 0.55 : 1) * (t.compactMode ? 0.78 : 1);
            const dmg = Math.max(8, Math.round(frostDmg * def));
            t.applyChill(2.6);
            t.takeDirectDamage(dmg);
            t.triggerHitFlash();
            this.spawnSparkBurst(t.x, t.y, 0x7ef7ff, 8);
            if (showDmg) {
              this.spawnDamageText(t.x, t.y - 22, `❄️-${dmg}`, '#8ceeff');
            }
            if (t.hp <= 0 && t.alive) {
              t.alive = false;
              this.handleCultivatorDeath(t, this.player);
            }
          }
        }
      }
    }
  }

  public update(_time: number, deltaMs: number): void {
    const dt = Math.min(0.05, deltaMs / 1000);
    this.hotspotAnimTime += dt;
    this.centerBagua.rotation += dt * (this.plazaActive ? 0.72 : 0.05);
    for (let i = 0; i < this.healingSprings.length; i++) {
      const sp = this.healingSprings[i];
      sp.aura.rotation += dt * 0.14;
      sp.aura.setScale(0.97 + Math.sin(this.hotspotAnimTime * 2.2 + i) * 0.04);
    }
    for (let i = 0; i < this.windPads.length; i++) {
      const wp = this.windPads[i];
      wp.sprite.rotation += dt * (wp.cooldown > 0 ? 0.25 : 1.15);
    }
    this.stepAmbientPetals(dt);
    this.stepCloudShadows(dt);

    if (!this.matchRunning) {
      this.stepLobbyShowcase(dt);
      return;
    }

    if (this.matchPaused) {
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    // Epic slow-motion victory finale when defeating the last opponent in Survival mode!
    if (this.victoryCinematicTimer > 0) {
      this.victoryCinematicTimer -= dt;
      const slowDt = dt * 0.28;
      if (this.player?.alive) {
        this.player.setMoveInput(0, 0);
        this.player.update(slowDt, this.mapRadius, 1);
      }
      this.updateGroundSwords(slowDt);
      this.updateVfx(slowDt);
      this.updateCamera(dt);
      this.drawArenaBoundaries();
      if (this.victoryCinematicTimer <= 0) {
        this.finishMatch(true);
      }
      return;
    }

    if (this.killStreakTimer > 0) {
      this.killStreakTimer -= dt;
      if (this.killStreakTimer <= 0) {
        this.killStreak = 0;
      }
    }

    this.elapsedSec += dt;
    if (this.dualElementBurnCd > 0) {
      this.dualElementBurnCd = Math.max(0, this.dualElementBurnCd - dt);
    }
    this.perfMonitor.update(dt);

    // Dynamically adjust visual sword caps & particle density when quality tier shifts
    const playerCap = this.perfMonitor.getMaxVisualSwords(true);
    const aiCap = this.perfMonitor.getMaxVisualSwords(false);
    const pScaleNow = this.perfMonitor.getParticleScale();
    for (const c of this.cultivators) {
      c.setMaxVisualSwords(c.isPlayer ? playerCap : aiCap);
      c.setParticleScale(pScaleNow);
    }

    // 1. Update safe zone (Survival mode) or endless waves (Endless mode)
    if (this.mode === 'survival') {
      this.updateSafeZone(dt);
      if (!this.survivalBossSpawned && this.elapsedSec >= 55) {
        const aliveNow = this.cultivators.filter((c) => c.alive).length;
        if (aliveNow >= 4) {
          this.survivalBossSpawned = true;
          this.spawnAICultivator('天劫剑皇', 3, true);
          soundEngine.playEventHorn();
          soundEngine.playVoice('event_boss', 4, 1500);
          this.setEventBanner('剑皇降临 · 天劫剑皇', '躲避红圈剑雨 · 斩杀必爆神品神兵', '#ff4d6d', 6);
        }
      }
    } else {
      this.updateEndlessSpawns(dt);
    }

    // 2. Random world events (Spirit Chest, Sword Tomb, Sword Rain, Eight-Wastelands Relic, Wandering Merchant)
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
      if (Math.hypot(vec.x, vec.y) > 0.1) {
        this.playerHeadingAngle = Math.atan2(vec.y, vec.x);
      }
    }

    const activeRelicHolder = this.cultivators.find((c) => c.alive && c.hasRelic) ?? null;
    const aiCtx = {
      cultivators: this.cultivators,
      lootGrid: this.lootGrid,
      landmarks: this.landmarks,
      springs: this.healingSprings,
      plazaActive: this.plazaActive,
      relicHolder: activeRelicHolder,
      safeZoneX: this.safeZoneX,
      safeZoneY: this.safeZoneY,
      safeZoneRadius: this.safeZoneRadius,
      hasShrinkZone: GAME_MODES[this.mode].hasShrinkZone,
    };

    const cdHaste = this.finalShowdownActive ? 1.35 : 1;
    for (let i = 0; i < this.cultivators.length; i++) {
      const c = this.cultivators[i];
      if (!c.alive) continue;
      if (!c.isPlayer) {
        this.aiController.update(c, dt, aiCtx);
      }
      c.update(dt, this.mapRadius, cdHaste);

      // Apply safe zone storm damage outside shrinking circle
      if (this.mode === 'survival') {
        const dZone = Math.hypot(c.x - this.safeZoneX, c.y - this.safeZoneY);
        if (dZone > this.safeZoneRadius) {
          c.dangerDamageTick += dt;
          if (c.dangerDamageTick >= 0.45) {
            c.dangerDamageTick = 0;
            const stormDmg = 9 + this.zonePhase * 5;
            c.takeDirectDamage(stormDmg);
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

    // 7. Update landmarks, hotspots, projectiles, crimson aura, Tier-2 awakenings, Boss red-zone skills, relic manhunt & sword rain
    this.updateLandmarks(dt);
    this.updateMapHotspots(dt);
    this.updateProjectiles(dt);
    this.updateCrimsonBurnAura(dt);
    this.updateAwakeningEffects(dt);
    this.updateFireZones(dt);
    this.updateBossSkills(dt);
    this.updateBossTelegraphs(dt);
    this.updateRelicState(dt);
    this.updateEquippedArtifacts(dt);
    this.updateWildBeasts(dt);
    this.updateSquadBeasts(dt);
    this.updateSwordRain(dt);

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

    // 10. Check survival victory & Final Showdown (<= 3 cultivators remaining!)
    if (this.mode === 'survival' && this.player?.alive) {
      const aliveCount = this.cultivators.filter((c) => c.alive).length;
      if (aliveCount <= 1) {
        this.victoryCinematicTimer = 0.85;
        this.joystick?.setEnabled(false);
        this.spawnShockwave(this.player.x, this.player.y, 0xffe46b, 4.4);
        this.spawnShockwave(this.player.x, this.player.y, 0xffffff, 2.8);
        this.spawnSparkBurst(this.player.x, this.player.y, 0xffe478, 28);
        this.cameras.main.shake(260, 0.008);
        this.setEventBanner('问道称尊！', '八荒唯我独尊', '#ffe46b', 1.2);
        this.emitHud();
        return;
      }
      if (aliveCount <= 3 && !this.finalShowdownActive && this.elapsedSec > 16) {
        this.finalShowdownActive = true;
        soundEngine.playEventHorn();
        this.setEventBanner('决赛时刻', '技能急速+35% · 斩杀高额回血', '#ff5c7a', 5.5);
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
      } else if (ev.type === 'iceHit') {
        if (Math.random() <= pScale) {
          this.spawnSparkBurst(ev.x, ev.y, 0x62f4ff, Math.max(3, Math.round(5 * pScale)));
        }
        // 霜火同源印: Ice hits ignite nearby enemy blades & sear enemy HP!
        if (ev.involvesPlayer && this.hasRelic('dual_element') && this.dualElementBurnCd <= 0) {
          this.dualElementBurnCd = 0.28;
          this.spawnSparkBurst(ev.x, ev.y, 0xff6b2b, 6);
          for (const c of this.cultivators) {
            if (!this.matchRunning || !c.alive || c.isPlayer) continue;
            if (Math.hypot(c.x - ev.x, c.y - ev.y) < 130) {
              for (let si = 0; si < Math.min(3, c.formation.swords.length); si++) {
                c.formation.swords[si].burnTimer = Math.max(c.formation.swords[si].burnTimer, 2.4);
              }
              const burnDmg = 10 + (this.player?.realmIndex ?? 0) * 4;
              c.takeDirectDamage(burnDmg);
              if (showDmg) {
                this.spawnDamageText(c.x, c.y - 22, `🔥-${burnDmg}`, '#ff8a4c');
              }
              if (c.hp <= 0 && c.alive) {
                c.alive = false;
                this.handleCultivatorDeath(c, this.player);
              }
              break;
            }
          }
        }
      } else if (ev.type === 'fireHit') {
        if (Math.random() <= pScale) {
          this.spawnSparkBurst(ev.x, ev.y, 0xff6b2b, Math.max(3, Math.round(5 * pScale)));
        }
        if (ev.involvesPlayer && this.hasRelic('dual_element')) {
          for (const c of this.cultivators) {
            if (c.alive && !c.isPlayer && Math.hypot(c.x - ev.x, c.y - ev.y) < 120) {
              c.applyChill(1.6);
              break;
            }
          }
        }
      } else if (ev.type === 'heavyHit') {
        if (Math.random() <= pScale * 0.7) {
          this.spawnShockwave(ev.x, ev.y, 0xffd04d, 0.72);
        }
      } else if (ev.type === 'vampireOrb' && ev.x2 !== undefined && ev.y2 !== undefined) {
        this.spawnVampireOrb(ev.x, ev.y, ev.x2, ev.y2);
        if (showDmg && ev.damage && ev.damage >= 4 && ev.involvesPlayer) {
          this.spawnDamageText(ev.x2, ev.y2 - 22, `+${ev.damage}`, '#6bffb8');
        }
      } else if (ev.type === 'bodyHit') {
        if (ev.involvesPlayer) {
          if (ev.isCrit && ev.color !== 0xff4d6d) {
            this.matchCritHits += 1;
            soundEngine.playCritHit();
          } else {
            soundEngine.playClash(1.4);
          }
          this.cameras.main.shake(80, 0.003);
        }
        // 玄龟反甲壳 relic (45%) & 白无瑕 太极护盾 (65%) damage reflection!
        const hasTaijiReflect =
          this.player?.alive &&
          this.player.character?.signatureId === 'taiji_mirror' &&
          this.player.shieldActive;
        const reflectRatio =
          (this.hasRelic('thorn_shell') ? 0.45 : 0) + (hasTaijiReflect ? 0.65 : 0);
        if (
          this.player?.alive &&
          ev.damage &&
          reflectRatio > 0 &&
          Math.hypot(ev.x - this.player.x, ev.y - this.player.y) < 60 &&
          (ev.color === 0xff4d6d || (ev.shieldBlocked ?? 0) > 0)
        ) {
          const reflectDmg = Math.max(8, Math.round(ev.damage * Math.min(1.0, reflectRatio)));
          let nearestAttacker: CultivatorEntity | null = null;
          let bestD = 220;
          for (const c of this.cultivators) {
            if (!c.alive || c.isPlayer) continue;
            const d = Math.hypot(c.x - this.player.x, c.y - this.player.y);
            if (d < bestD) {
              bestD = d;
              nearestAttacker = c;
            }
          }
          if (nearestAttacker) {
            nearestAttacker.takeDirectDamage(reflectDmg);
            nearestAttacker.triggerHitFlash();
            this.spawnShockwave(this.player.x, this.player.y, hasTaijiReflect ? 0xffe38c : 0x7ef7a8, 0.9);
            if (showDmg) {
              this.spawnDamageText(
                nearestAttacker.x,
                nearestAttacker.y - 24,
                `${hasTaijiReflect ? '☯反震' : '反伤'}-${reflectDmg}`,
                hasTaijiReflect ? '#ffe896' : '#7ef7a8'
              );
            }
            if (nearestAttacker.hp <= 0 && nearestAttacker.alive) {
              nearestAttacker.alive = false;
              this.handleCultivatorDeath(nearestAttacker, this.player);
            }
          }
        }
        if (showDmg && ev.damage && ev.involvesPlayer) {
          const isBlocked = (ev.shieldBlocked ?? 0) > 0;
          this.spawnDamageText(
            ev.x,
            ev.y - 16,
            isBlocked ? `盾-${ev.damage}` : ev.isCrit ? `💥暴击-${ev.damage}` : `-${ev.damage}`,
            isBlocked ? '#7ef6ff' : ev.color === 0xff4d6d ? '#ff627d' : ev.isCrit ? '#ff9d3b' : '#ffe07d'
          );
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
    // 替死草人 (phoenix_doll) relic: cheat death ONCE, heal 45% HP & blast nearby foes back!
    if (victim.isPlayer && this.hasRelic('phoenix_doll') && !this.phoenixUsed) {
      this.phoenixUsed = true;
      this.ownedRelics = this.ownedRelics.filter((r) => r !== 'phoenix_doll');
      victim.alive = true;
      victim.hp = Math.max(20, Math.round(victim.maxHp * 0.45));
      victim.shieldHp = Math.round(victim.maxHp * 0.25);
      victim.shieldMaxHp = Math.max(victim.shieldMaxHp, victim.shieldHp);
      victim.shieldTimer = 2.4;
      this.spawnShockwave(victim.x, victim.y, 0xffe46b, 3.6);
      this.spawnSparkBurst(victim.x, victim.y, 0xffe066, 22);
      soundEngine.playBreakthrough();
      this.cameras.main.shake(240, 0.008);
      for (const c of this.cultivators) {
        if (!c.alive || c.isPlayer) continue;
        const dx = c.x - victim.x;
        const dy = c.y - victim.y;
        const d = Math.hypot(dx, dy);
        if (d < 340 && d > 1) {
          c.applyKnockback((dx / d) * 320, (dy / d) * 320);
        }
      }
      gameBridge.emit('toast', {
        text: '替死草人发动 · 死里逃生！',
        subtext: '回复45%气血并震退敌阵',
        accent: '#ffe066',
      });
      return;
    }

    // Dramatic burst of victim's swords outward, magnetically curving into the killer!
    const wasLeader = victim.isLeader && !victim.isPlayer;
    const hadRelic = victim.hasRelic;
    const dropBonusRate = killer ? killer.devourBonusRate : 1;
    const swords = victim.formation.swords;
    const baseDrops = swords.length + (victim.isBoss ? 14 : 3) + (wasLeader ? 5 : 0) + (hadRelic ? 4 : 0);
    const dropCount = Math.min(52, Math.max(4, Math.round(baseDrops * dropBonusRate)));

    for (let i = 0; i < dropCount; i++) {
      const isBossDivine = victim.isBoss && i === 0;
      const isRelicBonus = hadRelic && i < 2;
      const isBountyBonus = wasLeader && i < 5;
      const src = swords[i % Math.max(1, swords.length)];
      const q: QualityTier = isBossDivine
        ? 6
        : isRelicBonus
          ? (i === 0 ? 6 : 5)
          : isBountyBonus
            ? rollQualityTier(1.7, 3, 5)
            : src
              ? src.quality
              : rollQualityTier(victim.isBoss ? 1.8 : 0.4, victim.isBoss ? 3 : 0, victim.isBoss ? 6 : 4);
      const el: SwordElement =
        isBossDivine || isRelicBonus || isBountyBonus
          ? rollSwordElement(0.75)
          : src
            ? src.element
            : rollSwordElement(0.2);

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

    // If Relic Holder falls, transfer 八荒神剑 to the killer (keeping the thrilling map-wide manhunt alive!)
    if (hadRelic) {
      victim.relicTimer = 0;
      if (killer && killer.alive) {
        killer.relicTimer = 22;
        killer.relicAwarded = false;
        killer.formation.refreshStats(killer.getStatModifiers());
        this.spawnShockwave(killer.x, killer.y, 0xffd84d, 3.0);
        soundEngine.playEventHorn();
        this.setEventBanner(
          `神器易主 · ${killer.name}`,
          killer.isPlayer ? '坚持 22 秒登顶武林盟主！' : '击杀持有者抢夺八荒神剑！',
          '#ffd84d',
          5.5
        );
      }
    }

    this.spawnShockwave(victim.x, victim.y, victim.isBoss ? 0xff4d6d : 0xffd859, victim.isBoss ? 3.2 : 2.1);
    this.spawnSparkBurst(victim.x, victim.y, 0xffd859, 16);

    if (killer && killer.alive) {
      killer.onKillEnemy(this.finalShowdownActive);
      gameBridge.emit('killFeed', {
        killer: killer.isPlayer ? '你' : killer.name,
        victim: victim.isPlayer ? '你' : victim.name,
        killerIsPlayer: killer.isPlayer,
        victimIsBoss: victim.isBoss,
        isRelicTransfer: hadRelic,
      });
      if (killer.isPlayer) {
        this.hitstopTimer = victim.isBoss ? 0.075 : 0.045;
        if (victim.isBoss) {
          this.spawnShockwave(victim.x, victim.y, 0xffe46b, 4.0);
        }
        this.killStreak += 1;
        this.matchMaxStreak = Math.max(this.matchMaxStreak, this.killStreak);
        this.killStreakTimer = 12;

        // Earn Soul Coins (战功灵魄) for Wandering Merchant (+ 招财金蟾 bonus!)
        const toadLv = this.getArtifactLv('golden_toad');
        const toadBonus = toadLv > 0 ? 4 + toadLv * 2 : 0;
        this.addSoulCoins((victim.isBoss ? 50 : wasLeader ? 32 : 18) + toadBonus);

        // 噬魂魔戒 (kill_giant) relic: permanent +6% atk & +12 maxHp per kill!
        if (this.hasRelic('kill_giant')) {
          killer.atkMult += 0.06;
          killer.maxHp += 12;
          killer.healHp(12);
          killer.formation.refreshStats(killer.getStatModifiers());
        }
        // 贪婪聚财印 (greed_seal) relic: bonus high-tier blade drop on kill!
        if (this.hasRelic('greed_seal')) {
          this.spawnRandomGroundSword(
            victim.x,
            victim.y,
            rollQualityTier(1.7, 3, 5),
            rollSwordElement(0.75),
            true,
            killer.id
          );
        }

        soundEngine.playKillDevour();
        if (victim.isBoss) {
          soundEngine.playVoice('kill_boss', 5, 0);
        } else if (this.killStreak >= 5 || killer.kills >= 5) {
          soundEngine.playVoice('kill_5', 4, 1400);
        } else if (this.killStreak >= 3 || killer.kills >= 3) {
          soundEngine.playVoice('kill_3', 4, 1400);
        } else if (this.killStreak === 2 || killer.kills === 2) {
          soundEngine.playVoice('kill_2', 3, 1400);
        } else {
          soundEngine.playVoice('kill_1', 3, 1400);
        }
        soundEngine.vibrate([25, 25, 45]);
        this.cameras.main.shake(220, 0.0085);

        if (this.killStreak >= 2) {
          const streakMeta =
            this.killStreak >= 5
              ? { title: '无双绝世', accent: '#ff5268' }
              : this.killStreak === 4
                ? { title: '四海震服', accent: '#ff8a3d' }
                : this.killStreak === 3
                  ? { title: '三连斩', accent: '#ffd44f' }
                  : { title: '双斩', accent: '#ffe484' };
          gameBridge.emit('killstreak', {
            count: this.killStreak,
            title: streakMeta.title,
            accent: streakMeta.accent,
          });
        }

        gameBridge.emit('toast', {
          text: victim.isBoss
            ? `斩杀剑皇 · 必爆神品神兵！`
            : hadRelic
              ? `夺得神器 · 斩杀 ${victim.name}！`
              : wasLeader
                ? `斩落天骄 · 悬赏 +${dropCount}兵`
                : `斩杀 ${victim.name} · +${dropCount}兵`,
          accent: victim.isBoss ? '#ff4d6d' : hadRelic || wasLeader ? '#ffe066' : '#ffd859',
        });
      }
    }

    // Rising jade-gold spirit silhouette dissipation when an enemy falls
    const spirit = this.add
      .image(victim.x, victim.y - 8, victim.getBodyTextureKey())
      .setDepth(19)
      .setScale(victim.getBodyScale())
      .setAlpha(0.75)
      .setTint(victim.isBoss ? 0xff758f : 0xa8ffea);
    this.tweens.add({
      targets: spirit,
      y: victim.y - 54,
      scaleX: victim.getBodyScale() * 1.24,
      scaleY: victim.getBodyScale() * 1.24,
      alpha: 0,
      duration: 340,
      ease: 'Cubic.Out',
      onComplete: () => spirit.destroy(),
    });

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
          const { synthesized, realmUp, newSynergies } = collector.addSword(loot.quality, loot.element, loot.stack);
          collector.swordsDevoured += loot.stack;

          if (collector.isPlayer) {
            saveManager.recordDiscovery(loot.quality, loot.element);
            soundEngine.playPickup(loot.quality);
            // 聚宝乾坤葫 (copy_gourd) relic: 28% chance to clone any picked-up sword!
            if (this.hasRelic('copy_gourd') && Math.random() < 0.28) {
              const dup = collector.addSword(loot.quality, loot.element, 1);
              this.announceSynergies(dup.newSynergies);
              this.spawnDamageText(collector.x - 16, collector.y - 30, '葫芦复制+1!', '#62f0d4');
            }
            this.announceSynergies(newSynergies);
            if (synthesized.length > 0) {
              const highest = synthesized[synthesized.length - 1];
              const qCfg = getQuality(highest.toTier);
              saveManager.recordDiscovery(highest.toTier, highest.element);
              soundEngine.playSynthesis();
              if (highest.toTier >= 3) {
                soundEngine.playVoice('synth_high', 3, 3200);
                this.spawnShockwave(collector.x, collector.y, 0xfff4c2, 2.3);
                this.spawnDamageText(collector.x, collector.y - 36, `凝练 · ${qCfg.name}!`, qCfg.colorHex);
              }
              // Lin Qingxuan signature: 青莲聚灵 — heal 10% max HP on every 4-in-1 synthesis!
              if (collector.character?.signatureId === 'lotus_heal') {
                const healAmt = Math.round(collector.maxHp * 0.1);
                collector.healHp(healAmt);
                this.spawnShockwave(collector.x, collector.y, 0x62f5c0, 1.3);
                this.spawnDamageText(collector.x + 14, collector.y - 22, `🌿+${healAmt}`, '#62f5c0');
              }
              const pearlLv = this.getArtifactLv('spirit_pearl');
              if (pearlLv > 0) {
                const pct = 0.06 + pearlLv * 0.02;
                const pHeal = Math.round(collector.maxHp * pct);
                collector.healHp(pHeal);
                collector.shieldMaxHp = Math.max(collector.shieldMaxHp, Math.round(collector.maxHp * 0.45));
                collector.shieldHp = Math.min(collector.shieldMaxHp, collector.shieldHp + pHeal);
                collector.shieldTimer = Math.max(collector.shieldTimer, 2.2);
              }
              this.spawnShockwave(collector.x, collector.y, qCfg.colorInt, 1.6);
              gameBridge.emit('toast', {
                text: `凝练 · ${qCfg.name}神兵`,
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

  private getPlayerSynergyProgress(): Array<{
    name: string;
    count: number;
    threshold: number;
    color: string;
    active: boolean;
  }> {
    if (!this.player) return [];
    const counts: Partial<Record<SwordElement, number>> = {};
    for (const s of this.player.formation.swords) {
      counts[s.element] = (counts[s.element] ?? 0) + Math.max(1, s.stack);
    }
    return SYNERGIES.map((syn) => {
      const count = counts[syn.element] ?? 0;
      const tier1Done = count >= syn.threshold;
      const tier2Done = count >= syn.awakenedThreshold;
      return {
        name: tier1Done ? `觉醒·${syn.awakenedName}` : syn.name,
        count,
        threshold: tier1Done ? syn.awakenedThreshold : syn.threshold,
        color: syn.color,
        active: tier2Done,
      };
    })
      .filter((x) => x.count > 0)
      .sort((a, b) => Number(b.active) - Number(a.active) || b.count / b.threshold - a.count / a.threshold)
      .slice(0, 3);
  }

  private computeBreakthroughChoiceHints(choices: Array<{ id: string; applyKey: (typeof TALENTS)[number]['applyKey'] }>): Record<string, BreakthroughChoiceHint> {
    if (!this.player) return {};
    const counts: Partial<Record<SwordElement, number>> = {};
    for (const s of this.player.formation.swords) {
      counts[s.element] = (counts[s.element] ?? 0) + Math.max(1, s.stack);
    }
    const heroEl = this.player.character?.elementBonus?.element;
    const hints: Record<string, BreakthroughChoiceHint> = {};
    for (const c of choices) {
      const h = evaluateTalentSynergyHint(c, counts, heroEl);
      if (h) hints[c.id] = h;
    }
    return hints;
  }

  private handleRerollBreakthrough(): void {
    if (!this.player || !this.waitingForTalent || this.breakthroughRerollsLeft <= 0) return;
    const realm = REALMS[this.breakthroughRealmIndex];
    if (!realm) return;

    this.breakthroughRerollsLeft -= 1;
    let choices = rollTalentChoices(this.player.talentStacks, 3, this.breakthroughRealmIndex);
    // Try up to 3 rolls to avoid repeating identical set
    for (let attempt = 0; attempt < 3; attempt++) {
      const allSame = choices.every((c) => this.lastBreakthroughIds.includes(c.id));
      if (!allSame) break;
      choices = rollTalentChoices(this.player.talentStacks, 3, this.breakthroughRealmIndex);
    }
    this.lastBreakthroughIds = choices.map((c) => c.id);
    soundEngine.playSynthesis();

    gameBridge.emit('breakthrough', {
      realmName: realm.name,
      realmTitle: realm.title,
      realmColor: realm.colorHex,
      choices,
      choiceHints: this.computeBreakthroughChoiceHints(choices),
      rerollsLeft: this.breakthroughRerollsLeft,
      synergyProgress: this.getPlayerSynergyProgress(),
    });
  }

  private triggerPlayerBreakthrough(realmIndex: number): void {
    if (!this.player || this.victoryCinematicTimer > 0) return;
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
        this.breakthroughRealmIndex = realmIndex;
        this.breakthroughRerollsLeft = 1;
        this.lastBreakthroughIds = choices.map((c) => c.id);
        this.joystick?.reset();
        gameBridge.emit('breakthrough', {
          realmName: realm.name,
          realmTitle: realm.title,
          realmColor: realm.colorHex,
          choices,
          choiceHints: this.computeBreakthroughChoiceHints(choices),
          rerollsLeft: this.breakthroughRerollsLeft,
          synergyProgress: this.getPlayerSynergyProgress(),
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
    const diffCfg = DIFFICULTIES[this.difficulty];
    if (this.safeZoneShrinking) {
      const shrinkSpeed = (24 + this.zonePhase * 5) * diffCfg.zoneSpeedMult;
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
        this.setEventBanner(`第 ${this.zonePhase} 重缩圈`, '', '#ff5e78', 5);
      }
    }
  }

  private updateEndlessSpawns(dt: number): void {
    // Endless Sword Tribulation Wave progression every 45s with milestone rewards!
    const expectedWave = 1 + Math.floor(this.elapsedSec / 45);
    if (expectedWave > this.endlessTribulationWave && this.player?.alive) {
      this.endlessTribulationWave = expectedWave;
      const healAmt = Math.round(this.player.maxHp * 0.2);
      this.player.healHp(healAmt);
      this.addSoulCoins(18);
      this.swordRainTimer = Math.max(this.swordRainTimer, 4.5);
      this.swordRainTick = 0.2;
      this.spawnShockwave(this.player.x, this.player.y, 0xffe478, 2.8);
      soundEngine.playEventHorn();
      this.setEventBanner(
        `无尽剑劫 · 第 ${this.endlessTribulationWave} 重`,
        `渡劫嘉奖 +18灵魄 · 回血20% · 高阶剑雨降临`,
        '#ffe066',
        5.2
      );
    }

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
      this.endlessBossTimer = DIFFICULTIES[this.difficulty].bossIntervalSec;
      const scaleLv = Math.min(6, 1 + Math.floor(this.elapsedSec / 45));
      const bossNames = ['太虚剑尊', '血煞剑皇', '九霄雷帝', '幽冥剑圣'];
      const name = bossNames[Math.floor(Math.random() * bossNames.length)];
      this.spawnAICultivator(name, scaleLv, true);
      soundEngine.playEventHorn();
      soundEngine.playVoice('event_boss', 4, 1500);
      this.setEventBanner(`剑尊降临 · ${name}`, '', '#ff4d6d', 6);
    }
  }

  private updateWorldEvents(dt: number): void {
    if (this.activeEventBanner) {
      this.activeEventBanner.ttl -= dt;
      if (this.activeEventBanner.ttl <= 0) {
        this.activeEventBanner = null;
      }
    }

    this.merchantSpawnTimer -= dt;
    const hasMerchant = this.landmarks.some((l) => l.active && l.kind === 'merchant');
    if (this.merchantSpawnTimer <= 0 && !hasMerchant) {
      this.merchantSpawnTimer = 46;
      const ma = Math.random() * Math.PI * 2;
      const md = Math.min(this.safeZoneRadius * 0.52, 420 + Math.random() * 260);
      const mx = this.safeZoneX + Math.cos(ma) * md;
      const my = this.safeZoneY + Math.sin(ma) * md;
      const sprite = this.add.image(mx, my, 'prop_merchant').setDepth(7).setScale(0.92);
      const label = this.add
        .text(mx, my - 56, '云游仙商', {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffe07d',
          stroke: '#361408',
          strokeThickness: 3,
          resolution: RENDER_DPR,
        })
        .setOrigin(0.5)
        .setDepth(20);
      this.landmarks.push({
        id: this.nextLandmarkId++,
        kind: 'merchant',
        x: mx,
        y: my,
        active: true,
        hp: 100,
        maxHp: 100,
        ttl: 44,
        sprite,
        label,
      });
      this.spawnShockwave(mx, my, 0xffd859, 2.2);
      gameBridge.emit('toast', {
        text: '云游仙商现身！',
        subtext: '靠近可购规则遗物或血契交易',
        accent: '#ffe07d',
      });
    }

    this.worldEventTimer -= dt;
    // Guaranteed first Eight-Wastelands Relic drop around 38s if none active yet!
    const hasRelicActive =
      this.landmarks.some((l) => l.active && l.kind === 'relic') ||
      this.cultivators.some((c) => c.alive && c.hasRelic);
    const forceRelicSpawn = !this.relicSpawnedThisMatch && !hasRelicActive && this.elapsedSec >= 38;
    if (!forceRelicSpawn && this.worldEventTimer > 0) return;
    if (!forceRelicSpawn) {
      this.worldEventTimer = 25 + Math.random() * 9;
    }

    if (!forceRelicSpawn && this.landmarks.length >= 2) return;

    const roll = Math.random();
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.random() * Math.max(200, this.safeZoneRadius * 0.58);
    const ex = this.safeZoneX + Math.cos(angle) * dist;
    const ey = this.safeZoneY + Math.sin(angle) * dist;

    if (forceRelicSpawn || (!hasRelicActive && roll >= 0.82)) {
      this.relicSpawnedThisMatch = true;
      const sprite = this.add
        .image(ex, ey, getSwordTextureKey(6, 'thunder'))
        .setDepth(8)
        .setScale(0.42);
      const label = this.add
        .text(ex, ey - 54, '★八荒神剑★', {
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#ffe46b',
          stroke: '#3a1406',
          strokeThickness: 3.5,
          resolution: RENDER_DPR,
        })
        .setOrigin(0.5)
        .setDepth(21);
      this.landmarks.push({
        id: this.nextLandmarkId++,
        kind: 'relic',
        x: ex,
        y: ey,
        active: true,
        hp: 100,
        maxHp: 100,
        ttl: 50,
        sprite,
        label,
      });
      this.spawnShockwave(ex, ey, 0xffd84d, 3.6);
      this.spawnShockwave(ex, ey, 0xff5268, 2.4);
      soundEngine.playEventHorn();
      soundEngine.playVoice('event_divine', 4, 2000);
      this.setEventBanner('八荒神剑降世！', '抢夺神器获+30%战力 · 全图通缉', '#ffe066', 6);
      return;
    }

    if (roll < 0.30) {
      // Spawn Spirit Chest
      const sprite = this.add.image(ex, ey, 'landmark_chest').setDepth(7).setScale(0.9);
      const label = this.add
        .text(ex, ey - 42, '秘境神匣', {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffd859',
          stroke: '#08121a',
          strokeThickness: 3,
          resolution: RENDER_DPR,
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
      this.setEventBanner('秘境神匣降临', '', '#ffd859', 5);
    } else if (roll < 0.6) {
      // Spawn Ancient Sword Tomb
      const sprite = this.add.image(ex, ey, 'landmark_tomb').setDepth(5).setScale(1.0);
      const label = this.add
        .text(ex, ey - 56, '上古剑冢', {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#5ee8dc',
          stroke: '#08121a',
          strokeThickness: 3,
          resolution: RENDER_DPR,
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
      this.setEventBanner('上古剑冢现世', '', '#5ee8dc', 5);
    } else if (roll < 0.85) {
      // Trigger dramatic Sword Rain event across the active safe zone!
      this.swordRainTimer = 8.0;
      this.swordRainTick = 0.15;
      soundEngine.playEventHorn();
      this.setEventBanner('天降剑雨', '金圈预警 · 抢夺高阶神兵', '#ffe066', 5);
    } else {
      // Rare Immortal/Divine sword drop
      const tier: QualityTier = this.elapsedSec > 95 && Math.random() < 0.35 ? 6 : 5;
      const el = rollSwordElement(0.65);
      this.spawnRandomGroundSword(ex, ey, tier, el, true);
      this.spawnShockwave(ex, ey, getQuality(tier).colorInt, 2.5);
      soundEngine.playEventHorn();
      soundEngine.playVoice('event_divine', 4, 2000);
      this.setEventBanner(`${getQuality(tier).name}神兵现世`, '', getQuality(tier).colorHex, 5);
    }
  }

  private updateLandmarks(dt: number): void {
    for (let i = this.landmarks.length - 1; i >= 0; i--) {
      const lm = this.landmarks[i];
      lm.ttl -= dt;
      lm.sprite.rotation += dt * (lm.kind === 'tomb' ? 0.3 : lm.kind === 'relic' ? 1.4 : 0);

      let expired = lm.ttl <= 0;

      for (const c of this.cultivators) {
        if (!c.alive) continue;
        const d = Math.hypot(c.x - lm.x, c.y - lm.y);
        if (lm.kind === 'merchant') {
          if (c.isPlayer && d < c.formation.outerRadius + 42 && !this.waitingForMerchant) {
            this.openMerchant();
            expired = true;
            break;
          }
          continue;
        }
        if (lm.kind === 'relic' && d < c.formation.outerRadius + 36) {
          c.relicTimer = 25;
          c.relicAwarded = false;
          const el = rollSwordElement(0.9);
          const res = c.addSword(6, el, 1);
          c.formation.refreshStats(c.getStatModifiers());
          this.spawnShockwave(lm.x, lm.y, 0xffd84d, 3.5);
          this.spawnSparkBurst(lm.x, lm.y, 0xffe478, 20);
          soundEngine.playEventHorn();
          soundEngine.playBreakthrough();
          if (c.isPlayer) {
            saveManager.recordDiscovery(6, el);
            this.announceSynergies(res.newSynergies);
            this.cameras.main.shake(220, 0.008);
            this.spawnDamageText(c.x, c.y - 42, '★夺得八荒神剑！', '#ffe46b');
            if (res.realmUp !== null) {
              this.triggerPlayerBreakthrough(res.realmUp);
            }
          }
          this.setEventBanner(
            `神器归属 · ${c.name}`,
            c.isPlayer ? '全图AI围剿中 · 坚持25秒封盟主！' : '全图通缉 · 击杀可抢夺神剑！',
            '#ffe066',
            6
          );
          expired = true;
          break;
        } else if (lm.kind === 'chest' && d < c.formation.outerRadius + 32) {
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
            this.matchChestsOpened += 1;
            soundEngine.playChestOpen();
            this.addSoulCoins(22);
            gameBridge.emit('toast', { text: '开启秘宝 · +9神兵 +22灵魄', accent: '#ffd859' });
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

  private updateMapHotspots(dt: number): void {
    // 1. Central Spirit-Gathering Plaza cycle (every 26s, lasts 12s)
    this.plazaTimer -= dt;
    if (!this.plazaActive && this.plazaTimer <= 0) {
      this.plazaActive = true;
      this.plazaTimer = 12;
      this.plazaSpawnTick = 0.2;
      this.centerBagua.setAlpha(0.58).setTint(0xffdf6b);
      this.plazaLabel.setVisible(true);
      this.spawnShockwave(0, 0, 0xffdf6b, 3.6);
      soundEngine.playEventHorn();
      this.setEventBanner('演武台聚灵', '中台涌现高阶神兵', '#ffe066', 4.2);
    } else if (this.plazaActive) {
      this.plazaSpawnTick -= dt;
      if (this.plazaSpawnTick <= 0) {
        this.plazaSpawnTick = 2.1;
        const a = Math.random() * Math.PI * 2;
        const r = 45 + Math.random() * 175;
        const q = rollQualityTier(1.4 + Math.min(0.8, this.elapsedSec / 120), 2, this.elapsedSec > 80 ? 5 : 4);
        const el = rollSwordElement(0.55);
        this.spawnRandomGroundSword(Math.cos(a) * r, Math.sin(a) * r, q, el, true, null, {
          vx: Math.cos(a) * 55,
          vy: Math.sin(a) * 55,
        });
        this.spawnShockwave(Math.cos(a) * r, Math.sin(a) * r, getQuality(q).colorInt, 1.15);
      }
      if (this.plazaTimer <= 0) {
        this.plazaActive = false;
        this.plazaTimer = 26;
        this.centerBagua.setAlpha(0.18).setTint(0xfff2c2);
        this.plazaLabel.setVisible(false);
      }
    }

    // 2. Wind Boost Arrays cooldown tick
    for (let i = 0; i < this.windPads.length; i++) {
      const wp = this.windPads[i];
      if (wp.cooldown > 0) {
        wp.cooldown = Math.max(0, wp.cooldown - dt);
        if (wp.cooldown <= 0) {
          wp.sprite.setAlpha(0.94).setScale(0.94);
        }
      }
    }

    // 3. Apply Healing Springs, Wind Boost Arrays & Plaza Spirit Buff to all alive cultivators
    for (let i = 0; i < this.cultivators.length; i++) {
      const c = this.cultivators[i];
      if (!c.alive) continue;

      // Plaza orbit boost while active
      c.plazaBuffActive = this.plazaActive && Math.hypot(c.x, c.y) < 250;

      // Healing Springs (HP regen + sword durability repair)
      c.inSpring = false;
      for (let s = 0; s < this.healingSprings.length; s++) {
        const sp = this.healingSprings[s];
        if (Math.hypot(c.x - sp.x, c.y - sp.y) < sp.radius) {
          c.inSpring = true;
          const healed = c.healInSpring(dt);
          if (c.isPlayer && c.springHealVfxCd <= 0 && (healed > 0.01 || c.hp < c.maxHp)) {
            c.springHealVfxCd = 0.68;
            const showAmt = Math.max(1, Math.round(c.maxHp * 0.14 * 0.68));
            this.spawnDamageText(c.x + (Math.random() - 0.5) * 20, c.y - 26, `+${showAmt}`, '#62f5c0');
          }
          break;
        }
      }

      // Wind Boost Arrays (2.8s speed & orbit surge)
      for (let w = 0; w < this.windPads.length; w++) {
        const wp = this.windPads[w];
        if (wp.cooldown > 0) continue;
        if (Math.hypot(c.x - wp.x, c.y - wp.y) < wp.radius) {
          c.windBoostTimer = 2.8;
          wp.cooldown = 8.0;
          wp.sprite.setAlpha(0.3).setScale(0.84);
          this.spawnShockwave(wp.x, wp.y, 0x7ef7e0, 1.75);
          if (c.isPlayer) {
            soundEngine.playDash();
            soundEngine.vibrate(14);
            gameBridge.emit('toast', { text: '御风加速 · 移速剑速↑', accent: '#7ef7e0' });
          }
          break;
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const showDmg = saveManager.get().settings.showDamageNumbers;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.ttl -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.sprite.setPosition(p.x, p.y);
      p.sprite.setAlpha(Math.min(1, p.ttl * 3));

      const owner =
        this.player?.id === p.ownerId
          ? this.player
          : (this.cultivators.find((c) => c.id === p.ownerId) ?? null);

      for (let j = 0; j < this.cultivators.length; j++) {
        if (!this.matchRunning) break;
        const target = this.cultivators[j];
        if (!target.alive || target.id === p.ownerId || p.hitIds.has(target.id)) continue;
        if (Math.hypot(target.x - p.x, target.y - p.y) < 42) {
          p.hitIds.add(target.id);
          const def = (target.shieldActive ? 0.55 : 1) * (target.compactMode ? 0.78 : 1);
          const dmg = Math.max(8, Math.round(p.damage * def));
          target.takeDirectDamage(dmg);
          target.triggerHitFlash();
          const mag = Math.max(1, Math.hypot(p.vx, p.vy));
          target.applyKnockback((p.vx / mag) * 145, (p.vy / mag) * 145);

          // Hero-specific projectile riders: Su Hanyue chills, Chi Yuan drains blood!
          if (owner?.character?.signatureId === 'frost_nova') {
            target.applyChill(2.0);
            this.spawnSparkBurst(target.x, target.y, 0x7ef7ff, 7);
          } else if (owner?.character?.signatureId === 'crimson_frenzy') {
            const drain = Math.max(4, Math.round(dmg * 0.32));
            owner.healHp(drain);
            this.spawnVampireOrb(target.x, target.y, owner.x, owner.y);
            this.spawnSparkBurst(target.x, target.y, 0xff445e, 7);
          } else {
            this.spawnSparkBurst(target.x, target.y, 0xffe066, 6);
          }

          if (owner?.isPlayer) {
            soundEngine.playClash(1.2);
            if (showDmg) {
              this.spawnDamageText(target.x, target.y - 22, `-${dmg}`, owner.character?.primaryHex ?? '#ffe066');
            }
          }
          if (target.hp <= 0 && target.alive) {
            target.alive = false;
            this.handleCultivatorDeath(target, owner);
          }
        }
      }

      if (p.ttl <= 0 || Math.hypot(p.x, p.y) > this.mapRadius + 80) {
        p.sprite.destroy();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateCrimsonBurnAura(dt: number): void {
    if (!this.player?.alive || !this.player.burstActive) return;
    if (this.player.character?.signatureId !== 'crimson_frenzy') return;
    this.crimsonBurnTick -= dt;
    if (this.crimsonBurnTick > 0) return;
    this.crimsonBurnTick = 0.55;

    const showDmg = saveManager.get().settings.showDamageNumbers;
    const auraRadius = 285;
    this.spawnShockwave(this.player.x, this.player.y, 0xff3b54, 2.55);
    const burnDmg = 18 + this.player.realmIndex * 7;

    for (const t of this.cultivators) {
      if (!this.matchRunning) break;
      if (!t.alive || t.isPlayer) continue;
      if (Math.hypot(t.x - this.player.x, t.y - this.player.y) <= auraRadius) {
        const def = (t.shieldActive ? 0.55 : 1) * (t.compactMode ? 0.78 : 1);
        const dmg = Math.max(7, Math.round(burnDmg * def));
        t.takeDirectDamage(dmg);
        t.triggerHitFlash();
        this.spawnSparkBurst(t.x, t.y, 0xff5a2b, 6);
        const healAmt = Math.max(3, Math.round(dmg * 0.35));
        this.player.healHp(healAmt);
        this.spawnVampireOrb(t.x, t.y, this.player.x, this.player.y);
        if (showDmg) {
          this.spawnDamageText(t.x, t.y - 20, `🔥-${dmg}`, '#ff7849');
        }
        if (t.hp <= 0 && t.alive) {
          t.alive = false;
          this.handleCultivatorDeath(t, this.player);
        }
      }
    }
  }

  /**
   * Tier 2 Elemental Awakening active world effects (二阶终极流派觉醒):
   * - 九天引雷阵 (8雷): Auto sky lightning bolt + chain jump every 2.2s
   * - 绝对零度域 (8冰): Permanent 215px frost domain chilling & damaging nearby foes every 0.85s
   * - 红莲业火轮 (8火): Moving drops burning flame patches scorching enemies
   * - 不动明王阵 (7重): Periodic golden knockback pulse every 2.8s (plus passive 20% DR + CC immunity)
   */
  private updateAwakeningEffects(dt: number): void {
    const p = this.player;
    if (!p?.alive) return;
    const showDmg = saveManager.get().settings.showDamageNumbers;

    // 1. 九天引雷阵 (Thunder Tier 2)
    if (p.hasAwakened('thunder_array')) {
      this.awakenThunderTick -= dt;
      if (this.awakenThunderTick <= 0) {
        let nearest: CultivatorEntity | null = null;
        let bestD = 370;
        for (const c of this.cultivators) {
          if (!c.alive || c.isPlayer) continue;
          const d = Math.hypot(c.x - p.x, c.y - p.y);
          if (d < bestD) {
            bestD = d;
            nearest = c;
          }
        }
        if (nearest) {
          this.awakenThunderTick = 2.2;
          const baseDmg = 38 + p.realmIndex * 10;
          const dmg = Math.max(14, Math.round(baseDmg * (nearest.shieldActive ? 0.55 : 1)));
          this.spawnSkyLightningPillar(nearest.x, nearest.y);
          nearest.takeDirectDamage(dmg);
          nearest.triggerHitFlash();
          if (showDmg) this.spawnDamageText(nearest.x, nearest.y - 26, `⚡-${dmg}`, '#9cd8ff');
          // Chain jump to a 2nd nearby enemy
          for (const other of this.cultivators) {
            if (!other.alive || other.isPlayer || other.id === nearest.id) continue;
            if (Math.hypot(other.x - nearest.x, other.y - nearest.y) <= 210) {
              const chainDmg = Math.max(10, Math.round(dmg * 0.65));
              this.spawnLightningArc(nearest.x, nearest.y, other.x, other.y);
              other.takeDirectDamage(chainDmg);
              other.triggerHitFlash();
              if (showDmg) this.spawnDamageText(other.x, other.y - 22, `⚡-${chainDmg}`, '#b894ff');
              if (other.hp <= 0 && other.alive) {
                other.alive = false;
                this.handleCultivatorDeath(other, p);
              }
              break;
            }
          }
          if (nearest.hp <= 0 && nearest.alive) {
            nearest.alive = false;
            this.handleCultivatorDeath(nearest, p);
          }
        } else {
          this.awakenThunderTick = 0.35;
        }
      }
    }

    // 2. 绝对零度域 (Ice Tier 2)
    if (p.hasAwakened('ice_array')) {
      this.awakenIceTick -= dt;
      if (this.awakenIceTick <= 0) {
        this.awakenIceTick = 0.85;
        const frostDmg = 15 + p.realmIndex * 5;
        for (const t of this.cultivators) {
          if (!this.matchRunning) break;
          if (!t.alive || t.isPlayer) continue;
          if (Math.hypot(t.x - p.x, t.y - p.y) <= 215) {
            t.applyChill(2.0);
            const dmg = Math.max(6, Math.round(frostDmg * (t.shieldActive ? 0.55 : 1)));
            t.takeDirectDamage(dmg);
            t.triggerHitFlash();
            this.spawnSparkBurst(t.x, t.y, 0x6cf5ff, 4);
            if (showDmg) this.spawnDamageText(t.x, t.y - 20, `❄️-${dmg}`, '#7ef7ff');
            if (t.hp <= 0 && t.alive) {
              t.alive = false;
              this.handleCultivatorDeath(t, p);
            }
          }
        }
      }
    }

    // 3. 红莲业火轮 (Fire Tier 2) — leave sizzling fire trail patches behind while moving!
    if (p.hasAwakened('fire_array')) {
      this.awakenFireDropTick -= dt;
      const moving = Math.hypot(p.vx, p.vy) > 30 || p.dashing;
      if (this.awakenFireDropTick <= 0 && moving && this.fireZones.length < 8) {
        this.awakenFireDropTick = 0.42;
        const sprite = this.add
          .arc(p.x, p.y + 6, 54, 0, 360, false, 0xff4d1f, 0.24)
          .setStrokeStyle(2.4, 0xffaa3b, 0.78)
          .setDepth(4);
        this.fireZones.push({
          x: p.x,
          y: p.y + 6,
          radius: 56,
          ownerId: p.id,
          ttl: 2.8,
          maxTtl: 2.8,
          tick: 0.15,
          sprite,
        });
      }
    }

    // 4. 不动明王阵 (Heavy Tier 2) — periodic golden shockwave pushing close attackers away!
    if (p.hasAwakened('heavy_array')) {
      this.awakenHeavyTick -= dt;
      if (this.awakenHeavyTick <= 0) {
        let hitAny = false;
        const pulseDmg = 14 + p.realmIndex * 4;
        for (const t of this.cultivators) {
          if (!this.matchRunning) break;
          if (!t.alive || t.isPlayer) continue;
          const dx = t.x - p.x;
          const dy = t.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d <= 210) {
            hitAny = true;
            if (d > 1) t.applyKnockback((dx / d) * 215, (dy / d) * 215);
            t.takeDirectDamage(pulseDmg);
            t.triggerHitFlash();
            if (showDmg) this.spawnDamageText(t.x, t.y - 20, `-${pulseDmg}`, '#ffd859');
            if (t.hp <= 0 && t.alive) {
              t.alive = false;
              this.handleCultivatorDeath(t, p);
            }
          }
        }
        if (hitAny) {
          this.awakenHeavyTick = 2.8;
          this.spawnShockwave(p.x, p.y, 0xffd04d, 2.2);
        } else {
          this.awakenHeavyTick = 0.4;
        }
      }
    }
  }

  private updateFireZones(dt: number): void {
    const showDmg = saveManager.get().settings.showDamageNumbers;
    for (let i = this.fireZones.length - 1; i >= 0; i--) {
      const fz = this.fireZones[i];
      fz.ttl -= dt;
      if (fz.ttl <= 0) {
        fz.sprite.destroy();
        this.fireZones.splice(i, 1);
        continue;
      }
      fz.sprite.setAlpha(Math.min(0.85, (fz.ttl / fz.maxTtl) * 0.9));
      fz.tick -= dt;
      if (fz.tick <= 0) {
        fz.tick = 0.52;
        const owner = this.player?.id === fz.ownerId ? this.player : null;
        const dmg = 17 + (owner?.realmIndex ?? 0) * 5;
        for (const t of this.cultivators) {
          if (!this.matchRunning) break;
          if (!t.alive || t.id === fz.ownerId) continue;
          if (Math.hypot(t.x - fz.x, t.y - fz.y) <= fz.radius + 16) {
            t.takeDirectDamage(dmg);
            t.triggerHitFlash();
            this.spawnSparkBurst(t.x, t.y, 0xff6224, 4);
            if (owner?.isPlayer && showDmg) {
              this.spawnDamageText(t.x, t.y - 18, `🔥-${dmg}`, '#ff8a4c');
            }
            if (t.hp <= 0 && t.alive) {
              t.alive = false;
              this.handleCultivatorDeath(t, owner);
            }
          }
        }
      }
    }
  }

  /**
   * MOBA-style Boss Red-Zone Telegraph Skills (天劫剑皇红圈剑雨 & 红线断空斩)
   */
  private updateBossSkills(dt: number): void {
    for (const boss of this.cultivators) {
      if (!boss.alive || !boss.isBoss) continue;
      if (boss.bossWindupTimer > 0 || boss.bossChargeTimer > 0 || boss.bossVulnerableTimer > 0) continue;

      const curCd = (this.bossSkillCooldowns.get(boss.id) ?? 3.5) - dt;
      if (curCd > 0) {
        this.bossSkillCooldowns.set(boss.id, curCd);
        continue;
      }

      // Prefer player if within 560px, otherwise nearest rival
      let target: CultivatorEntity | null = null;
      if (this.player?.alive && Math.hypot(this.player.x - boss.x, this.player.y - boss.y) <= 560) {
        target = this.player;
      } else {
        let bestD = 540;
        for (const c of this.cultivators) {
          if (!c.alive || c.id === boss.id) continue;
          const d = Math.hypot(c.x - boss.x, c.y - boss.y);
          if (d < bestD) {
            bestD = d;
            target = c;
          }
        }
      }
      if (!target) {
        this.bossSkillCooldowns.set(boss.id, 1.0);
        continue;
      }

      this.bossSkillCooldowns.set(boss.id, 5.8);
      const toggle = this.bossSkillToggle.get(boss.id) ?? 0;
      this.bossSkillToggle.set(boss.id, (toggle + 1) % 2);

      if (toggle === 0) {
        // Skill 1: 八荒剑雨 (4 Red-Circle AoE Warning Zones!)
        this.spawnDamageText(boss.x, boss.y - 54, '⚠️八荒剑雨！', '#ff5268');
        const offsets = [
          { dx: 0, dy: 0 },
          { dx: target.vx * 0.48, dy: target.vy * 0.48 },
          { dx: 115, dy: -72 },
          { dx: -115, dy: 72 },
        ];
        for (const off of offsets) {
          const cx = target.x + off.dx;
          const cy = target.y + off.dy;
          const gfx = this.add.graphics().setDepth(6);
          this.bossTelegraphs.push({
            kind: 'circle',
            bossId: boss.id,
            x: cx,
            y: cy,
            radius: 76,
            angle: 0,
            length: 0,
            width: 0,
            ttl: 1.25,
            maxTtl: 1.25,
            damage: 42 + boss.realmIndex * 8,
            gfx,
          });
        }
      } else {
        // Skill 2: 剑皇断空斩 (Red-Line Charge Dash Telegraph!)
        const angle = Math.atan2(target.y - boss.y, target.x - boss.x);
        boss.bossWindupTimer = 1.05;
        this.spawnDamageText(boss.x, boss.y - 54, '⚠️断空斩！', '#ff5268');
        const gfx = this.add.graphics().setDepth(6);
        this.bossTelegraphs.push({
          kind: 'line',
          bossId: boss.id,
          x: boss.x,
          y: boss.y,
          radius: 0,
          angle,
          length: 360,
          width: 64,
          ttl: 1.05,
          maxTtl: 1.05,
          damage: 46 + boss.realmIndex * 9,
          gfx,
        });
      }
    }
  }

  private updateBossTelegraphs(dt: number): void {
    const showDmg = saveManager.get().settings.showDamageNumbers;
    for (let i = this.bossTelegraphs.length - 1; i >= 0; i--) {
      const tg = this.bossTelegraphs[i];
      tg.ttl -= dt;
      const progress = Math.max(0, Math.min(1, 1 - tg.ttl / tg.maxTtl));
      const boss = this.cultivators.find((c) => c.id === tg.bossId && c.alive) ?? null;
      if (!boss) {
        tg.gfx.destroy();
        this.bossTelegraphs.splice(i, 1);
        continue;
      }

      tg.gfx.clear();
      if (tg.kind === 'circle') {
        // Red MOBA danger ring + expanding inner fill showing exact impact timing!
        tg.gfx.fillStyle(0xff2a4b, 0.14 + progress * 0.22);
        tg.gfx.fillCircle(tg.x, tg.y, tg.radius * progress);
        tg.gfx.lineStyle(3, 0xff4060, 0.9);
        tg.gfx.strokeCircle(tg.x, tg.y, tg.radius);
        tg.gfx.lineStyle(1.5, 0xffd0d8, 0.65);
        tg.gfx.strokeCircle(tg.x, tg.y, tg.radius * progress);
      } else {
        // Red directional charge lane
        const cos = Math.cos(tg.angle);
        const sin = Math.sin(tg.angle);
        const nx = -sin * (tg.width * 0.5);
        const ny = cos * (tg.width * 0.5);
        const ex = tg.x + cos * tg.length;
        const ey = tg.y + sin * tg.length;
        const fx = tg.x + cos * (tg.length * progress);
        const fy = tg.y + sin * (tg.length * progress);

        tg.gfx.fillStyle(0xff2a4b, 0.16);
        tg.gfx.beginPath();
        tg.gfx.moveTo(tg.x + nx, tg.y + ny);
        tg.gfx.lineTo(ex + nx, ey + ny);
        tg.gfx.lineTo(ex - nx, ey - ny);
        tg.gfx.lineTo(tg.x - nx, tg.y - ny);
        tg.gfx.closePath();
        tg.gfx.fillPath();

        tg.gfx.fillStyle(0xff3858, 0.34);
        tg.gfx.beginPath();
        tg.gfx.moveTo(tg.x + nx, tg.y + ny);
        tg.gfx.lineTo(fx + nx, fy + ny);
        tg.gfx.lineTo(fx - nx, fy - ny);
        tg.gfx.lineTo(tg.x - nx, tg.y - ny);
        tg.gfx.closePath();
        tg.gfx.fillPath();

        tg.gfx.lineStyle(2.8, 0xff526e, 0.92);
        tg.gfx.strokePoints(
          [
            { x: tg.x + nx, y: tg.y + ny },
            { x: ex + nx, y: ey + ny },
            { x: ex - nx, y: ey - ny },
            { x: tg.x - nx, y: tg.y - ny },
          ],
          true
        );
      }

      if (tg.ttl <= 0) {
        tg.gfx.destroy();
        this.bossTelegraphs.splice(i, 1);
        if (!boss) continue;

        if (tg.kind === 'circle') {
          this.spawnShockwave(tg.x, tg.y, 0xff4260, 1.85);
          this.spawnSparkBurst(tg.x, tg.y, 0xff627a, 12);
          if (this.player?.alive && Math.hypot(this.player.x - tg.x, this.player.y - tg.y) < 380) {
            this.cameras.main.shake(120, 0.005);
          }
          for (const t of this.cultivators) {
            if (!this.matchRunning) break;
            if (!t.alive || t.id === boss.id) continue;
            if (Math.hypot(t.x - tg.x, t.y - tg.y) <= tg.radius + 14) {
              const dmg = Math.max(12, Math.round(tg.damage * (t.compactMode ? 0.78 : 1)));
              const { shieldBlocked } = t.takeDirectDamage(dmg);
              t.triggerHitFlash();
              if (t.isPlayer) {
                soundEngine.playClash(1.5);
                if (showDmg) {
                  this.spawnDamageText(
                    t.x,
                    t.y - 24,
                    shieldBlocked > 0 ? `盾-${dmg}` : `-${dmg}`,
                    shieldBlocked > 0 ? '#7ef6ff' : '#ff4d6d'
                  );
                }
              }
              if (t.hp <= 0 && t.alive) {
                t.alive = false;
                this.handleCultivatorDeath(t, boss);
              }
            }
          }
        } else {
          // Execute Boss charge rush along the red lane + leave 1.35s vulnerable recovery window!
          const chargeSpeed = 860;
          boss.bossChargeVx = Math.cos(tg.angle) * chargeSpeed;
          boss.bossChargeVy = Math.sin(tg.angle) * chargeSpeed;
          boss.bossChargeTimer = 0.42;
          boss.bossVulnerableTimer = 1.75; // 0.42s charge + ~1.33s counterplay window
          this.spawnSlashVfx(boss.x + Math.cos(tg.angle) * 60, boss.y + Math.sin(tg.angle) * 60, tg.angle, 0xff4260);
          soundEngine.playDash();

          const cos = Math.cos(tg.angle);
          const sin = Math.sin(tg.angle);
          for (const t of this.cultivators) {
            if (!this.matchRunning) break;
            if (!t.alive || t.id === boss.id) continue;
            const rx = t.x - tg.x;
            const ry = t.y - tg.y;
            const along = rx * cos + ry * sin;
            const perp = Math.abs(-rx * sin + ry * cos);
            if (along >= -20 && along <= tg.length + 20 && perp <= tg.width * 0.5 + 16) {
              const dmg = Math.max(14, Math.round(tg.damage * (t.compactMode ? 0.78 : 1)));
              const { shieldBlocked } = t.takeDirectDamage(dmg);
              t.triggerHitFlash();
              t.applyKnockback(cos * 240, sin * 240);
              if (t.isPlayer) {
                soundEngine.playClash(1.6);
                this.cameras.main.shake(180, 0.007);
                if (showDmg) {
                  this.spawnDamageText(
                    t.x,
                    t.y - 24,
                    shieldBlocked > 0 ? `盾-${dmg}` : `-${dmg}`,
                    shieldBlocked > 0 ? '#7ef6ff' : '#ff4d6d'
                  );
                }
              }
              if (t.hp <= 0 && t.alive) {
                t.alive = false;
                this.handleCultivatorDeath(t, boss);
              }
            }
          }
        }
      }
    }
  }

  private updateRelicState(dt: number): void {
    for (const c of this.cultivators) {
      if (!c.alive || c.relicTimer <= 0) continue;
      c.relicTimer = Math.max(0, c.relicTimer - dt);
      if (c.relicTimer <= 0 && !c.relicAwarded) {
        c.relicAwarded = true;
        c.formation.refreshStats(c.getStatModifiers());
        // Survived the full map-wide Relic Manhunt!
        const hpBoost = Math.round(c.maxHp * 0.25);
        c.maxHp += hpBoost;
        c.healHp(c.maxHp * 0.55);
        const bonusEl = rollSwordElement(0.95);
        const res = c.addSword(6, bonusEl, 1);
        this.spawnShockwave(c.x, c.y, 0xffd84d, 3.8);
        this.spawnSparkBurst(c.x, c.y, 0xffe88c, 24);
        if (c.isPlayer) {
          this.relicBonusStones += 40;
          saveManager.recordDiscovery(6, bonusEl);
          this.announceSynergies(res.newSynergies);
          soundEngine.playBreakthrough();
          this.cameras.main.shake(240, 0.008);
          this.setEventBanner('八荒认证 · 武林盟主！', '生命上限+25% · 赐神品神兵 · +40灵石', '#ffe46b', 6);
          if (res.realmUp !== null) {
            this.triggerPlayerBreakthrough(res.realmUp);
          }
        }
      }
    }
  }

  private getArtifactLv(id: ArtifactId): number {
    return this.equippedArtifactLevels[id] ?? 0;
  }

  private getMerchantDiscountMult(): number {
    const toadLv = this.getArtifactLv('golden_toad');
    return toadLv > 0 ? Math.max(0.6, 1 - (0.1 + toadLv * 0.04)) : 1;
  }

  private updateEquippedArtifacts(dt: number): void {
    const p = this.player;
    if (!p?.alive) return;
    if (this.wanjianBeastFrenzyTimer > 0) {
      this.wanjianBeastFrenzyTimer = Math.max(0, this.wanjianBeastFrenzyTimer - dt);
    }

    // 诛仙剑鞘: periodically forge a free Spirit/Mystic elemental sword right into formation!
    const sheathLv = this.getArtifactLv('sword_sheath');
    if (sheathLv > 0) {
      this.artifactSheathTimer -= dt;
      if (this.artifactSheathTimer <= 0) {
        this.artifactSheathTimer = Math.max(4, 12.4 - sheathLv * 1.2);
        const q: QualityTier = sheathLv >= 4 ? 2 : 1;
        const el = rollSwordElement(0.7);
        const res = p.addSword(q, el, 1);
        saveManager.recordDiscovery(q, el);
        this.announceSynergies(res.newSynergies);
        this.spawnSparkBurst(p.x, p.y, 0xffd65c, 8);
        if (res.realmUp !== null) {
          this.triggerPlayerBreakthrough(res.realmUp);
        }
      }
    }

    // 太虚镇魂钟: auto-shockwave + knockback + emergency shield when HP drops below 35%!
    const bellLv = this.getArtifactLv('soul_bell');
    if (bellLv > 0) {
      if (this.artifactSoulBellCd > 0) {
        this.artifactSoulBellCd = Math.max(0, this.artifactSoulBellCd - dt);
      } else if (p.hp < p.maxHp * 0.35) {
        this.artifactSoulBellCd = Math.max(12, 31 - bellLv * 3);
        const shieldAdd = Math.round(p.maxHp * (0.26 + bellLv * 0.06));
        p.shieldMaxHp = Math.max(p.shieldMaxHp, shieldAdd);
        p.shieldHp = Math.min(p.shieldMaxHp, p.shieldHp + shieldAdd);
        p.shieldTimer = Math.max(p.shieldTimer, 3.6);
        this.spawnShockwave(p.x, p.y, 0xc094ff, 3.4);
        soundEngine.playShield();
        for (const c of this.cultivators) {
          if (!c.alive || c.isPlayer) continue;
          const dx = c.x - p.x;
          const dy = c.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d < 300 && d > 1) {
            c.applyKnockback((dx / d) * 320, (dy / d) * 320);
          }
        }
        this.spawnDamageText(p.x, p.y - 38, `🔔镇魂护盾+${shieldAdd}`, '#d2b4ff');
      }
    }
  }

  private hasRelic(id: RelicId): boolean {
    return this.ownedRelics.includes(id);
  }

  private addSoulCoins(rawAmount: number): void {
    const mult = this.hasRelic('greed_seal') ? 1.45 : 1;
    this.soulCoins += Math.max(1, Math.round(rawAmount * mult));
  }

  // ==================== 1. PALWORLD SPIRIT BEAST CAPTURE & COMPANION SQUAD ====================

  private spawnWildBeast(): void {
    if (this.wildBeasts.length >= 4) return;
    const cfg = BEASTS[rollWildBeastId()];
    const shiny = Math.random() < 0.14;
    const safeR = Math.max(320, this.safeZoneRadius * 0.78);
    let bx = 0;
    let by = 0;
    for (let attempt = 0; attempt < 10; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = 220 + Math.random() * Math.max(180, safeR - 220);
      bx = this.safeZoneX + Math.cos(a) * r;
      by = this.safeZoneY + Math.sin(a) * r;
      if (!this.player || Math.hypot(bx - this.player.x, by - this.player.y) > 360) break;
    }

    const maxHp = shiny ? 130 : 88;
    const sprite = this.add
      .image(bx, by, getBeastTextureKey(cfg.id))
      .setDepth(12)
      .setScale(shiny ? 0.62 : 0.54);
    const shinyRing = shiny
      ? this.add
          .arc(bx, by, 36, 0, 360, false, 0xffe46b, 0.14)
          .setStrokeStyle(2.5, 0xffe46b, 0.92)
          .setDepth(11)
      : undefined;
    const hpGfx = this.add.graphics().setDepth(21);
    const label = this.add
      .text(bx, by - 36, shiny ? `★闪光·${cfg.name}` : cfg.name, {
        fontFamily: '"PingFang SC", sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: shiny ? '#ffe878' : cfg.colorHex,
        stroke: '#0d2118',
        strokeThickness: 3,
        resolution: RENDER_DPR,
      })
      .setOrigin(0.5)
      .setDepth(22);

    this.wildBeasts.push({
      id: this.nextWildBeastId++,
      beastId: cfg.id,
      shiny,
      x: bx,
      y: by,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      wanderTimer: Math.random() * 1.5,
      capturing: false,
      sprite,
      hpGfx,
      label,
      shinyRing,
    });
  }

  private updateWildBeasts(dt: number): void {
    this.wildBeastSpawnTimer -= dt;
    if (this.wildBeastSpawnTimer <= 0) {
      this.wildBeastSpawnTimer = 18;
      if (this.wildBeasts.length < 4) this.spawnWildBeast();
    }

    for (let i = this.wildBeasts.length - 1; i >= 0; i--) {
      const wb = this.wildBeasts[i];
      if (wb.capturing) continue;

      wb.wanderTimer -= dt;
      if (wb.wanderTimer <= 0) {
        wb.wanderTimer = 1.6 + Math.random() * 1.8;
        const a = Math.random() * Math.PI * 2;
        const spd = 48 + Math.random() * 44;
        wb.vx = Math.cos(a) * spd;
        wb.vy = Math.sin(a) * spd;
      }

      // Gently flee if player is chipping its HP
      if (this.player?.alive) {
        const dPlayer = Math.hypot(this.player.x - wb.x, this.player.y - wb.y);
        if (dPlayer < this.player.formation.outerRadius + 34) {
          const dps = Math.max(38, 42 + this.player.formation.swords.length * 4.5);
          wb.hp -= dps * dt;
          if (Math.random() < dt * 7) {
            this.spawnSparkBurst(wb.x, wb.y, BEASTS[wb.beastId].colorInt, 3);
          }
          // Flee slightly
          if (dPlayer > 1) {
            wb.vx = ((wb.x - this.player.x) / dPlayer) * 95;
            wb.vy = ((wb.y - this.player.y) / dPlayer) * 95;
          }
          // Auto-throw 缚灵葫芦 (Pal Sphere!) once HP drops below 50%!
          if (wb.hp <= wb.maxHp * 0.5) {
            this.captureWildBeast(wb);
            continue;
          }
        }
      }

      wb.x += wb.vx * dt;
      wb.y += wb.vy * dt;
      const dist0 = Math.hypot(wb.x, wb.y);
      const maxR = Math.max(320, this.mapRadius - 90);
      if (dist0 > maxR) {
        wb.x = (wb.x / dist0) * maxR;
        wb.y = (wb.y / dist0) * maxR;
        wb.vx *= -1;
        wb.vy *= -1;
      }

      const bob = Math.sin(this.elapsedSec * 5.2 + wb.id) * 4;
      wb.sprite.setPosition(wb.x, wb.y + bob);
      if (wb.vx < -8) wb.sprite.setFlipX(true);
      else if (wb.vx > 8) wb.sprite.setFlipX(false);
      wb.shinyRing?.setPosition(wb.x, wb.y);
      wb.label.setPosition(wb.x, wb.y - 36 + bob * 0.5);

      // Draw crisp wild beast HP bar with capture threshold tick at 50%!
      const bw = 42;
      const bh = 5;
      const bx = wb.x - bw / 2;
      const by = wb.y - 26 + bob * 0.5;
      const ratio = Math.max(0, Math.min(1, wb.hp / wb.maxHp));
      wb.hpGfx.clear();
      wb.hpGfx.fillStyle(0x0c2016, 0.85);
      wb.hpGfx.fillRoundedRect(bx - 1, by - 1, bw + 2, bh + 2, 3);
      wb.hpGfx.fillStyle(wb.shiny ? 0xffe066 : BEASTS[wb.beastId].colorInt, 1);
      wb.hpGfx.fillRoundedRect(bx, by, bw * ratio, bh, 2);
      wb.hpGfx.lineStyle(1.4, 0xffffff, 0.85);
      wb.hpGfx.lineBetween(bx + bw * 0.5, by - 1, bx + bw * 0.5, by + bh + 1);
    }
  }

  private captureWildBeast(wb: WildBeastEntity): void {
    if (wb.capturing || !this.player?.alive) return;
    wb.capturing = true;
    const cfg = BEASTS[wb.beastId];
    const gourd = this.add.image(this.player.x, this.player.y - 12, 'prop_gourd').setDepth(26).setScale(0.68);
    soundEngine.playPickup(5);

    this.tweens.add({
      targets: gourd,
      x: wb.x,
      y: wb.y - 6,
      rotation: Math.PI * 3,
      duration: 320,
      ease: 'Cubic.Out',
      onComplete: () => {
        if (!this.scene.isActive() || !this.matchRunning || !this.wildBeasts.includes(wb)) {
          gourd.destroy();
          return;
        }
        // Suck beast into gourd with dramatic golden burst!
        wb.sprite.setVisible(false);
        wb.hpGfx.clear();
        wb.label.setVisible(false);
        wb.shinyRing?.setVisible(false);
        this.spawnShockwave(wb.x, wb.y, wb.shiny ? 0xffe46b : cfg.colorInt, 2.2);
        this.spawnSparkBurst(wb.x, wb.y, 0xffe878, 16);

        this.tweens.add({
          targets: gourd,
          scale: 0.95,
          angle: 18,
          yoyo: true,
          repeat: 1,
          duration: 130,
          onComplete: () => {
            gourd.destroy();
            if (!this.matchRunning || !this.wildBeasts.includes(wb)) {
              return;
            }
            wb.sprite.destroy();
            wb.hpGfx.destroy();
            wb.label.destroy();
            wb.shinyRing?.destroy();
            const idx = this.wildBeasts.indexOf(wb);
            if (idx !== -1) this.wildBeasts.splice(idx, 1);

            const { isNew, starsUp, beast } = saveManager.captureBeast(wb.beastId, wb.shiny);
            void cloudSaveService.syncUp(true);
            this.capturedThisMatch.push({ id: wb.beastId, name: cfg.name, shiny: wb.shiny });
            this.addSoulCoins(wb.shiny ? 34 : 18);
            soundEngine.playSynthesis();

            const maxSquad = this.hasRelic('beast_bell') ? 4 : 3;
            const joined = this.squadBeasts.length < maxSquad;
            if (joined) {
              this.addCompanionBeast(wb.beastId, wb.shiny, beast.stars);
            }
            if (this.player?.alive) {
              this.spawnDamageText(
                this.player.x,
                this.player.y - 42,
                `🎉收服${wb.shiny ? '★闪光' : ''}${cfg.name}！`,
                wb.shiny ? '#ffe878' : cfg.colorHex
              );
            }
            gameBridge.emit('toast', {
              text: `葫芦收服 · ${wb.shiny ? '★闪光 ' : ''}${cfg.name}${starsUp ? ` (${beast.stars}★升星!)` : ''}`,
              subtext: joined
                ? `已加入随行作战小队 · ${isNew ? '并入驻洞府打工' : '洞府星级提升'}`
                : '小队已满 · 已送回洞府打工增产！',
              accent: wb.shiny ? '#ffe46b' : cfg.colorHex,
            });
          },
        });
      },
    });
  }

  private addCompanionBeast(beastId: BeastId, shiny: boolean, stars: number): void {
    if (!this.player) return;
    const sprite = this.add
      .image(this.player.x, this.player.y, getBeastTextureKey(beastId))
      .setDepth(15)
      .setScale(shiny ? 0.5 : 0.44);
    const shinyRing = shiny
      ? this.add
          .arc(this.player.x, this.player.y, 26, 0, 360, false, 0xffe46b, 0.14)
          .setStrokeStyle(2, 0xffe46b, 0.88)
          .setDepth(14)
      : undefined;
    this.squadBeasts.push({
      beastId,
      shiny,
      stars,
      x: this.player.x,
      y: this.player.y,
      cd: 1.2 + this.squadBeasts.length * 0.5,
      lungeTimer: 0,
      orbitOff: this.squadBeasts.length * 1.15 - 1.15,
      sprite,
      shinyRing,
    });
  }

  private updateSquadBeasts(dt: number): void {
    const p = this.player;
    if (!p?.alive || this.squadBeasts.length === 0) return;
    const showDmg = saveManager.get().settings.showDamageNumbers;
    const bannerLv = this.getArtifactLv('beast_banner');
    const bannerCdMult = bannerLv > 0 ? Math.max(0.65, 1 - bannerLv * 0.04) : 1;
    const bannerDmgMult = bannerLv > 0 ? 1 + (0.1 + bannerLv * 0.12) : 1;
    const emperorDmgMult = p.character?.signatureId === 'wanjian_emperor' ? 1.35 : 1;
    const frenzyMult = this.wanjianBeastFrenzyTimer > 0 ? 2.0 : 1;
    const bellCdMult = (this.hasRelic('beast_bell') ? 0.65 : 1) * bannerCdMult;
    const bellDmgMult = (this.hasRelic('beast_bell') ? 1.4 : 1) * bannerDmgMult * emperorDmgMult * frenzyMult;

    for (let i = 0; i < this.squadBeasts.length; i++) {
      const cb = this.squadBeasts[i];
      const cfg = BEASTS[cb.beastId];
      // Follow smoothly in a lively arc behind player's heading
      const followAngle = this.playerHeadingAngle + Math.PI + (i - (this.squadBeasts.length - 1) * 0.5) * 0.72;
      const followDist = 66 + (i % 2) * 18;
      const targetX = p.x + Math.cos(followAngle) * followDist;
      const targetY = p.y + Math.sin(followAngle) * followDist;
      cb.x = Phaser.Math.Linear(cb.x, targetX, Math.min(1, dt * 6.5));
      cb.y = Phaser.Math.Linear(cb.y, targetY, Math.min(1, dt * 6.5));
      if (cb.lungeTimer > 0) cb.lungeTimer = Math.max(0, cb.lungeTimer - dt);
      const hop = Math.sin(this.elapsedSec * 7 + i * 2) * 4;
      const lungeWave = cb.lungeTimer > 0 ? Math.sin((cb.lungeTimer / 0.28) * Math.PI) : 0;
      const baseScale = cb.shiny ? 0.5 : 0.44;
      cb.sprite.setPosition(cb.x, cb.y + hop - lungeWave * 10);
      cb.sprite.setScale(baseScale * (1 + lungeWave * 0.24));
      cb.sprite.setFlipX(targetX < cb.x);
      cb.shinyRing?.setPosition(cb.x, cb.y + hop - lungeWave * 6);

      cb.cd -= dt;
      if (cb.cd > 0) continue;

      const starMult = (1 + (cb.stars - 1) * 0.22) * (cb.shiny ? 1.3 : 1) * bellDmgMult;
      const baseDmg = Math.round((20 + p.realmIndex * 7) * starMult);

      if (cb.beastId === 'jade_turtle') {
        cb.cd = cfg.skillCooldown * bellCdMult;
        cb.lungeTimer = 0.28;
        const healAmt = Math.round(p.maxHp * 0.08 * starMult);
        p.healHp(healAmt);
        const shieldAdd = Math.round(p.maxHp * 0.12);
        p.shieldMaxHp = Math.max(p.shieldMaxHp, Math.round(p.maxHp * 0.45));
        p.shieldHp = Math.min(p.shieldMaxHp, p.shieldHp + shieldAdd);
        p.shieldTimer = Math.max(p.shieldTimer, 2.5);
        this.spawnShockwave(cb.x, cb.y, 0x52e8a8, 1.3);
        if (showDmg) this.spawnDamageText(p.x, p.y - 26, `🐢+${healAmt}`, '#62f5b8');
        continue;
      }
      if (cb.beastId === 'jade_deer') {
        cb.cd = cfg.skillCooldown * bellCdMult;
        cb.lungeTimer = 0.28;
        const healAmt = Math.round(p.maxHp * 0.1 * starMult);
        p.healHp(healAmt);
        p.windBoostTimer = Math.max(p.windBoostTimer, 2.2);
        this.spawnShockwave(cb.x, cb.y, 0x6bff9c, 1.45);
        if (showDmg) this.spawnDamageText(p.x, p.y - 26, `🦌+${healAmt} 极速`, '#6bff9c');
        continue;
      }

      // Offensive companion beasts seek nearest enemy within 360px
      const enemies = this.cultivators
        .filter((c) => c.alive && !c.isPlayer && Math.hypot(c.x - cb.x, c.y - cb.y) <= 360)
        .sort((a, b) => Math.hypot(a.x - cb.x, a.y - cb.y) - Math.hypot(b.x - cb.x, b.y - cb.y));
      if (enemies.length === 0) {
        cb.cd = 0.4;
        continue;
      }

      cb.cd = cfg.skillCooldown * bellCdMult;
      cb.lungeTimer = 0.28;
      const target = enemies[0];
      if (cb.beastId === 'frost_fox') {
        target.applyChill(2.2);
        target.takeDirectDamage(baseDmg);
        target.triggerHitFlash();
        this.spawnSparkBurst(target.x, target.y, 0x64f0ff, 8);
        if (showDmg) this.spawnDamageText(target.x, target.y - 20, `🦊-${baseDmg}`, '#7ef7ff');
      } else if (cb.beastId === 'thunder_bird') {
        for (const t of enemies.slice(0, 2)) {
          if (!this.matchRunning || !t.alive) break;
          this.spawnLightningArc(cb.x, cb.y, t.x, t.y);
          t.takeDirectDamage(baseDmg);
          t.triggerHitFlash();
          if (showDmg) this.spawnDamageText(t.x, t.y - 22, `⚡-${baseDmg}`, '#b894ff');
          if (t.hp <= 0 && t.alive) {
            t.alive = false;
            this.handleCultivatorDeath(t, p);
          }
        }
        continue;
      } else if (cb.beastId === 'flame_qilin') {
        this.spawnShockwave(target.x, target.y, 0xff6e3b, 1.45);
        this.spawnSparkBurst(target.x, target.y, 0xff8a3b, 10);
        for (const t of enemies) {
          if (!this.matchRunning) break;
          if (t.alive && Math.hypot(t.x - target.x, t.y - target.y) <= 105) {
            t.takeDirectDamage(baseDmg);
            t.triggerHitFlash();
            if (showDmg) this.spawnDamageText(t.x, t.y - 22, `🔥-${baseDmg}`, '#ff8a4c');
            if (t.hp <= 0 && t.alive) {
              t.alive = false;
              this.handleCultivatorDeath(t, p);
            }
          }
        }
        continue;
      } else if (cb.beastId === 'blood_bat') {
        target.takeDirectDamage(baseDmg);
        target.triggerHitFlash();
        const drain = Math.max(5, Math.round(baseDmg * 0.48));
        p.healHp(drain);
        this.spawnVampireOrb(target.x, target.y, p.x, p.y);
        if (showDmg) this.spawnDamageText(target.x, target.y - 20, `🦇-${baseDmg}`, '#ff5c94');
      } else if (cb.beastId === 'iron_tiger') {
        const tigerDmg = Math.round(baseDmg * 1.28);
        this.spawnShockwave(target.x, target.y, 0xffbe4d, 1.6);
        this.spawnSparkBurst(target.x, target.y, 0xffe496, 10);
        for (const t of enemies) {
          if (!this.matchRunning || !t.alive) break;
          if (Math.hypot(t.x - target.x, t.y - target.y) <= 110) {
            t.takeDirectDamage(tigerDmg);
            t.triggerHitFlash();
            const dx = t.x - cb.x;
            const dy = t.y - cb.y;
            const d = Math.max(1, Math.hypot(dx, dy));
            t.applyKnockback((dx / d) * 230, (dy / d) * 230);
            if (showDmg) this.spawnDamageText(t.x, t.y - 22, `🐯-${tigerDmg}`, '#ffcf66');
            if (t.hp <= 0 && t.alive) {
              t.alive = false;
              this.handleCultivatorDeath(t, p);
            }
          }
        }
        continue;
      } else if (cb.beastId === 'celestial_dragon') {
        // 太初应龙: mythic tri-element dragon breath hitting up to 3 enemies with ice chill + lightning + fire!
        const dragonDmg = Math.round(baseDmg * 1.4);
        for (const t of enemies.slice(0, 3)) {
          if (!this.matchRunning || !t.alive) break;
          this.spawnLightningArc(cb.x, cb.y, t.x, t.y);
          this.spawnShockwave(t.x, t.y, 0xffe46b, 1.35);
          t.applyChill(1.8);
          t.takeDirectDamage(dragonDmg);
          t.triggerHitFlash();
          if (showDmg) this.spawnDamageText(t.x, t.y - 24, `🐉-${dragonDmg}`, '#ffe878');
          if (t.hp <= 0 && t.alive) {
            t.alive = false;
            this.handleCultivatorDeath(t, p);
          }
        }
        continue;
      }

      if (target.hp <= 0 && target.alive) {
        target.alive = false;
        this.handleCultivatorDeath(target, p);
      }
    }
  }

  // ==================== 2. WANDERING IMMORTAL MERCHANT & RELICS ====================

  private emitMerchantState(): void {
    if (!this.player) return;
    const discountMult = this.getMerchantDiscountMult();
    const rerollCost = Math.max(10, Math.round(MERCHANT_REROLL_COST * discountMult));
    const discountPct = Math.round((1 - discountMult) * 100);
    gameBridge.emit('merchantOpen', {
      soulCoins: this.soulCoins,
      hp: Math.ceil(this.player.hp),
      maxHp: Math.ceil(this.player.maxHp),
      rerollCost,
      discountPct,
      offers: this.currentMerchantOffers,
    });
  }

  private openMerchant(): void {
    if (!this.player?.alive) return;
    this.waitingForMerchant = true;
    this.matchPaused = true;
    this.currentMerchantOffers = rollMerchantOffers(this.ownedRelics, this.getMerchantDiscountMult());
    this.joystick?.reset();
    soundEngine.playSynthesis();
    this.emitMerchantState();
  }

  private handleMerchantReroll(): void {
    if (!this.player?.alive || !this.waitingForMerchant) return;
    const discountMult = this.getMerchantDiscountMult();
    const cost = Math.max(10, Math.round(MERCHANT_REROLL_COST * discountMult));
    if (this.soulCoins < cost) return;
    this.soulCoins -= cost;
    this.currentMerchantOffers = rollMerchantOffers(this.ownedRelics, discountMult);
    soundEngine.playSynthesis();
    this.emitMerchantState();
  }

  private handleMerchantBuy(offerId: string): void {
    if (!this.player?.alive || !this.waitingForMerchant) return;
    const offer = this.currentMerchantOffers.find((o) => o.offerId === offerId);
    if (!offer) return;

    if (offer.costType === 'souls') {
      if (this.soulCoins < offer.costValue) return;
      this.soulCoins -= offer.costValue;
    } else {
      const hpCost = Math.floor(this.player.hp * (offer.costValue / 100));
      if (this.player.hp - hpCost < 10) return;
      this.player.hp -= hpCost;
    }

    if (offer.kind === 'relic' && offer.relicId && !this.ownedRelics.includes(offer.relicId)) {
      this.ownedRelics.push(offer.relicId);
      soundEngine.playBreakthrough();
      this.spawnShockwave(this.player.x, this.player.y, 0xffe066, 2.4);
      gameBridge.emit('toast', {
        text: `获得遗物 · ${RELICS[offer.relicId].name}`,
        subtext: RELICS[offer.relicId].desc,
        accent: RELICS[offer.relicId].color,
      });
    } else if (offer.kind === 'temper_atk') {
      soundEngine.playSynthesis();
      this.player.atkMult += 0.12;
      this.player.maxHp += 24;
      this.player.healHp(24);
      this.player.formation.refreshStats(this.player.getStatModifiers());
      this.spawnShockwave(this.player.x, this.player.y, 0xff9654, 2.0);
      gameBridge.emit('toast', { text: '玄火淬剑 · 全剑攻+12% 气血+24', accent: '#ff9654' });
    } else if (offer.kind === 'sword_pack') {
      soundEngine.playSynthesis();
      for (let k = 0; k < 2; k++) {
        const el = rollSwordElement(0.85);
        const res = this.player.addSword(4, el, 1);
        saveManager.recordDiscovery(4, el);
        this.announceSynergies(res.newSynergies);
        if (res.realmUp !== null) {
          this.pendingMerchantBreakthrough = Math.max(this.pendingMerchantBreakthrough ?? 0, res.realmUp);
        }
      }
      gameBridge.emit('toast', { text: '购得天品神兵匣 · +2天品飞剑', accent: '#ffd859' });
    } else if (offer.kind === 'divine_sword') {
      soundEngine.playBreakthrough();
      const el = rollSwordElement(0.95);
      const res = this.player.addSword(6, el, 1);
      saveManager.recordDiscovery(6, el);
      this.announceSynergies(res.newSynergies);
      if (res.realmUp !== null) {
        this.pendingMerchantBreakthrough = Math.max(this.pendingMerchantBreakthrough ?? 0, res.realmUp);
      }
      gameBridge.emit('toast', { text: '血契铸剑 · 获神品神兵！', accent: '#ff5268' });
    }

    this.matchMerchantBuys += 1;
    this.currentMerchantOffers = this.currentMerchantOffers.filter((o) => o.offerId !== offerId);
    this.emitMerchantState();
    if (this.currentMerchantOffers.length === 0) {
      this.handleMerchantClose();
    }
  }

  private handleMerchantClose(): void {
    if (!this.waitingForMerchant) return;
    this.waitingForMerchant = false;
    this.matchPaused = false;
    this.emitHud();
    const pendingRealm = this.pendingMerchantBreakthrough;
    this.pendingMerchantBreakthrough = null;
    if (pendingRealm !== null && this.matchRunning && this.player?.alive) {
      this.triggerPlayerBreakthrough(pendingRealm);
    }
  }

  private updateSwordRain(dt: number): void {
    if (this.swordRainTimer > 0) {
      this.swordRainTimer = Math.max(0, this.swordRainTimer - dt);
      this.swordRainTick -= dt;
      if (this.swordRainTick <= 0) {
        this.swordRainTick = 0.62;
        const anchorX = this.player?.alive ? this.player.x : this.safeZoneX;
        const anchorY = this.player?.alive ? this.player.y : this.safeZoneY;
        const a = Math.random() * Math.PI * 2;
        const dist = 120 + Math.random() * Math.min(620, this.safeZoneRadius * 0.72);
        let rx = anchorX + Math.cos(a) * dist;
        let ry = anchorY + Math.sin(a) * dist;
        // Clamp inside safe zone
        const dFromZone = Math.hypot(rx - this.safeZoneX, ry - this.safeZoneY);
        const maxR = Math.max(140, this.safeZoneRadius - 60);
        if (dFromZone > maxR) {
          rx = this.safeZoneX + ((rx - this.safeZoneX) / dFromZone) * maxR;
          ry = this.safeZoneY + ((ry - this.safeZoneY) / dFromZone) * maxR;
        }
        const ring = this.add
          .image(rx, ry, 'vfx_ring')
          .setDepth(5)
          .setTint(0xffe066)
          .setScale(0.95)
          .setAlpha(0.85);
        this.rainDrops.push({ x: rx, y: ry, ttl: 0.65, maxTtl: 0.65, ring });
      }
    }

    for (let i = this.rainDrops.length - 1; i >= 0; i--) {
      const rd = this.rainDrops[i];
      rd.ttl -= dt;
      const ratio = Math.max(0, rd.ttl / rd.maxTtl);
      rd.ring.setScale(0.25 + ratio * 0.75).setAlpha(0.35 + (1 - ratio) * 0.65);

      if (rd.ttl <= 0) {
        rd.ring.destroy();
        this.rainDrops.splice(i, 1);

        const q = rollQualityTier(1.5, 2, this.elapsedSec > 85 ? 5 : 4);
        const el = rollSwordElement(0.65);
        this.spawnRandomGroundSword(rd.x, rd.y, q, el, true);
        this.spawnShockwave(rd.x, rd.y, getQuality(q).colorInt, 1.45);

        // Impact splash damages non-player cultivators caught dead-center
        for (const c of this.cultivators) {
          if (!c.alive || c.isPlayer) continue;
          if (Math.hypot(c.x - rd.x, c.y - rd.y) < 54) {
            c.hp -= 22;
            c.triggerHitFlash();
            if (c.hp <= 0 && c.alive) {
              c.alive = false;
              this.handleCultivatorDeath(c, null);
            }
          }
        }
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

    // Dynamic zoom-out as player's sword formation expands, scaled by RENDER_DPR for crisp Retina output!
    const cssWidth = cam.width / RENDER_DPR;
    const baseScale = Math.min(cssWidth / 410, 1.05);
    const radiusFactor = Math.max(0.56, 1 - Math.max(0, this.player.formation.outerRadius - 85) / 480);
    const targetZoom = Math.max(0.48, Math.min(1.02, baseScale * radiusFactor)) * RENDER_DPR;
    cam.setZoom(Phaser.Math.Linear(cam.zoom, targetZoom, dt * 2.2));
    this.joystick?.syncZoom();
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

    // Radiant golden aura around the central plaza when Spirit-Gathering is live
    if (this.plazaActive) {
      const pulse = 0.55 + Math.sin(this.elapsedSec * 5.2) * 0.35;
      g.lineStyle(5, 0xffe066, pulse);
      g.strokeCircle(0, 0, 248);
      g.lineStyle(16, 0xffe066, pulse * 0.18);
      g.strokeCircle(0, 0, 256);
    }

    // Safe zone boundary (Battle Royale mode) — vivid crimson ring + outer crimson miasma veil
    if (this.mode === 'survival') {
      const pulse = 0.75 + Math.sin(this.elapsedSec * 4) * 0.22;
      const outerSpan = Math.max(0, this.mapRadius - this.safeZoneRadius + 240);
      if (outerSpan > 20) {
        g.lineStyle(outerSpan, 0x8f0f2a, 0.22);
        g.strokeCircle(this.safeZoneX, this.safeZoneY, this.safeZoneRadius + outerSpan * 0.5);
      }
      g.lineStyle(24, 0xb8183b, 0.24);
      g.strokeCircle(this.safeZoneX, this.safeZoneY, this.safeZoneRadius + 12);
      g.lineStyle(7, 0xff2e55, pulse);
      g.strokeCircle(this.safeZoneX, this.safeZoneY, this.safeZoneRadius);
    }
  }

  private drawOffscreenIndicators(): void {
    const g = this.edgeIndicators;
    g.clear();
    for (let i = 0; i < this.indicatorLabels.length; i++) {
      this.indicatorLabels[i].mainText.setVisible(false);
      this.indicatorLabels[i].distText.setVisible(false);
    }
    if (!this.player?.alive) return;

    const cam = this.cameras.main;
    const w = cam.width;
    const h = cam.height;
    const cx = w / 2;
    const cy = h / 2;
    const d = RENDER_DPR;
    const invZoom = 1 / Math.max(0.1, cam.zoom);
    g.setPosition(cx, cy).setScale(invZoom);

    const worldHalfW = (w / cam.zoom) * 0.48;
    const worldHalfH = (h / cam.zoom) * 0.46;

    // Safe rectangular screen border margins avoiding top HUD & bottom touch zone
    const left = 26 * d;
    const right = w - 26 * d;
    const top = 104 * d;
    const bottom = h - 78 * d;

    interface IndicatorTarget {
      wx: number;
      wy: number;
      dist: number;
      ringColor: number;
      fillColor: number;
      label: string;
      textColor: string;
      priority: number;
      pulse: boolean;
    }

    const candidates: IndicatorTarget[] = [];

    // 1. Active landmarks (Spirit Chest, Ancient Sword Tomb & energized Central Plaza)
    if (this.plazaActive) {
      const dx = -this.player.x;
      const dy = -this.player.y;
      if (Math.abs(dx) >= worldHalfW || Math.abs(dy) >= worldHalfH) {
        candidates.push({
          wx: 0,
          wy: 0,
          dist: Math.hypot(dx, dy),
          ringColor: 0xffe066,
          fillColor: 0x4f3a08,
          label: '台',
          textColor: '#fff0a6',
          priority: 86,
          pulse: true,
        });
      }
    }

    for (const lm of this.landmarks) {
      if (!lm.active) continue;
      const dx = lm.x - this.player.x;
      const dy = lm.y - this.player.y;
      if (Math.abs(dx) < worldHalfW && Math.abs(dy) < worldHalfH) continue;
      const isRelic = lm.kind === 'relic';
      const isMerchant = lm.kind === 'merchant';
      candidates.push({
        wx: lm.x,
        wy: lm.y,
        dist: Math.hypot(dx, dy),
        ringColor: isRelic ? 0xffe46b : isMerchant ? 0xffb84d : lm.kind === 'chest' ? 0xffd84d : 0x5ee8dc,
        fillColor: isRelic ? 0x7d1c12 : isMerchant ? 0x6b2810 : lm.kind === 'chest' ? 0x5c3608 : 0x10403b,
        label: isRelic ? '神' : isMerchant ? '商' : lm.kind === 'chest' ? '匣' : '冢',
        textColor: isRelic ? '#fff3a8' : isMerchant ? '#ffe89c' : lm.kind === 'chest' ? '#ffe88a' : '#8ef7ee',
        priority: isRelic ? 99 : isMerchant ? 94 : 90,
        pulse: true,
      });
    }

    // 1.5 Off-screen Wild Spirit Beasts (always highlight ★Shiny beasts map-wide + nearby normal beasts!)
    for (let i = 0; i < this.wildBeasts.length; i++) {
      const wb = this.wildBeasts[i];
      if (wb.capturing) continue;
      const dx = wb.x - this.player.x;
      const dy = wb.y - this.player.y;
      if (Math.abs(dx) < worldHalfW && Math.abs(dy) < worldHalfH) continue;
      const dist = Math.hypot(dx, dy);
      if (wb.shiny || dist < 820) {
        candidates.push({
          wx: wb.x,
          wy: wb.y,
          dist,
          ringColor: wb.shiny ? 0xffe878 : BEASTS[wb.beastId].colorInt,
          fillColor: wb.shiny ? 0x5e4108 : 0x10382e,
          label: wb.shiny ? '★兽' : '灵兽',
          textColor: wb.shiny ? '#fff5b8' : '#b8ffea',
          priority: wb.shiny ? 96 : 82,
          pulse: wb.shiny,
        });
      }
    }
    candidates.sort((a, b) => b.priority - a.priority || a.dist - b.dist);

    // 2. Off-screen enemy cultivators (smartly prioritize Relic Holder, Boss, nearby threats & closest prey!)
    const playerPower = Math.max(20, this.player.formation.totalPower);
    const offscreenEnemies: IndicatorTarget[] = [];
    for (let i = 0; i < this.cultivators.length; i++) {
      const enemy = this.cultivators[i];
      if (!enemy.alive || enemy.isPlayer) continue;
      const dx = enemy.x - this.player.x;
      const dy = enemy.y - this.player.y;
      if (Math.abs(dx) < worldHalfW && Math.abs(dy) < worldHalfH) continue;

      const dist = Math.hypot(dx, dy);
      const ratio = enemy.formation.totalPower / playerPower;
      const powerText =
        enemy.formation.totalPower >= 1000
          ? `${(enemy.formation.totalPower / 1000).toFixed(1)}k`
          : `${enemy.formation.totalPower}`;

      if (enemy.hasRelic) {
        offscreenEnemies.push({
          wx: enemy.x,
          wy: enemy.y,
          dist,
          ringColor: 0xffe46b,
          fillColor: 0x8f1a10,
          label: '神',
          textColor: '#fff4ad',
          priority: 105,
          pulse: true,
        });
      } else if (enemy.isBoss) {
        offscreenEnemies.push({
          wx: enemy.x,
          wy: enemy.y,
          dist,
          ringColor: 0xffd84d,
          fillColor: 0x8f122b,
          label: '尊',
          textColor: '#ffe484',
          priority: 100,
          pulse: true,
        });
      } else if (ratio >= 1.25) {
        // Strong threat — crimson pulse warning!
        offscreenEnemies.push({
          wx: enemy.x,
          wy: enemy.y,
          dist,
          ringColor: 0xff3b5c,
          fillColor: 0x5e1222,
          label: dist < 680 ? '危' : powerText,
          textColor: '#ffccd5',
          priority: dist < 800 ? 85 : 50,
          pulse: dist < 760,
        });
      } else if (ratio <= 0.85) {
        // Huntable weaker prey — inviting emerald-gold badge!
        offscreenEnemies.push({
          wx: enemy.x,
          wy: enemy.y,
          dist,
          ringColor: 0x52e89c,
          fillColor: 0x133d2c,
          label: powerText,
          textColor: '#d7ffea',
          priority: 65,
          pulse: false,
        });
      } else {
        // Even rival — warm amber badge
        offscreenEnemies.push({
          wx: enemy.x,
          wy: enemy.y,
          dist,
          ringColor: 0xff9d3b,
          fillColor: 0x4d2a0d,
          label: powerText,
          textColor: '#ffebd1',
          priority: 55,
          pulse: false,
        });
      }
    }

    // Sort enemies by distance (always keeping Boss & close urgent danger on top), cap to 4 enemies
    offscreenEnemies.sort((a, b) => {
      if (a.priority >= 85 && b.priority < 85) return -1;
      if (b.priority >= 85 && a.priority < 85) return 1;
      return a.dist - b.dist;
    });

    const selected = [...candidates.slice(0, 2), ...offscreenEnemies.slice(0, 4)];
    const pulseWave = 0.5 + 0.5 * Math.sin(this.elapsedSec * 7.5);

    for (let idx = 0; idx < selected.length && idx < this.indicatorLabels.length; idx++) {
      const target = selected[idx];
      const dx = target.wx - this.player.x;
      const dy = target.wy - this.player.y;
      const angle = Math.atan2(dy, dx);

      // Exact ray intersection with viewport safe rectangle
      const tx = dx !== 0 ? ((dx > 0 ? right : left) - cx) / dx : Infinity;
      const ty = dy !== 0 ? ((dy > 0 ? bottom : top) - cy) / dy : Infinity;
      const t = Math.min(Math.abs(tx), Math.abs(ty));
      let sx = cx + dx * t;
      let sy = cy + dy * t;

      // Avoid bottom-right skill arc & top-left minimap cleanly
      if (sx > w - 165 * d && sy > h - 180 * d) {
        if (sx > w - 50 * d) sy = h - 184 * d;
        else sx = w - 170 * d;
      }
      if (sx < 114 * d && sy < 194 * d) {
        if (sx < 45 * d) sy = 198 * d;
        else sx = 118 * d;
      }

      // Local coordinates relative to screen center (since g is placed at (cx, cy) with scale invZoom)
      const lx = sx - cx;
      const ly = sy - cy;

      // Scale badge slightly larger as target gets closer
      const proximity = Math.max(0, Math.min(1, 1 - (target.dist - 240) / 1400));
      const badgeR = (13.5 + proximity * 3.5) * d;

      // Optional danger/boss pulsing outer glow ring
      if (target.pulse) {
        g.lineStyle(2.5 * d, target.ringColor, 0.25 + pulseWave * 0.45);
        g.strokeCircle(lx, ly, badgeR + (3 + pulseWave * 3) * d);
      }

      // Outer directional chevron pointing strictly toward the target
      const tipDist = badgeR + 9 * d;
      const baseDist = badgeR - 1 * d;
      const tipX = lx + Math.cos(angle) * tipDist;
      const tipY = ly + Math.sin(angle) * tipDist;
      const side1X = lx + Math.cos(angle + 0.52) * baseDist;
      const side1Y = ly + Math.sin(angle + 0.52) * baseDist;
      const side2X = lx + Math.cos(angle - 0.52) * baseDist;
      const side2Y = ly + Math.sin(angle - 0.52) * baseDist;

      g.fillStyle(target.ringColor, 0.96);
      g.fillTriangle(tipX, tipY, side1X, side1Y, side2X, side2Y);

      // Circular Wulin medallion body
      g.fillStyle(target.fillColor, 0.92);
      g.fillCircle(lx, ly, badgeR);
      g.lineStyle(2.2 * d, target.ringColor, 0.98);
      g.strokeCircle(lx, ly, badgeR);

      // Center label (Power / 危 / 尊 / 匣 / 冢) + distance in meters below (cached to avoid canvas text redraws)
      const slot = this.indicatorLabels[idx];
      if (slot.lastLabel !== target.label) {
        slot.lastLabel = target.label;
        slot.mainText.setText(target.label);
      }
      if (slot.lastColor !== target.textColor) {
        slot.lastColor = target.textColor;
        slot.mainText.setColor(target.textColor);
      }
      slot.mainText
        .setScale(invZoom)
        .setPosition(cx + lx * invZoom, cy + ly * invZoom)
        .setVisible(true);

      const meters = `${Math.max(1, Math.round(target.dist / 36))}m`;
      if (slot.lastDist !== meters) {
        slot.lastDist = meters;
        slot.distText.setText(meters);
      }
      slot.distText
        .setScale(invZoom)
        .setPosition(cx + lx * invZoom, cy + (ly + badgeR + 8 * d) * invZoom)
        .setVisible(true);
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
    const midX = (x1 + x2) / 2 + (Math.random() - 0.5) * 28;
    const midY = (y1 + y2) / 2 + (Math.random() - 0.5) * 28;
    gfx.lineStyle(5, 0xa875ff, 0.45);
    gfx.beginPath();
    gfx.moveTo(x1, y1);
    gfx.lineTo(midX, midY);
    gfx.lineTo(x2, y2);
    gfx.strokePath();
    gfx.lineStyle(2.8, 0x7cc6ff, 0.96);
    gfx.strokePath();
    gfx.lineStyle(1.3, 0xffffff, 1);
    gfx.strokePath();

    this.vfxList.push({
      sprite: gfx,
      life: 0,
      maxLife: 0.16,
      vx: 0,
      vy: 0,
      scaleFrom: 1,
      scaleTo: 1,
      fade: true,
    });
  }

  private spawnSkyLightningPillar(tx: number, ty: number): void {
    const gfx = this.add.graphics().setDepth(26);
    const topY = ty - 340;
    const j1x = tx + (Math.random() - 0.5) * 26;
    const j1y = ty - 220;
    const j2x = tx + (Math.random() - 0.5) * 26;
    const j2y = ty - 110;

    // Outer violet-gold pillar glow
    gfx.lineStyle(22, 0x9b6bff, 0.34);
    gfx.beginPath();
    gfx.moveTo(tx, topY);
    gfx.lineTo(j1x, j1y);
    gfx.lineTo(j2x, j2y);
    gfx.lineTo(tx, ty);
    gfx.strokePath();

    // Inner bright electric core
    gfx.lineStyle(7, 0x8be2ff, 0.95);
    gfx.strokePath();
    gfx.lineStyle(3, 0xffffff, 1);
    gfx.strokePath();

    this.vfxList.push({
      sprite: gfx,
      life: 0,
      maxLife: 0.32,
      vx: 0,
      vy: 0,
      scaleFrom: 1,
      scaleTo: 1,
      fade: true,
    });
    this.spawnShockwave(tx, ty, 0xb388ff, 1.9);
    this.spawnSparkBurst(tx, ty, 0xd8c2ff, 10);
  }

  private spawnVampireOrb(x1: number, y1: number, x2: number, y2: number): void {
    if (this.vfxList.length > 135) return;
    const orb = this.add
      .image(x1, y1, 'vfx_spark')
      .setDepth(26)
      .setScale(0.62)
      .setTint(0xff3878)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: orb,
      x: x2,
      y: y2,
      scale: 0.18,
      alpha: 0.2,
      duration: 260,
      ease: 'Cubic.In',
      onComplete: () => orb.destroy(),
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
        resolution: RENDER_DPR,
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
    const leaderId = ranked.length > 0 && ranked[0].formation.totalPower >= 80 ? ranked[0].id : null;
    for (let i = 0; i < alive.length; i++) {
      alive[i].isLeader = alive[i].id === leaderId;
    }
    const rank = Math.max(1, ranked.findIndex((c) => c.id === this.player!.id) + 1);
    const realm = REALMS[this.player.realmIndex] ?? REALMS[0];

    const dZone = Math.hypot(this.player.x - this.safeZoneX, this.player.y - this.safeZoneY);
    const inDangerZone = this.mode === 'survival' && dZone > this.safeZoneRadius;

    const dashTotal = Math.max(1.4, this.player.dashBaseCd * this.player.dashCdMult);
    const burstTotal = Math.max(3.5, this.player.burstBaseCd * (this.player.character?.burstCooldownMult ?? 1) * this.player.burstCdMult);
    const shieldTotal = this.player.shieldBaseCd * this.player.guardCdMult;

    const activeBuffs: HudSnapshot['activeBuffs'] = [];
    if (this.player.hasRelic) {
      activeBuffs.push({
        id: 'relic',
        label: `★神器·战力+30% ${Math.ceil(this.player.relicTimer)}s`,
        color: '#ffe46b',
      });
    }
    if (this.player.burstActive) {
      const ch = this.player.character;
      activeBuffs.push({
        id: 'burst',
        label: `${ch?.ultimateShort ?? '爆发'} ${Math.ceil(this.player.burstTimer)}s`,
        color: ch?.primaryHex ?? '#ffe066',
      });
    }
    if (this.player.shieldActive) {
      activeBuffs.push({
        id: 'shield',
        label: `护盾 ${Math.ceil(this.player.shieldHp)}`,
        color: '#7ef6ff',
      });
    }
    if (this.player.frenzyTimer > 0) {
      activeBuffs.push({
        id: 'frenzy',
        label: `狂暴 ${Math.ceil(this.player.frenzyTimer)}s`,
        color: '#ff7866',
      });
    }
    if (this.player.windBoostTimer > 0) {
      activeBuffs.push({ id: 'wind', label: `极速+45% ${Math.ceil(this.player.windBoostTimer)}s`, color: '#7ef7e0' });
    }
    if (this.player.inSpring) {
      activeBuffs.push({ id: 'spring', label: '灵泉回血', color: '#62f5b8' });
    }
    if (this.player.plazaBuffActive) {
      activeBuffs.push({ id: 'plaza', label: '聚灵剑速', color: '#ffe066' });
    }

    const snapshot: HudSnapshot = {
      mode: this.mode,
      power: this.player.formation.totalPower,
      swordCount: this.player.formation.totalLogicalSwords,
      visualSwordCount: this.player.formation.swords.length,
      hp: Math.max(0, Math.ceil(this.player.hp)),
      maxHp: Math.ceil(this.player.maxHp),
      shieldHp: Math.max(0, Math.ceil(this.player.shieldHp)),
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
      dashCdSec: this.player.dashCd,
      burstCdRatio: this.player.burstCd / burstTotal,
      burstCdSec: this.player.burstCd,
      burstActive: this.player.burstActive,
      burstRemainSec: this.player.burstTimer,
      shieldActive: this.player.shieldActive,
      shieldCdRatio: this.player.shieldCd / shieldTotal,
      shieldCdSec: this.player.shieldCd,
      shieldRemainSec: this.player.shieldTimer,
      compactMode: this.player.compactMode,
      finalShowdown: this.finalShowdownActive,
      fps: this.perfMonitor.getAverageFps(),
      qualityLevel: this.perfMonitor.getQuality(),
      leaderboard: ranked.map((c) => {
        const cr = REALMS[c.realmIndex] ?? REALMS[0];
        return {
          id: c.id,
          name: c.name,
          power: c.formation.totalPower,
          swords: c.formation.totalLogicalSwords,
          kills: c.kills,
          isPlayer: c.isPlayer,
          isBoss: c.isBoss,
          realmShort: cr.name.slice(0, 2),
          realmColor: cr.colorHex,
        };
      }),
      activeEventBanner: this.activeEventBanner
        ? {
            title: this.activeEventBanner.title,
            subtitle: this.activeEventBanner.subtitle,
            color: this.activeEventBanner.color,
          }
        : null,
      activeBoss: (() => {
        let nearestBoss: CultivatorEntity | null = null;
        let bestDist = Infinity;
        for (let i = 0; i < alive.length; i++) {
          const c = alive[i];
          if (!c.isBoss) continue;
          const d = Math.hypot(c.x - this.player!.x, c.y - this.player!.y);
          if (d < bestDist) {
            bestDist = d;
            nearestBoss = c;
          }
        }
        if (!nearestBoss) return null;
        return {
          name: nearestBoss.name,
          hp: Math.max(0, Math.ceil(nearestBoss.hp)),
          maxHp: Math.max(1, Math.ceil(nearestBoss.maxHp)),
          vulnerable: nearestBoss.bossVulnerableTimer > 0,
        };
      })(),
      topQualityTier: this.player.formation.highestTier,
      talentsCount: Object.values(this.player.talentStacks).reduce((a, b) => a + b, 0),
      activeSynergies: this.player.activeSynergies.map((syn) => ({
        id: syn.id,
        name: syn.name,
        awakenedName: syn.awakenedName,
        short: syn.short,
        color: syn.color,
        desc: syn.desc,
        awakenedDesc: syn.awakenedDesc,
        awakened: syn.awakened,
      })),
      activeBuffs,
      soulCoins: this.soulCoins,
      ownedRelics: this.ownedRelics.map((rid) => ({
        id: rid,
        name: RELICS[rid].name,
        color: RELICS[rid].color,
        desc: RELICS[rid].desc,
      })),
      squadBeasts: this.squadBeasts.map((cb) => ({
        id: cb.beastId,
        name: BEASTS[cb.beastId].name,
        color: BEASTS[cb.beastId].colorHex,
        shiny: cb.shiny,
      })),
      qualityBreakdown: (() => {
        const arr = [0, 0, 0, 0, 0, 0, 0];
        for (const s of this.player!.formation.swords) {
          arr[s.quality] = (arr[s.quality] ?? 0) + Math.max(1, s.stack);
        }
        return arr;
      })(),
      matchStats: {
        perfectDodges: this.matchPerfectDodges,
        critHits: this.matchCritHits,
        maxStreak: this.matchMaxStreak,
      },
      minimap: {
        mapRadius: this.mapRadius,
        playerX: this.player.x,
        playerY: this.player.y,
        playerAngle: this.playerHeadingAngle,
        safeZoneX: this.safeZoneX,
        safeZoneY: this.safeZoneY,
        safeZoneRadius: this.safeZoneRadius,
        targetZoneRadius: this.targetZoneRadius,
        hasShrinkZone: this.mode === 'survival',
        relicHolder: (() => {
          const rh = alive.find((c) => c.hasRelic);
          return rh ? { x: rh.x, y: rh.y, isPlayer: rh.isPlayer } : null;
        })(),
        wildBeasts: this.wildBeasts
          .filter((wb) => !wb.capturing)
          .map((wb) => ({
            x: wb.x,
            y: wb.y,
            color: wb.shiny ? '#ffe878' : BEASTS[wb.beastId].colorHex,
            shiny: wb.shiny,
          })),
        enemies: alive
          .filter((c) => !c.isPlayer)
          .map((c) => {
            const pPower = Math.max(20, this.player!.formation.totalPower);
            const ratio = c.formation.totalPower / pPower;
            const threat: 'weak' | 'even' | 'strong' | 'boss' = c.isBoss
              ? 'boss'
              : ratio >= 1.25
                ? 'strong'
                : ratio <= 0.85
                  ? 'weak'
                  : 'even';
            return { x: c.x, y: c.y, threat };
          }),
        landmarks: this.landmarks
          .filter((lm) => lm.active)
          .map((lm) => ({ x: lm.x, y: lm.y, kind: lm.kind })),
        rareSwords: this.groundSwords
          .filter((g) => g.active && g.quality >= 4)
          .slice(0, 14)
          .map((g) => ({ x: g.x, y: g.y, color: getQuality(g.quality).colorHex })),
        springs: this.healingSprings.map((sp) => ({ x: sp.x, y: sp.y })),
        windPads: this.windPads.map((wp) => ({ x: wp.x, y: wp.y, ready: wp.cooldown <= 0 })),
        plazaActive: this.plazaActive,
      },
    };

    gameBridge.emit('hud', snapshot);
  }

  private finishMatch(victory: boolean, killerName?: string): void {
    if (!this.matchRunning || !this.player) return;
    this.matchRunning = false;
    this.matchPaused = false;
    this.victoryCinematicTimer = 0;
    this.waitingForTalent = false;
    this.waitingForMerchant = false;
    this.currentMerchantOffers = [];
    this.pendingMerchantBreakthrough = null;
    this.plazaActive = false;
    this.swordRainTimer = 0;
    this.finalShowdownActive = false;
    this.plazaLabel.setVisible(false);
    this.centerBagua.setAlpha(0.18).setTint(0xfff2c2);
    this.joystick?.setEnabled(false);

    const alive = this.cultivators.filter((c) => c.alive);
    const finalRank = victory ? 1 : Math.max(2, alive.length + 1);
    const realm = REALMS[this.player.realmIndex] ?? REALMS[0];

    const prevSave = saveManager.get();
    const prevRank = evaluateRank({
      bestPower: Math.max(prevSave.records.survival.bestPower, prevSave.records.endless.bestPower),
      totalWins: prevSave.records.survival.wins + prevSave.records.endless.wins,
      totalKills: prevSave.totalKills,
    });

    const greedBonus = this.hasRelic('greed_seal') ? Math.round((this.player.kills * 8 + 20) * 0.45) : 0;
    const { earnedStones, newAchievements, completedBounties, isNewRecord } = saveManager.recordMatchResult({
      mode: this.mode,
      difficulty: this.difficulty,
      victory,
      rank: finalRank,
      peakPower: Math.max(this.player.peakPower, this.player.formation.totalPower),
      kills: this.player.kills,
      swordsDevoured: this.player.swordsDevoured,
      survivalSec: this.elapsedSec,
      realmIndex: this.player.realmIndex,
      bonusStones: this.relicBonusStones + greedBonus,
      chestsOpened: this.matchChestsOpened,
      merchantBuys: this.matchMerchantBuys,
      beastsCaptured: this.capturedThisMatch.length,
    });
    const nextSave = saveManager.get();
    const nextRank = evaluateRank({
      bestPower: Math.max(nextSave.records.survival.bestPower, nextSave.records.endless.bestPower),
      totalWins: nextSave.records.survival.wins + nextSave.records.endless.wins,
      totalKills: nextSave.totalKills,
    });
    const rankPromotedTo = nextRank.tier.minScore > prevRank.tier.minScore ? nextRank.tier.name : undefined;
    void cloudSaveService.syncUp(true);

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
      isNewRecord,
      capturedBeasts: [...this.capturedThisMatch],
      completedBounties,
      rankPromotedTo,
      perfectDodges: this.matchPerfectDodges,
      critHits: this.matchCritHits,
      maxStreak: this.matchMaxStreak,
    };

    gameBridge.emit('matchEnd', summary);
  }
}
