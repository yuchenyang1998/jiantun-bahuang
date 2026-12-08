export type QualityTier = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type SwordElement = 'standard' | 'saber' | 'thunder' | 'ice' | 'fire' | 'vampire' | 'heavy';

export type GameModeId = 'survival' | 'endless';
export type DifficultyId = 'casual' | 'normal' | 'master' | 'immortal';
export type CharacterSignatureId =
  | 'lotus_heal'
  | 'frost_nova'
  | 'thunder_blink'
  | 'crimson_frenzy'
  | 'taiji_mirror'
  | 'wanjian_emperor';

export type BeastId =
  | 'frost_fox'
  | 'thunder_bird'
  | 'flame_qilin'
  | 'jade_turtle'
  | 'blood_bat'
  | 'jade_deer'
  | 'iron_tiger'
  | 'celestial_dragon';
export type WorkStationId = 'mine' | 'furnace' | 'forge';
export type ArtifactId =
  | 'spirit_pearl'
  | 'sword_sheath'
  | 'void_talisman'
  | 'golden_toad'
  | 'soul_bell'
  | 'beast_banner';
export type RelicId =
  | 'phoenix_doll'
  | 'copy_gourd'
  | 'thorn_shell'
  | 'dash_thunder'
  | 'kill_giant'
  | 'dual_element'
  | 'beast_bell'
  | 'greed_seal';

export interface BeastConfig {
  id: BeastId;
  name: string;
  title: string;
  rarity: 'common' | 'rare' | 'epic' | 'mythic';
  colorHex: string;
  colorInt: number;
  accentHex: string;
  skillName: string;
  skillDesc: string;
  skillCooldown: number;
  workBonusLabel: string;
  stonesPerHour: number;
  battleStatBonus: {
    speedPct?: number;
    orbitSpeedPct?: number;
    atkPct?: number;
    maxHpFlat?: number;
    magnetPct?: number;
    critDmgPct?: number;
    bonusStartSword?: boolean;
    bonusTier3Sword?: boolean;
  };
}

export interface OwnedBeast {
  id: BeastId;
  count: number;
  stars: number;
  shiny: boolean;
}

export interface ArtifactConfig {
  id: ArtifactId;
  name: string;
  tag: string;
  color: string;
  desc: string;
  unlockCost: number;
  maxLevel: number;
  upgradeBaseCost: number;
  upgradeCostMult: number;
  perLevelLabel: string;
}

export interface RelicConfig {
  id: RelicId;
  name: string;
  rarity: 'rare' | 'epic' | 'legendary';
  color: string;
  desc: string;
  costSouls: number;
}

export interface MerchantOffer {
  offerId: string;
  kind: 'relic' | 'sword_pack' | 'divine_sword' | 'temper_atk';
  relicId?: RelicId;
  title: string;
  desc: string;
  color: string;
  costType: 'souls' | 'hp_pct';
  costValue: number;
}

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  short: string;
  aiHpMult: number;
  aiSpeedMult: number;
  aiBonusSwords: number;
  aiMinQuality: QualityTier;
  zoneSpeedMult: number;
  bossIntervalSec: number;
  stoneMult: number;
  accentColor: string;
}

export type GraphicsQuality = 'auto' | 'high' | 'medium' | 'low';

export type JoystickMode = 'floating' | 'fixed';

export type AIPersonality = 'gatherer' | 'hunter' | 'opportunist' | 'treasure' | 'balanced';

export interface QualityConfig {
  tier: QualityTier;
  id: string;
  name: string;
  shortName: string;
  colorHex: string;
  colorInt: number;
  glowHex: string;
  glowInt: number;
  coreHex: string;
  atkMult: number;
  durabilityMult: number;
  powerValue: number;
  scale: number;
  spawnWeight: number;
  trailAlpha: number;
  lore: string;
}

export interface SwordTypeConfig {
  id: SwordElement;
  name: string;
  shortName: string;
  accentHex: string;
  accentInt: number;
  atkFactor: number;
  durabilityFactor: number;
  speedFactor: number;
  dropWeight: number;
  traitTitle: string;
  traitDesc: string;
  lore: string;
}

export interface RealmConfig {
  index: number;
  name: string;
  title: string;
  minPower: number;
  colorHex: string;
  colorInt: number;
  maxHpBonus: number;
  speedBonus: number;
  orbitSpeedBonus: number;
  auraRadius: number;
  triggersTalent: boolean;
}

