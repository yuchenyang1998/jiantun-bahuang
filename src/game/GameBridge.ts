import type { DifficultyId, GameModeId, HudSnapshot, MatchSummary, MerchantOffer, TalentConfig } from '../types';

export interface StartMatchPayload {
  mode: GameModeId;
  characterId: string;
  difficulty: DifficultyId;
}

export interface MerchantEventPayload {
  soulCoins: number;
  hp: number;
  maxHp: number;
  rerollCost: number;
  discountPct: number;
  offers: MerchantOffer[];
}

export interface BreakthroughChoiceHint {
  label: string;
  tier: 'awaken' | 'synergy' | 'fit';
}

export interface BreakthroughEventPayload {
  realmName: string;
  realmTitle: string;
  realmColor: string;
  choices: TalentConfig[];
  choiceHints?: Record<string, BreakthroughChoiceHint>;
  rerollsLeft: number;
  synergyProgress: Array<{
    name: string;
    count: number;
    threshold: number;
    color: string;
    active: boolean;
  }>;
}

export interface ToastEventPayload {
  text: string;
  subtext?: string;
  accent?: string;
}

export interface KillstreakEventPayload {
  count: number;
  title: string;
  accent: string;
}

export interface KillFeedEventPayload {
  killer: string;
  victim: string;
  killerIsPlayer: boolean;
  victimIsBoss: boolean;
  isRelicTransfer?: boolean;
}

type ListenerMap = {
  hud: (snapshot: HudSnapshot) => void;
  breakthrough: (payload: BreakthroughEventPayload) => void;
  merchantOpen: (payload: MerchantEventPayload) => void;
  toast: (payload: ToastEventPayload) => void;
  killstreak: (payload: KillstreakEventPayload) => void;
  killFeed: (payload: KillFeedEventPayload) => void;
  matchEnd: (summary: MatchSummary) => void;
  pausedChanged: (paused: boolean) => void;
  startMatch: (payload: StartMatchPayload) => void;
  selectTalent: (talentId: string) => void;
  rerollBreakthrough: () => void;
  merchantBuy: (offerId: string) => void;
  merchantReroll: () => void;
  merchantClose: () => void;
  setPaused: (paused: boolean) => void;
  quitMatch: () => void;
  previewCharacter: (characterId: string) => void;
  refreshLobby: () => void;
  skillDash: () => void;
  skillBurst: () => void;
  skillShield: () => void;
  toggleStance: () => void;
};

class GameBridgeImpl {
  private listeners = new Map<keyof ListenerMap, Set<(...args: never[]) => void>>();

  public on<K extends keyof ListenerMap>(event: K, fn: ListenerMap[K]): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const wrapped = fn as (...args: never[]) => void;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  public emit<K extends keyof ListenerMap>(event: K, ...args: Parameters<ListenerMap[K]>): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      (fn as (...a: Parameters<ListenerMap[K]>) => void)(...args);
    }
  }
}

export const gameBridge = new GameBridgeImpl();
