import { ARTIFACTS, getArtifactUpgradeCost, MAX_EQUIPPED_ARTIFACTS } from '../config/artifacts';
import {
  BEAST_EGG_COST,
  BEAST_LIST,
  BEASTS,
  computePendingWorkforceStones,
  getBeastStarUpCost,
  getWorkStationUpgradeCost,
  rollBeastEgg,
  WORK_STATION_MAX_LEVEL,
} from '../config/beasts';
import {
  createDailyBountyState,
  DAILY_ALL_CLEAR_BONUS,
  getDailyBountiesForDate,
  getTodayKey,
} from '../config/bounties';
import { CODEX_MILESTONES, computeCodexSummary } from '../config/codex';
import {
  ACHIEVEMENTS,
  DIFFICULTIES,
  GAME_MODES,
  getHeroAscensionCost,
  getMetaUpgradeCost,
  HERO_MAX_ASCENSION,
  META_UPGRADES,
} from '../config/meta';
import type {
  AchievementConfig,
  ArtifactId,
  BeastId,
  CloudMeta,
  DailyBountyConfig,
  DailyBountyMetric,
  DailyBountyState,
  DifficultyId,
  GameModeId,
  MetaUpgradeConfig,
  OwnedBeast,
  PlayerSettings,
  QualityTier,
  SaveData,
  SwordElement,
  WorkStationId,
} from '../types';