export interface CharacterConfig {
  id: string;
  name: string;
  epithet: string;
  roleTag: string;
  tierLabel: string;
  desc: string;
  passiveTitle: string;
  passiveDesc: string;
  signatureId: CharacterSignatureId;
  signatureDesc: string;
  ultimateName: string;
  ultimateShort: string;
  ultimateDesc: string;
  dashName: string;
  shieldName: string;
  burstAtkBonus: number;
  burstDurationSec: number;
  innateVampireBonus?: number;
  primaryHex: string;
  primaryInt: number;
  accentHex: string;
  accentInt: number;
  robeHex: string;
  cost: number;
  baseHp: number;
  baseSpeed: number;
  baseOrbitSpeed: number;
  magnetMult: number;
  dashCooldownMult: number;
  burstCooldownMult: number;
  devourBonusRate: number;
  startingSwords: Array<{ quality: QualityTier; element: SwordElement; count: number }>;
  elementBonus?: {
    element: SwordElement;
    bonusAtkPct: number;
  };
}

export type TalentRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface TalentConfig {
  id: string;
  name: string;
  rarity: TalentRarity;
  icon: string;
  desc: string;
  maxStacks: number;
  applyKey:
    | 'orbitSpeed'
    | 'orbitRadius'
    | 'swordAtk'
    | 'swordDurability'
    | 'moveSpeed'
    | 'magnetRange'
    | 'maxHp'
    | 'dashCd'
    | 'burstPower'
    | 'vampireAura'
    | 'thunderChain'
    | 'iceChill'
    | 'fireBurn'
    | 'heavyGuard'
    | 'synthesisBoost'
    | 'devourFrenzy'
    | 'giantKiller'
    | 'spawnEliteSwords';
  value: number;
}

export interface MetaUpgradeConfig {
  id:
    | 'initSwords'
    | 'maxHp'
    | 'orbitSpeed'
    | 'magnet'
    | 'stoneGain'
    | 'critRate'
    | 'skillHaste'
    | 'startingSouls';
  name: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  costMult?: number;
  perLevelLabel: string;
}

export interface AchievementConfig {
  id: string;
  name: string;
  desc: string;
  rewardStones: number;
}

export type DailyBountyMetric =
  | 'kills'
  | 'swords'
  | 'beasts'
  | 'merchantBuys'
  | 'chests'
  | 'peakPower'
  | 'matches'
  | 'survivalSec';

export interface DailyBountyConfig {
  id: string;
  title: string;
  desc: string;
  metric: DailyBountyMetric;
  target: number;
  rewardStones: number;
}

export interface DailyBountyState {
  dateKey: string;
  progress: Record<string, number>;
  claimedIds: string[];
  bonusClaimed: boolean;
}

export interface GameModeConfig {
  id: GameModeId;
  name: string;
  subtitle: string;
  durationHint: string;
  desc: string;
  mapRadius: number;
  aiCount: number;
  hasShrinkZone: boolean;
  stoneMult: number;
}

export interface SwordData {
  uid: number;
  quality: QualityTier;
  element: SwordElement;
  atk: number;
  durability: number;
  maxDurability: number;
  /** Logical sword stack count represented by this sprite (usually 1; >1 when condensed at high counts) */
  stack: number;
  ringIndex: number;
  angle: number;
  targetAngle: number;
  radius: number;
  hitFlash: number;
  clashCooldown: number;
  burnTimer: number;
}

export interface PlayerSettings {
  soundEnabled: boolean;
  musicEnabled: boolean;
  voiceEnabled: boolean;
  volume: number;
  vibration: boolean;
  graphics: GraphicsQuality;
  joystickMode: JoystickMode;
  showDamageNumbers: boolean;
}

export interface ModeRecord {
  bestPower: number;
  bestKills: number;
  bestSurvivalSec: number;
  wins: number;
  gamesPlayed: number;
}

export interface CloudMeta {
  syncCode: string;
  alias?: string;
  lastSyncedAt?: number;
}

export interface SaveData {
  version: number;
  spiritStones: number;
  selectedCharacterId: string;
  selectedModeId: GameModeId;
  selectedDifficulty: DifficultyId;
  unlockedCharacters: string[];
  metaUpgrades: Record<MetaUpgradeConfig['id'], number>;
  discoveredQualities: number[];
  discoveredElements: SwordElement[];
  unlockedAchievements: string[];
  records: Record<GameModeId, ModeRecord>;
  totalKills: number;
  totalSwordsDevoured: number;
  highestRealmIndex: number;
  settings: PlayerSettings;
  cloud: CloudMeta;
  beasts: Partial<Record<BeastId, OwnedBeast>>;
  deployedBeastId: BeastId | null;
  workStations: Record<WorkStationId, BeastId | null>;
  workStationLevels: Record<WorkStationId, number>;
  lastBeastHarvestAt: number;
  beastHatchCount: number;
  characterLevels: Record<string, number>;
  artifacts: Partial<Record<ArtifactId, number>>;
  equippedArtifacts: ArtifactId[];
  dailyBounties: DailyBountyState;
  claimedCodexMilestones: string[];
}

