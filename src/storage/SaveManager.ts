import { BEASTS, computePendingWorkforceStones } from '../config/beasts';
import { ACHIEVEMENTS, DIFFICULTIES, GAME_MODES, getMetaUpgradeCost, META_UPGRADES } from '../config/meta';
import type {
  AchievementConfig,
  BeastId,
  CloudMeta,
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
    spiritStones: 60,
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
    lastBeastHarvestAt: Date.now(),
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
    lastBeastHarvestAt:
      typeof parsed.lastBeastHarvestAt === 'number' && Number.isFinite(parsed.lastBeastHarvestAt) && parsed.lastBeastHarvestAt > 0
        ? parsed.lastBeastHarvestAt
        : fallback.lastBeastHarvestAt,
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
  }): { earnedStones: number; newAchievements: AchievementConfig[]; isNewRecord: boolean } {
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

    const diffMult = DIFFICULTIES[params.difficulty ?? this.data.selectedDifficulty ?? 'normal'].stoneMult;
    const stoneGainBonus = 1 + (this.data.metaUpgrades.stoneGain ?? 0) * 0.12;
    const rankBonus = params.victory ? 75 : Math.max(0, 45 - params.rank * 3);
    const rawStones =
      18 +
      rankBonus +
      params.kills * 14 +
      Math.floor(params.peakPower / 180) +
      Math.floor(params.survivalSec / 18);
    let earnedStones = Math.round(rawStones * stoneGainBonus * diffMult) + Math.max(0, Math.round(params.bonusStones ?? 0));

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

    check('first_blood', this.data.totalKills >= 1);
    check('devour_100', this.data.totalSwordsDevoured >= 100);
    check('devour_600', this.data.totalSwordsDevoured >= 600);
    check('realm_jindan', this.data.highestRealmIndex >= 2);
    check('realm_huashen', this.data.highestRealmIndex >= 4);
    check('realm_dacheng', this.data.highestRealmIndex >= 6);
    check('survival_win', params.mode === 'survival' && params.victory);
    check('kill_streak_5', params.kills >= 5);
    check('power_5000', params.peakPower >= 5000);
    check('divine_sword', this.data.discoveredQualities.includes(6));

    this.data.spiritStones += earnedStones;
    this.save();
    return { earnedStones, newAchievements: newlyUnlocked, isNewRecord };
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
      const nextStars = Math.min(5, 1 + Math.floor(Math.log2(existing.count)));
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
      this.data.lastBeastHarvestAt
    );
    if (pending > 0) {
      this.data.spiritStones += pending;
      this.data.lastBeastHarvestAt = Date.now();
      this.save();
    }
    return pending;
  }

  public resetAll(): void {
    this.data = createDefaultSave();
    this.save();
  }
}

export const saveManager = new SaveManagerImpl();