const STORAGE_KEY = 'jiantun_bahuang_save_v1';
const SYNC_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateSyncCode(): string {
  const chars: string[] = [];
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint8Array(8);
    crypto.getRandomValues(buf);
    for (let i = 0; i < 8; i++) {
      chars.push(SYNC_ALPHABET[buf[i] % SYNC_ALPHABET.length]);
    }
  } else {
    for (let i = 0; i < 8; i++) {
      chars.push(SYNC_ALPHABET[Math.floor(Math.random() * SYNC_ALPHABET.length)]);
    }
  }
  return `JT-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    spiritStones: 80,
    selectedCharacterId: 'lin_qingxuan',
    selectedModeId: 'survival',
    selectedDifficulty: 'normal',
    unlockedCharacters: ['lin_qingxuan'],
    metaUpgrades: {
      initSwords: 0,
      maxHp: 0,
      orbitSpeed: 0,
      magnet: 0,
      stoneGain: 0,
      critRate: 0,
      skillHaste: 0,
      startingSouls: 0,
    },
    discoveredQualities: [0, 1],
    discoveredElements: ['standard'],
    unlockedAchievements: [],
    records: {
      survival: { bestPower: 0, bestKills: 0, bestSurvivalSec: 0, wins: 0, gamesPlayed: 0 },
      endless: { bestPower: 0, bestKills: 0, bestSurvivalSec: 0, wins: 0, gamesPlayed: 0 },
    },
    totalKills: 0,
    totalSwordsDevoured: 0,
    highestRealmIndex: 0,
    settings: {
      soundEnabled: true,
      musicEnabled: true,
      voiceEnabled: true,
      volume: 0.78,
      vibration: true,
      graphics: 'auto',
      joystickMode: 'floating',
      showDamageNumbers: true,
    },
    cloud: {
      syncCode: generateSyncCode(),
    },
    beasts: {},
    deployedBeastId: null,
    workStations: {
      mine: null,
      furnace: null,
      forge: null,
    },
    workStationLevels: {
      mine: 1,
      furnace: 1,
      forge: 1,
    },
    lastBeastHarvestAt: Date.now(),
    beastHatchCount: 0,
    characterLevels: {},
    artifacts: {},
    equippedArtifacts: [],
    dailyBounties: createDailyBountyState(),
    claimedCodexMilestones: [],
  };
}

function normalizeSaveData(parsed: Partial<SaveData>, fallback: SaveData): SaveData {
  const syncCode =
    parsed.cloud?.syncCode && /^JT-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(parsed.cloud.syncCode)
      ? parsed.cloud.syncCode
      : fallback.cloud.syncCode;
  const unlockedCharacters = Array.from(new Set(['lin_qingxuan', ...(parsed.unlockedCharacters ?? [])]));
  const selectedCharacterId =
    parsed.selectedCharacterId && unlockedCharacters.includes(parsed.selectedCharacterId)
      ? parsed.selectedCharacterId
      : fallback.selectedCharacterId;
  const selectedModeId =
    parsed.selectedModeId && parsed.selectedModeId in GAME_MODES ? parsed.selectedModeId : fallback.selectedModeId;
  const selectedDifficulty =
    parsed.selectedDifficulty && parsed.selectedDifficulty in DIFFICULTIES
      ? parsed.selectedDifficulty
      : fallback.selectedDifficulty;

  const rawBeasts = parsed.beasts && typeof parsed.beasts === 'object' ? parsed.beasts : {};
  const cleanBeasts: Partial<Record<BeastId, OwnedBeast>> = {};
  for (const key of Object.keys(rawBeasts) as BeastId[]) {
    if (!(key in BEASTS)) continue;
    const item = rawBeasts[key];
    if (!item || typeof item !== 'object') continue;
    const count = Math.max(1, Math.floor(Number(item.count) || 1));
    const stars = Math.min(5, Math.max(1, Math.floor(Number(item.stars) || 1)));
    cleanBeasts[key] = { id: key, count, stars, shiny: Boolean(item.shiny) };
  }
  const deployedBeastId =
    parsed.deployedBeastId && cleanBeasts[parsed.deployedBeastId] ? parsed.deployedBeastId : null;
  const rawStations = parsed.workStations ?? fallback.workStations;
  const cleanStation = (bid: BeastId | null | undefined): BeastId | null =>
    bid && cleanBeasts[bid] ? bid : null;

  const rawStLevels = parsed.workStationLevels ?? fallback.workStationLevels;
  const cleanStLv = (val: unknown) => Math.min(WORK_STATION_MAX_LEVEL, Math.max(1, Math.floor(Number(val) || 1)));

  const rawCharLevels = parsed.characterLevels && typeof parsed.characterLevels === 'object' ? parsed.characterLevels : {};
  const cleanCharLevels: Record<string, number> = {};
  for (const [cid, lv] of Object.entries(rawCharLevels)) {
    cleanCharLevels[cid] = Math.min(HERO_MAX_ASCENSION, Math.max(0, Math.floor(Number(lv) || 0)));
  }

  const rawArtifacts = parsed.artifacts && typeof parsed.artifacts === 'object' ? parsed.artifacts : {};
  const cleanArtifacts: Partial<Record<ArtifactId, number>> = {};
  for (const key of Object.keys(rawArtifacts) as ArtifactId[]) {
    if (!(key in ARTIFACTS)) continue;
    const lv = Math.min(ARTIFACTS[key].maxLevel, Math.max(0, Math.floor(Number(rawArtifacts[key]) || 0)));
    if (lv > 0) cleanArtifacts[key] = lv;
  }
  const equippedArtifacts = Array.from(
    new Set(
      (Array.isArray(parsed.equippedArtifacts) ? parsed.equippedArtifacts : []).filter(
        (id): id is ArtifactId => id in ARTIFACTS && (cleanArtifacts[id] ?? 0) > 0
      )
    )
  ).slice(0, MAX_EQUIPPED_ARTIFACTS);

  const todayKey = getTodayKey();
  const rawDaily = parsed.dailyBounties;
  const dailyBounties: DailyBountyState =
    rawDaily && rawDaily.dateKey === todayKey
      ? {
          dateKey: todayKey,
          progress: rawDaily.progress && typeof rawDaily.progress === 'object' ? { ...rawDaily.progress } : {},
          claimedIds: Array.isArray(rawDaily.claimedIds) ? Array.from(new Set(rawDaily.claimedIds)) : [],
          bonusClaimed: Boolean(rawDaily.bonusClaimed),
        }
      : createDailyBountyState(todayKey);

  return {
    ...fallback,
    ...parsed,
    selectedCharacterId,
    selectedModeId,
    selectedDifficulty,
    metaUpgrades: { ...fallback.metaUpgrades, ...(parsed.metaUpgrades ?? {}) },
    records: {
      survival: { ...fallback.records.survival, ...(parsed.records?.survival ?? {}) },
      endless: { ...fallback.records.endless, ...(parsed.records?.endless ?? {}) },
    },
    settings: { ...fallback.settings, ...(parsed.settings ?? {}) },
    cloud: {
      syncCode,
      alias: parsed.cloud?.alias,
      lastSyncedAt: parsed.cloud?.lastSyncedAt,
    },
    beasts: cleanBeasts,
    deployedBeastId,
    workStations: {
      mine: cleanStation(rawStations.mine),
      furnace: cleanStation(rawStations.furnace),
      forge: cleanStation(rawStations.forge),
    },
    workStationLevels: {
      mine: cleanStLv(rawStLevels.mine),
      furnace: cleanStLv(rawStLevels.furnace),
      forge: cleanStLv(rawStLevels.forge),
    },
    lastBeastHarvestAt:
      typeof parsed.lastBeastHarvestAt === 'number' &&
      Number.isFinite(parsed.lastBeastHarvestAt) &&
      parsed.lastBeastHarvestAt > 0
        ? parsed.lastBeastHarvestAt
        : fallback.lastBeastHarvestAt,
    beastHatchCount: Math.max(0, Math.floor(Number(parsed.beastHatchCount) || 0)),
    characterLevels: cleanCharLevels,
    artifacts: cleanArtifacts,
    equippedArtifacts,
    dailyBounties,
    claimedCodexMilestones: Array.from(
      new Set(
        (Array.isArray(parsed.claimedCodexMilestones) ? parsed.claimedCodexMilestones : []).filter((id) =>
          CODEX_MILESTONES.some((m) => m.id === id)
        )
      )
    ),
    unlockedCharacters,
    discoveredQualities: Array.from(new Set([0, ...(parsed.discoveredQualities ?? [])])),
    discoveredElements: Array.from(new Set(['standard', ...(parsed.discoveredElements ?? [])])) as SwordElement[],
    unlockedAchievements: Array.from(new Set(parsed.unlockedAchievements ?? [])),
  };
}

class SaveManagerImpl {
  private data: SaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): SaveData {
    const fallback = createDefaultSave();
    try {
      if (typeof window === 'undefined' || !window.localStorage) return fallback;
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return normalizeSaveData(parsed, fallback);
    } catch {
      return fallback;
    }
  }

  public get(): SaveData {
    return this.data;
  }

  public save(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      }
    } catch {
      // Ignore quota / private mode errors gracefully
    }
  }

  public updateCloudMeta(patch: Partial<CloudMeta>): void {
    this.data.cloud = { ...this.data.cloud, ...patch };
    this.save();
  }

  public replaceFromCloud(rawSave: Partial<SaveData>, cloudMeta: CloudMeta): void {
    const fallback = createDefaultSave();
    const localSettings = { ...this.data.settings };
    const normalized = normalizeSaveData(rawSave, fallback);
    normalized.cloud = { ...cloudMeta };
    // Preserve current device's audio/graphics preference while restoring all progression
    normalized.settings = { ...normalized.settings, ...localSettings };
    this.data = normalized;
    this.save();
  }

  public selectCharacter(characterId: string): void {
    if (this.data.unlockedCharacters.includes(characterId)) {
      this.data.selectedCharacterId = characterId;
      this.save();
    }
  }

  public selectMode(modeId: GameModeId): void {
    this.data.selectedModeId = modeId;
    this.save();
  }

  public selectDifficulty(difficulty: DifficultyId): void {
    if (difficulty in DIFFICULTIES) {
      this.data.selectedDifficulty = difficulty;
      this.save();
    }
  }

  public unlockCharacter(characterId: string, cost: number): boolean {
    if (this.data.unlockedCharacters.includes(characterId)) return true;
    if (this.data.spiritStones < cost) return false;
    this.data.spiritStones -= cost;
    this.data.unlockedCharacters.push(characterId);
    this.data.selectedCharacterId = characterId;
    this.save();
    return true;
  }

  public ascendCharacter(characterId: string): boolean {
    if (!this.data.unlockedCharacters.includes(characterId)) return false;
    const lv = this.data.characterLevels[characterId] ?? 0;
    if (lv >= HERO_MAX_ASCENSION) return false;
    const cost = getHeroAscensionCost(lv);
    if (this.data.spiritStones < cost) return false;
    this.data.spiritStones -= cost;
    this.data.characterLevels[characterId] = lv + 1;
    this.save();
    return true;
  }

  public buyMetaUpgrade(id: MetaUpgradeConfig['id']): boolean {
    const cfg = META_UPGRADES.find((u) => u.id === id);
    if (!cfg) return false;
    const lv = this.data.metaUpgrades[id] ?? 0;
    if (lv >= cfg.maxLevel) return false;
    const cost = getMetaUpgradeCost(cfg, lv);
    if (this.data.spiritStones < cost) return false;
    this.data.spiritStones -= cost;
    this.data.metaUpgrades[id] = lv + 1;
    this.save();
    return true;
  }

  public upgradeArtifact(id: ArtifactId): { ok: boolean; newLevel: number; newAchievements: AchievementConfig[] } {
    const cfg = ARTIFACTS[id];
    const curLv = this.data.artifacts[id] ?? 0;
    if (curLv >= cfg.maxLevel) return { ok: false, newLevel: curLv, newAchievements: [] };
    const cost = getArtifactUpgradeCost(cfg, curLv);
    if (this.data.spiritStones < cost) return { ok: false, newLevel: curLv, newAchievements: [] };
    this.data.spiritStones -= cost;
    const nextLv = curLv + 1;
    this.data.artifacts[id] = nextLv;
    // Auto-equip newly unlocked artifact if a slot is open!
    if (curLv === 0 && this.data.equippedArtifacts.length < MAX_EQUIPPED_ARTIFACTS) {
      this.data.equippedArtifacts.push(id);
    }
    const newAchievements = this.checkMetaAchievements();
    this.save();
    return { ok: true, newLevel: nextLv, newAchievements };
  }

  public toggleEquipArtifact(id: ArtifactId): boolean {
    if ((this.data.artifacts[id] ?? 0) <= 0) return false;
    const idx = this.data.equippedArtifacts.indexOf(id);
    if (idx !== -1) {
      this.data.equippedArtifacts.splice(idx, 1);
      this.save();
      return true;
    }
    if (this.data.equippedArtifacts.length >= MAX_EQUIPPED_ARTIFACTS) {
      this.data.equippedArtifacts.shift();
    }
    this.data.equippedArtifacts.push(id);
    this.save();
    return true;
  }

  public upgradeWorkStation(station: WorkStationId): boolean {
    const curLv = this.data.workStationLevels[station] ?? 1;
    if (curLv >= WORK_STATION_MAX_LEVEL) return false;
    const cost = getWorkStationUpgradeCost(curLv);
    if (this.data.spiritStones < cost) return false;
    this.harvestWorkforceStones();
    this.data.spiritStones -= cost;
    this.data.workStationLevels[station] = curLv + 1;
    this.data.lastBeastHarvestAt = Date.now();
    this.save();
    return true;
  }

  public starUpBeastWithStones(id: BeastId): boolean {
    const owned = this.data.beasts[id];
    if (!owned || owned.stars >= 5) return false;
    const cost = getBeastStarUpCost(owned.stars);
    if (this.data.spiritStones < cost) return false;
    this.harvestWorkforceStones();
    this.data.spiritStones -= cost;
    owned.stars += 1;
    owned.count = Math.max(owned.count, Math.pow(2, owned.stars - 1));
    this.data.lastBeastHarvestAt = Date.now();
    this.save();
    return true;
  }

  public hatchBeastEgg(): {
    ok: boolean;
    id?: BeastId;
    shiny?: boolean;
    isNew?: boolean;
    starsUp?: boolean;
    refundedStones?: number;
    beast?: OwnedBeast;
    newAchievements?: AchievementConfig[];
  } {
    if (this.data.spiritStones < BEAST_EGG_COST) return { ok: false };
    this.data.spiritStones -= BEAST_EGG_COST;
    const roll = rollBeastEgg(this.data.beastHatchCount);
    this.data.beastHatchCount += 1;
    const existing = this.data.beasts[roll.id];
    const wasMaxed = Boolean(existing && existing.stars >= 5 && (!roll.shiny || existing.shiny));
    const res = this.captureBeast(roll.id, roll.shiny);
    let refundedStones = 0;
    if (wasMaxed) {
      refundedStones = 160;
      this.data.spiritStones += refundedStones;
    }
    this.advanceDailyBounties({ beasts: 1 });
    const newAchievements = this.checkMetaAchievements();
    this.save();
    return {
      ok: true,
      id: roll.id,
      shiny: roll.shiny,
      isNew: res.isNew,
      starsUp: res.starsUp,
      refundedStones,
      beast: res.beast,
      newAchievements,
    };
  }

  public updateSettings(patch: Partial<PlayerSettings>): void {
    this.data.settings = { ...this.data.settings, ...patch };
    this.save();
  }

  public recordDiscovery(quality: QualityTier, element: SwordElement): void {
    let changed = false;
    if (!this.data.discoveredQualities.includes(quality)) {
      this.data.discoveredQualities.push(quality);
      changed = true;
    }
    if (!this.data.discoveredElements.includes(element)) {
      this.data.discoveredElements.push(element);
      changed = true;
    }
    if (changed) this.save();
  }

  private checkMetaAchievements(): AchievementConfig[] {
    const newlyUnlocked: AchievementConfig[] = [];
    const check = (id: string, condition: boolean) => {
      if (!condition || this.data.unlockedAchievements.includes(id)) return;
      const ach = ACHIEVEMENTS.find((a) => a.id === id);
      if (ach) {
        this.data.unlockedAchievements.push(id);
        this.data.spiritStones += ach.rewardStones;
        newlyUnlocked.push(ach);
      }
    };
    const ownedBeasts = Object.values(this.data.beasts).filter((b): b is OwnedBeast => Boolean(b && b.count > 0));
    const ownedArtifactsCount = Object.values(this.data.artifacts).filter((lv) => (lv ?? 0) > 0).length;
    check('first_beast', ownedBeasts.length >= 1);
    check('shiny_beast', ownedBeasts.some((b) => b.shiny));
    check('all_beasts', ownedBeasts.length >= BEAST_LIST.length);
    check('artifact_master', ownedArtifactsCount >= 3);
    return newlyUnlocked;
  }

  public getDailyState(): DailyBountyState {
    const todayKey = getTodayKey();
    if (!this.data.dailyBounties || this.data.dailyBounties.dateKey !== todayKey) {
      this.data.dailyBounties = createDailyBountyState(todayKey);
      this.save();
    }
    return this.data.dailyBounties;
  }

  public advanceDailyBounties(deltas: Partial<Record<DailyBountyMetric, number>>): DailyBountyConfig[] {
    const state = this.getDailyState();
    const bounties = getDailyBountiesForDate(state.dateKey);
    const newlyCompleted: DailyBountyConfig[] = [];
    let changed = false;

    for (const b of bounties) {
      const delta = deltas[b.metric];
      if (!delta || delta <= 0) continue;
      const prev = state.progress[b.id] ?? 0;
      const next = b.metric === 'peakPower' ? Math.max(prev, Math.round(delta)) : prev + Math.round(delta);
      if (next !== prev) {
        state.progress[b.id] = Math.min(b.target, next);
        changed = true;
        if (prev < b.target && state.progress[b.id] >= b.target) {
          newlyCompleted.push(b);
        }
      }
    }
    if (changed) this.save();
    return newlyCompleted;
  }

  public claimDailyBounty(bountyId: string): number {
    const state = this.getDailyState();
    if (state.claimedIds.includes(bountyId)) return 0;
    const bounties = getDailyBountiesForDate(state.dateKey);
    const b = bounties.find((item) => item.id === bountyId);
    if (!b) return 0;
    if ((state.progress[b.id] ?? 0) < b.target) return 0;
    state.claimedIds.push(b.id);
    this.data.spiritStones += b.rewardStones;
    this.save();
    return b.rewardStones;
  }

  public claimDailyAllClearBonus(): number {
    const state = this.getDailyState();
    if (state.bonusClaimed) return 0;
    const bounties = getDailyBountiesForDate(state.dateKey);
    if (!bounties.every((b) => (state.progress[b.id] ?? 0) >= b.target)) return 0;
    state.bonusClaimed = true;
    this.data.spiritStones += DAILY_ALL_CLEAR_BONUS;
    this.save();
    return DAILY_ALL_CLEAR_BONUS;
  }

  public claimAllDailyBounties(): number {
    const state = this.getDailyState();
    const bounties = getDailyBountiesForDate(state.dateKey);
    let total = 0;
    for (const b of bounties) {
      if (!state.claimedIds.includes(b.id) && (state.progress[b.id] ?? 0) >= b.target) {
        state.claimedIds.push(b.id);
        total += b.rewardStones;
      }
    }
    if (!state.bonusClaimed && bounties.every((b) => (state.progress[b.id] ?? 0) >= b.target)) {
      state.bonusClaimed = true;
      total += DAILY_ALL_CLEAR_BONUS;
    }
    if (total > 0) {
      this.data.spiritStones += total;
      this.save();
    }
    return total;
  }

  public recordMatchResult(params: {
    mode: GameModeId;
    difficulty?: DifficultyId;
    victory: boolean;
    rank: number;
    peakPower: number;
    kills: number;
    swordsDevoured: number;
    survivalSec: number;
    realmIndex: number;
    bonusStones?: number;
    chestsOpened?: number;
    merchantBuys?: number;
    beastsCaptured?: number;
  }): {
    earnedStones: number;
    newAchievements: AchievementConfig[];
    completedBounties: DailyBountyConfig[];
    isNewRecord: boolean;
  } {
    const rec = this.data.records[params.mode];
    const prevBestPower = rec.bestPower;
    const prevWins = rec.wins;
    const isNewRecord =
      (params.peakPower > prevBestPower && prevBestPower > 0) ||
      (params.victory && prevWins === 0);

    rec.gamesPlayed += 1;
    if (params.victory) rec.wins += 1;
    rec.bestPower = Math.max(rec.bestPower, Math.round(params.peakPower));
    rec.bestKills = Math.max(rec.bestKills, params.kills);
    rec.bestSurvivalSec = Math.max(rec.bestSurvivalSec, Math.round(params.survivalSec));

    this.data.totalKills += params.kills;
    this.data.totalSwordsDevoured += params.swordsDevoured;
    this.data.highestRealmIndex = Math.max(this.data.highestRealmIndex, params.realmIndex);

    const diffId = params.difficulty ?? this.data.selectedDifficulty ?? 'normal';
    const diffMult = DIFFICULTIES[diffId].stoneMult;
    const modeMult = GAME_MODES[params.mode].stoneMult;
    const stoneGainBonus = 1 + (this.data.metaUpgrades.stoneGain ?? 0) * 0.08;
    const rankBonus = params.victory ? 55 : Math.max(0, 32 - params.rank * 2);
    const rawStones =
      12 +
      rankBonus +
      params.kills * 9 +
      Math.floor(params.peakPower / 240) +
      Math.floor(params.survivalSec / 24);
    let earnedStones =
      Math.round(rawStones * stoneGainBonus * diffMult * modeMult) + Math.max(0, Math.round(params.bonusStones ?? 0));

    const newlyUnlocked: AchievementConfig[] = [];
    const check = (id: string, condition: boolean) => {
      if (!condition || this.data.unlockedAchievements.includes(id)) return;
      const ach = ACHIEVEMENTS.find((a) => a.id === id);
      if (ach) {
        this.data.unlockedAchievements.push(id);
        newlyUnlocked.push(ach);
        earnedStones += ach.rewardStones;
      }
    };

    const ownedBeasts = Object.values(this.data.beasts).filter((b): b is OwnedBeast => Boolean(b && b.count > 0));
    const ownedArtifactsCount = Object.values(this.data.artifacts).filter((lv) => (lv ?? 0) > 0).length;

    check('first_blood', this.data.totalKills >= 1);
    check('devour_100', this.data.totalSwordsDevoured >= 100);
    check('devour_600', this.data.totalSwordsDevoured >= 600);
    check('devour_2500', this.data.totalSwordsDevoured >= 2500);
    check('realm_jindan', this.data.highestRealmIndex >= 2);
    check('realm_huashen', this.data.highestRealmIndex >= 4);
    check('realm_dacheng', this.data.highestRealmIndex >= 6);
    check('survival_win', params.mode === 'survival' && params.victory);
    check('master_win', params.mode === 'survival' && params.victory && (diffId === 'master' || diffId === 'immortal'));
    check('immortal_win', params.mode === 'survival' && params.victory && diffId === 'immortal');
    check('kill_streak_5', params.kills >= 5);
    check('kill_streak_12', params.kills >= 12);
    check('total_kills_100', this.data.totalKills >= 100);
    check('power_5000', params.peakPower >= 5000);
    check('power_15000', params.peakPower >= 15000);
    check('divine_sword', this.data.discoveredQualities.includes(6));
    check('first_beast', ownedBeasts.length >= 1);
    check('shiny_beast', ownedBeasts.some((b) => b.shiny));
    check('all_beasts', ownedBeasts.length >= BEAST_LIST.length);
    check('artifact_master', ownedArtifactsCount >= 3);

    const completedBounties = this.advanceDailyBounties({
      kills: params.kills,
      swords: params.swordsDevoured,
      peakPower: params.peakPower,
      matches: 1,
      survivalSec: Math.round(params.survivalSec),
      chests: params.chestsOpened ?? 0,
      merchantBuys: params.merchantBuys ?? 0,
      beasts: params.beastsCaptured ?? 0,
    });

    this.data.spiritStones += earnedStones;
    this.save();
    return { earnedStones, newAchievements: newlyUnlocked, completedBounties, isNewRecord };
  }

  public captureBeast(
    id: BeastId,
    shiny: boolean
  ): { isNew: boolean; starsUp: boolean; beast: OwnedBeast } {
    const existing = this.data.beasts[id];
    let isNew = false;
    let starsUp = false;
    if (!existing) {
      isNew = true;
      this.data.beasts[id] = { id, count: 1, stars: 1, shiny };
      if (!this.data.deployedBeastId) {
        this.data.deployedBeastId = id;
      }
      // Auto-assign newly captured beast to first empty Cave Abode workstation!
      const order: WorkStationId[] = ['mine', 'furnace', 'forge'];
      const hadAnyWorker = order.some((st) => Boolean(this.data.workStations[st]));
      for (const st of order) {
        if (!this.data.workStations[st]) {
          if (hadAnyWorker) {
            this.harvestWorkforceStones();
          } else {
            this.data.lastBeastHarvestAt = Date.now();
          }
          this.data.workStations[st] = id;
          break;
        }
      }
    } else {
      existing.count += 1;
      if (shiny) existing.shiny = true;
      const nextStars = Math.min(5, Math.max(existing.stars, 1 + Math.floor(Math.log2(existing.count))));
      if (nextStars > existing.stars) {
        existing.stars = nextStars;
        starsUp = true;
      }
    }
    this.save();
    return { isNew, starsUp, beast: this.data.beasts[id]! };
  }

  public deployBeast(id: BeastId | null): void {
    if (id !== null && !this.data.beasts[id]) return;
    this.data.deployedBeastId = id;
    this.save();
  }

  public assignWorkStation(station: WorkStationId, beastId: BeastId | null): void {
    if (beastId !== null && !this.data.beasts[beastId]) return;
    // Harvest any accrued idle stones before changing stations
    this.harvestWorkforceStones();
    // Ensure a beast only works one station at a time
    if (beastId !== null) {
      const stations: WorkStationId[] = ['mine', 'furnace', 'forge'];
      for (const s of stations) {
        if (this.data.workStations[s] === beastId) {
          this.data.workStations[s] = null;
        }
      }
    }
    this.data.workStations[station] = beastId;
    this.data.lastBeastHarvestAt = Date.now();
    this.save();
  }

  public harvestWorkforceStones(): number {
    const pending = computePendingWorkforceStones(
      this.data.beasts,
      this.data.workStations,
      this.data.lastBeastHarvestAt,
      Date.now(),
      this.data.workStationLevels
    );
    if (pending > 0) {
      this.data.spiritStones += pending;
      this.data.lastBeastHarvestAt = Date.now();
      this.save();
    }
    return pending;
  }

  public claimCodexMilestone(milestoneId: string): number {
    const summary = computeCodexSummary(this.data);
    const target = summary.milestones.find((m) => m.id === milestoneId);
    if (!target || !target.reached || target.claimed) return 0;
    this.data.claimedCodexMilestones.push(milestoneId);
    this.data.spiritStones += target.rewardStones;
    this.save();
    return target.rewardStones;
  }

  public resetAll(): void {
    this.data = createDefaultSave();
    this.save();
  }
}

export const saveManager = new SaveManagerImpl();