export interface MinimapSnapshot {
  mapRadius: number;
  playerX: number;
  playerY: number;
  playerAngle: number;
  safeZoneX: number;
  safeZoneY: number;
  safeZoneRadius: number;
  targetZoneRadius: number;
  hasShrinkZone: boolean;
  enemies: Array<{
    x: number;
    y: number;
    threat: 'weak' | 'even' | 'strong' | 'boss';
  }>;
  landmarks: Array<{
    x: number;
    y: number;
    kind: 'chest' | 'tomb' | 'relic' | 'merchant';
  }>;
  relicHolder?: {
    x: number;
    y: number;
    isPlayer: boolean;
  } | null;
  wildBeasts?: Array<{
    x: number;
    y: number;
    color: string;
    shiny: boolean;
  }>;
  rareSwords: Array<{
    x: number;
    y: number;
    color: string;
  }>;
  springs: Array<{
    x: number;
    y: number;
  }>;
  windPads: Array<{
    x: number;
    y: number;
    ready: boolean;
  }>;
  plazaActive: boolean;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  power: number;
  swords: number;
  kills: number;
  isPlayer: boolean;
  isBoss: boolean;
  realmShort: string;
  realmColor: string;
}

export interface HudSnapshot {
  mode: GameModeId;
  power: number;
  swordCount: number;
  visualSwordCount: number;
  hp: number;
  maxHp: number;
  shieldHp: number;
  realmName: string;
  realmIndex: number;
  realmColor: string;
  nextRealmProgress: number;
  aliveCount: number;
  totalCount: number;
  rank: number;
  kills: number;
  elapsedSec: number;
  remainingSec: number | null;
  safeZoneShrinking: boolean;
  inDangerZone: boolean;
  dashCdRatio: number;
  dashCdSec: number;
  burstCdRatio: number;
  burstCdSec: number;
  burstActive: boolean;
  burstRemainSec: number;
  shieldActive: boolean;
  shieldCdRatio: number;
  shieldCdSec: number;
  shieldRemainSec: number;
  compactMode: boolean;
  finalShowdown: boolean;
  fps: number;
  qualityLevel: 'high' | 'medium' | 'low';
  leaderboard: LeaderboardEntry[];
  activeEventBanner: { title: string; subtitle: string; color: string } | null;
  activeBoss: {
    name: string;
    hp: number;
    maxHp: number;
    vulnerable: boolean;
  } | null;
  topQualityTier: QualityTier;
  talentsCount: number;
  activeSynergies: Array<{
    id: string;
    name: string;
    awakenedName: string;
    short: string;
    color: string;
    desc: string;
    awakenedDesc: string;
    awakened: boolean;
  }>;
  activeBuffs: Array<{ id: 'wind' | 'spring' | 'plaza' | 'burst' | 'shield' | 'frenzy' | 'relic'; label: string; color: string }>;
  soulCoins: number;
  ownedRelics: Array<{ id: RelicId; name: string; color: string; desc: string }>;
  squadBeasts: Array<{ id: BeastId; name: string; color: string; shiny: boolean }>;
  qualityBreakdown: number[];
  matchStats: {
    perfectDodges: number;
    critHits: number;
    maxStreak: number;
  };
  minimap: MinimapSnapshot;
}

export interface MatchSummary {
  mode: GameModeId;
  victory: boolean;
  rank: number;
  totalCount: number;
  power: number;
  peakPower: number;
  kills: number;
  swordsDevoured: number;
  peakSwords: number;
  survivalSec: number;
  realmIndex: number;
  realmName: string;
  earnedStones: number;
  newAchievements: AchievementConfig[];
  characterName: string;
  killerName?: string;
  isNewRecord?: boolean;
  capturedBeasts?: Array<{ id: BeastId; name: string; shiny: boolean }>;
  completedBounties?: DailyBountyConfig[];
  rankPromotedTo?: string;
  perfectDodges?: number;
  critHits?: number;
  maxStreak?: number;
}
