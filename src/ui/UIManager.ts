import { soundEngine, type VoiceId } from '../audio/SoundEngine';
import {
  ARTIFACT_LIST,
  ARTIFACTS,
  getArtifactEffectSummary,
  getArtifactUpgradeCost,
  MAX_EQUIPPED_ARTIFACTS,
} from '../config/artifacts';
import {
  BEAST_EGG_COST,
  BEAST_LIST,
  BEASTS,
  computePendingWorkforceStones,
  computeWorkforceBattleBonuses,
  computeWorkforceYieldPerHour,
  getBeastStarUpCost,
  getWorkStationUpgradeCost,
  WORK_STATION_MAX_LEVEL,
  WORK_STATIONS,
} from '../config/beasts';
import {
  countClaimableDailyRewards,
  DAILY_ALL_CLEAR_BONUS,
  getDailyBountiesForDate,
} from '../config/bounties';
import { CHARACTERS, getCharacterById } from '../config/characters';
import { computeCodexSummary } from '../config/codex';
import {
  ACHIEVEMENTS,
  DIFFICULTY_LIST,
  GAME_MODES,
  getHeroAscensionCost,
  getMetaUpgradeCost,
  HERO_ASCENSION_TITLES,
  HERO_MAX_ASCENSION,
  META_UPGRADES,
} from '../config/meta';
import { QUALITIES } from '../config/qualities';
import { evaluateRank } from '../config/ranks';
import { SYNERGIES } from '../config/synergies';
import { SWORD_TYPE_LIST, SWORD_TYPES } from '../config/swordTypes';
import {
  gameBridge,
  type BreakthroughEventPayload,
  type KillFeedEventPayload,
  type KillstreakEventPayload,
  type MerchantEventPayload,
  type ToastEventPayload,
} from '../game/GameBridge';
import { getBeastPortraitUrl, getCharacterPortraitUrl } from '../graphics/TextureBakery';
import { cloudSaveService, type GlobalLeaderboardResult } from '../storage/CloudSaveService';
import { saveManager } from '../storage/SaveManager';
import type {
  ArtifactId,
  BeastId,
  DifficultyId,
  GameModeId,
  GraphicsQuality,
  HudSnapshot,
  MatchSummary,
  WorkStationId,
} from '../types';
import { ICONS, renderSwordMiniatureSvg, renderTalentSealSvg } from './icons';

type ScreenState = 'home' | 'battle' | 'result';
type ModalState = 'none' | 'characters' | 'upgrades' | 'codex' | 'settings' | 'pause' | 'breakthrough' | 'leaderboard' | 'merchant';

function getHeroVoiceId(charId: string): VoiceId {
  const voiceMap: Record<string, VoiceId> = {
    lin_qingxuan: 'char_lin_qingxuan',
    su_hanyue: 'char_su_hanyue',
    lei_zhenzi: 'char_lei_zhenzi',
    chi_yuan: 'char_chi_yuan',
    bai_wuxia: 'char_lin_qingxuan',
    mo_yuan: 'char_chi_yuan',
  };
  return voiceMap[charId] ?? 'char_lin_qingxuan';
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class UIManager {
  private readonly root: HTMLElement;
  private screen: ScreenState = 'home';
  private modal: ModalState = 'none';
  private codexTab: 'swords' | 'records' | 'global' = 'swords';
  private cloudTab: 'restore' | 'bind' = 'restore';
  private cloudFeedback: { ok: boolean; text: string } | null = null;
  private cloudDraft = { restoreCode: '', loginAlias: '', bindAlias: '' };
  private globalBoard: GlobalLeaderboardResult | null = null;
  private globalBoardLoading = false;
  private lastUpgradedId: string | null = null;
  private reportCopied = false;
  private lastChipSignature = '';

  private latestHud: HudSnapshot | null = null;
  private latestBreakthrough: BreakthroughEventPayload | null = null;
  private latestMerchant: MerchantEventPayload | null = null;
  private caveTab: 'beasts' | 'artifacts' | 'meta' = 'beasts';
  private lastHatchNotice: { id: BeastId; shiny: boolean; text: string } | null = null;
  private latestSummary: MatchSummary | null = null;
  private previewCharId: string = saveManager.get().selectedCharacterId;
  private minimapCollapsed = false;
  private prevDashCooling = false;
  private prevBurstCooling = false;
  private prevShieldCooling = false;
  private showFtueHint = false;
  private cleanupFtue: (() => void) | null = null;
  private streakClearTimer: number | null = null;
  private toasts: Array<{ id: number; payload: ToastEventPayload }> = [];
  private nextToastId = 1;
  private killFeed: Array<{ id: number; payload: KillFeedEventPayload }> = [];
  private nextKillFeedId = 1;

  // Cached battle HUD DOM elements for 60fps-friendly incremental updates
  private hudRefs: {
    avatarWrap: HTMLElement;
    realmTag: HTMLElement;
    powerVal: HTMLElement;
    hpFill: HTMLElement;
    shieldFill: HTMLElement;
    realmFill: HTMLElement;
    swordCount: HTMLElement;
    hpText: HTMLElement;
    centerCapsule: HTMLElement;
    aliveText: HTMLElement;
    timerText: HTMLElement;
    rankBox: HTMLElement;
    eventBanner: HTMLElement;
    bossBar: HTMLElement | null;
    bossName: HTMLElement | null;
    bossFill: HTMLElement | null;
    bossHpText: HTMLElement | null;
    dangerOverlay: HTMLElement;
    lowHpOverlay: HTMLElement;
    toastStack: HTMLElement;
    killFeedSlot: HTMLElement | null;
    streakSlot: HTMLElement | null;
    statusChips: HTMLElement | null;
    dashBtn: HTMLButtonElement;
    burstBtn: HTMLButtonElement;
    shieldBtn: HTMLButtonElement;
    stanceBtn: HTMLButtonElement;
    stanceGlyph: HTMLElement;
    stanceLabel: HTMLElement;
    dashCd: HTMLElement;
    burstCd: HTMLElement;
    shieldCd: HTMLElement;
    burstAct: HTMLElement | null;
    shieldAct: HTMLElement | null;
    minimapCanvas: HTMLCanvasElement | null;
  } | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.bindBridge();
    cloudSaveService.subscribe(() => {
      const focusedTag = document.activeElement?.tagName;
      if (focusedTag === 'INPUT' || focusedTag === 'TEXTAREA') return;
      if (this.screen === 'home' && (this.modal === 'none' || this.modal === 'settings')) {
        this.render();
      }
    });
    this.render();
  }

  private bindBridge(): void {
    gameBridge.on('hud', (snap) => {
      this.latestHud = snap;
      if (this.screen === 'battle') {
        this.patchBattleHud(snap);
      }
    });

    gameBridge.on('breakthrough', (payload) => {
      this.latestBreakthrough = payload;
      this.modal = 'breakthrough';
      this.render();
    });

    gameBridge.on('merchantOpen', (payload) => {
      if (payload.offers.length === 0) {
        this.latestMerchant = null;
        if (this.modal === 'merchant') {
          this.modal = 'none';
          this.render();
        }
        return;
      }
      this.latestMerchant = payload;
      this.modal = 'merchant';
      this.render();
    });

    gameBridge.on('toast', (payload) => {
      const id = this.nextToastId++;
      this.toasts.push({ id, payload });
      if (this.toasts.length > 3) this.toasts.shift();
      this.renderToasts();
      window.setTimeout(() => {
        this.toasts = this.toasts.filter((t) => t.id !== id);
        this.renderToasts();
      }, 2200);
    });

    gameBridge.on('killstreak', (payload) => {
      if (this.screen === 'battle') {
        this.showKillstreakStamp(payload);
      }
    });

    gameBridge.on('killFeed', (payload) => {
      if (this.screen !== 'battle') return;
      const id = this.nextKillFeedId++;
      this.killFeed.push({ id, payload });
      if (this.killFeed.length > 2) this.killFeed.shift();
      this.renderKillFeed();
      window.setTimeout(() => {
        this.killFeed = this.killFeed.filter((item) => item.id !== id);
        this.renderKillFeed();
      }, 2800);
    });

    gameBridge.on('pausedChanged', (paused) => {
      if (this.screen === 'battle' && this.modal !== 'breakthrough' && this.modal !== 'leaderboard' && this.modal !== 'merchant') {
        this.modal = paused ? 'pause' : 'none';
        this.render();
      }
    });

    gameBridge.on('matchEnd', (summary) => {
      this.clearFtueHint();
      this.latestSummary = summary;
      this.latestMerchant = null;
      this.latestBreakthrough = null;
      this.killFeed = [];
      this.reportCopied = false;
      this.screen = 'result';
      this.modal = 'none';
      this.render();
    });
  }

  private clearFtueHint(): void {
    this.showFtueHint = false;
    if (this.cleanupFtue) {
      this.cleanupFtue();
      this.cleanupFtue = null;
    }
    this.root.querySelector('#hud-ftue')?.remove();
  }

  public startBattle(): void {
    soundEngine.unlock();
    soundEngine.playUiClick();
    this.clearFtueHint();
    const save = saveManager.get();
    this.screen = 'battle';
    this.modal = 'none';
    this.latestHud = null;
    this.latestMerchant = null;
    this.latestBreakthrough = null;
    this.prevDashCooling = false;
    this.prevBurstCooling = false;
    this.prevShieldCooling = false;
    this.lastChipSignature = '';
    this.toasts = [];
    this.killFeed = [];
    const totalGames = save.records.survival.gamesPlayed + save.records.endless.gamesPlayed;
    this.showFtueHint = totalGames === 0;
    this.render();
    if (this.showFtueHint) {
      let timerId: number | null = null;
      const dismiss = () => {
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
        window.removeEventListener('pointerdown', dismiss);
        window.removeEventListener('keydown', dismiss);
        this.showFtueHint = false;
        this.cleanupFtue = null;
        this.root.querySelector('#hud-ftue')?.remove();
      };
      window.addEventListener('pointerdown', dismiss, { once: true });
      window.addEventListener('keydown', dismiss, { once: true });
      timerId = window.setTimeout(dismiss, 3900);
      this.cleanupFtue = dismiss;
    }
    gameBridge.emit('startMatch', {
      mode: save.selectedModeId,
      characterId: save.selectedCharacterId,
      difficulty: save.selectedDifficulty ?? 'normal',
    });
  }

  private formatTime(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  private render(): void {
    this.hudRefs = null;
    let html = '';

    if (this.screen === 'home') {
      html += this.buildHomeHtml();
    } else if (this.screen === 'battle') {
      html += this.buildBattleHudHtml();
    } else if (this.screen === 'result') {
      html += this.buildResultHtml();
    }

    if (this.modal !== 'none') {
      html += this.buildModalHtml();
    }

    this.root.innerHTML = html;
    this.attachListeners();

    if (this.screen === 'battle' && this.latestHud) {
      this.patchBattleHud(this.latestHud);
    }
    if (this.screen === 'result') {
      this.animateResultCounters();
    }
    this.renderToasts();
    this.renderKillFeed();
  }

  private animateResultCounters(): void {
    const els = Array.from(this.root.querySelectorAll<HTMLElement>('[data-countup]'));
    if (els.length === 0) return;
    const duration = 620;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      for (const el of els) {
        const target = Number(el.dataset.countup ?? '0');
        const prefix = el.dataset.prefix ?? '';
        el.textContent = `${prefix}${Math.round(target * eased)}`;
      }
      if (t < 1) {
        window.requestAnimationFrame(step);
      }
    };
    window.requestAnimationFrame(step);
  }

  private showKillstreakStamp(payload: KillstreakEventPayload): void {
    const slot = this.hudRefs?.streakSlot;
    if (!slot) return;
    if (this.streakClearTimer !== null) {
      window.clearTimeout(this.streakClearTimer);
    }
    slot.innerHTML = `
      <div class="killstreak-stamp" style="border-color:${payload.accent};">
        <span class="killstreak-title">${payload.title}</span>
        <span class="killstreak-count">${payload.count}连斩</span>
      </div>
    `;
    this.streakClearTimer = window.setTimeout(() => {
      if (this.hudRefs?.streakSlot) {
        this.hudRefs.streakSlot.innerHTML = '';
      }
      this.streakClearTimer = null;
    }, 1480);
  }

  private loadGlobalLeaderboard(): void {
    this.globalBoardLoading = true;
    this.render();
    void cloudSaveService.fetchLeaderboard().then((res) => {
      this.globalBoard = res;
      this.globalBoardLoading = false;
      if (this.modal === 'codex' && this.codexTab === 'global') {
        this.render();
      }
    });
  }

  private getMatchAppraisal(r: MatchSummary): string {
    if (r.victory && r.kills >= 5) return '八荒无双剑尊';
    if (r.victory) return '问道称尊 · 冠绝武林';
    if (r.peakPower >= 3500) return '万剑归宗';
    if (r.kills >= 5) return '修罗斩将';
    if (r.swordsDevoured >= 120) return '神兵吞噬者';
    if (r.survivalSec >= 120) return '绝境长生客';
    return '初入剑途';
  }

  private buildHomeHtml(): string {
    const save = saveManager.get();
    const char = getCharacterById(save.selectedCharacterId);
    const survRec = save.records.survival;
    const endRec = save.records.endless;

    const anyAudioOn = save.settings.musicEnabled || save.settings.soundEnabled || save.settings.voiceEnabled;
    const canUnlockChar =
      CHARACTERS.some((c) => !save.unlockedCharacters.includes(c.id) && save.spiritStones >= c.cost) ||
      save.unlockedCharacters.some((cid) => {
        const lv = save.characterLevels[cid] ?? 0;
        return lv < HERO_MAX_ASCENSION && save.spiritStones >= getHeroAscensionCost(lv);
      });
    const pendingWorkStones = computePendingWorkforceStones(
      save.beasts,
      save.workStations,
      save.lastBeastHarvestAt,
      Date.now(),
      save.workStationLevels
    );
    const canUpgradeMeta =
      pendingWorkStones >= 5 ||
      save.spiritStones >= BEAST_EGG_COST ||
      ARTIFACT_LIST.some((a) => {
        const lv = save.artifacts[a.id] ?? 0;
        return lv < a.maxLevel && save.spiritStones >= getArtifactUpgradeCost(a, lv);
      }) ||
      META_UPGRADES.some((u) => {
        const lv = save.metaUpgrades[u.id] ?? 0;
        return lv < u.maxLevel && save.spiritStones >= getMetaUpgradeCost(u, lv);
      });

    const claimableDaily = countClaimableDailyRewards(saveManager.getDailyState());
    const codexSummary = computeCodexSummary(save);
    const myRankEval = evaluateRank({
      bestPower: Math.max(survRec.bestPower, endRec.bestPower),
      totalWins: survRec.wins + endRec.wins,
      totalKills: save.totalKills,
    });
    const deployedBeast = save.deployedBeastId ? save.beasts[save.deployedBeastId] : null;
    const loadoutParts: string[] = [];
    if (deployedBeast) {
      const bCfg = BEASTS[deployedBeast.id];
      loadoutParts.push(`🐾${deployedBeast.shiny ? '★' : ''}${bCfg.name}${deployedBeast.stars}★`);
    }
    for (const aid of save.equippedArtifacts) {
      const lv = save.artifacts[aid] ?? 0;
      if (lv > 0) loadoutParts.push(`🔮${ARTIFACTS[aid].name}Lv${lv}`);
    }

    return `
      <div class="home-screen">
        <div class="home-sunbeam"></div>
        <div class="home-motes">
          <span class="home-mote" style="left:16%; top:62%; animation-delay:0s;"></span>
          <span class="home-mote" style="left:32%; top:74%; animation-delay:1.4s;"></span>
          <span class="home-mote" style="left:58%; top:68%; animation-delay:2.6s;"></span>
          <span class="home-mote" style="left:76%; top:56%; animation-delay:0.8s;"></span>
          <span class="home-mote" style="left:84%; top:72%; animation-delay:3.5s;"></span>
          <span class="home-mote" style="left:44%; top:46%; animation-delay:4.2s;"></span>
        </div>
        <div>
          <div class="home-top">
            <div class="top-left-pills">
              <div class="stone-pill">
                <span class="svg-ico">${ICONS.spiritStone}</span>
                <span>${save.spiritStones}</span>
              </div>
              <button class="char-chip" data-action="open-characters">
                <span class="char-chip-avatar" style="background:radial-gradient(circle,${char.primaryHex}55,${char.robeHex});">
                  <img src="${getCharacterPortraitUrl(char.id)}" alt="${char.name}" />
                </span>
                <span>${char.name}</span>
              </button>
              <button class="home-rank-chip" style="background:${myRankEval.tier.bgGradient};" data-action="open-codex-records" title="查看剑道段位与战绩">
                <span>${myRankEval.tier.emblem}</span>
                <span>${myRankEval.tier.short}</span>
              </button>
            </div>
            <div class="top-right-actions">
              <button class="icon-btn ${anyAudioOn ? '' : 'muted'}" data-action="toggle-quick-audio" aria-label="${anyAudioOn ? '静音' : '开启声音'}">
                <span class="svg-ico">${anyAudioOn ? ICONS.volumeOn : ICONS.volumeOff}</span>
              </button>
              <button class="icon-btn" data-action="open-settings" aria-label="设置">
                <span class="svg-ico">${ICONS.settings}</span>
              </button>
            </div>
          </div>

          <div class="home-title-area">
            <div class="title-lockup">
              <h1 class="hero-title">剑吞八荒</h1>
              <span class="seal-stamp">武林</span>
            </div>
          </div>
        </div>

        <div class="home-stage-spacer"></div>

        <div>
          <div class="home-action-stage">
            <div class="mode-pill-switch">
              ${(['survival', 'endless'] as GameModeId[])
                .map((modeId) => {
                  const cfg = GAME_MODES[modeId];
                  const active = save.selectedModeId === modeId ? 'active' : '';
                  return `<button class="mode-pill-btn ${active}" data-action="select-mode" data-mode="${modeId}">${cfg.name}</button>`;
                })
                .join('')}
            </div>

            <div class="difficulty-strip">
              ${DIFFICULTY_LIST.map((d) => {
                const active = (save.selectedDifficulty ?? 'normal') === d.id;
                const multText = d.stoneMult === 1 ? '1x' : `${d.stoneMult}x`;
                return `<button class="diff-pill ${active ? 'active' : ''}" style="${active ? `color:${d.accentColor};` : ''}" data-action="select-difficulty" data-diff="${d.id}">${d.short} ${multText}</button>`;
              }).join('')}
            </div>

            <div class="mode-record-micro">
              ${
                save.selectedModeId === 'survival'
                  ? `缩圈竞技 · ${survRec.wins}冠 · 最高 ${survRec.bestPower}`
                  : `无尽吞噬 · 最高 ${endRec.bestPower} · ${endRec.bestKills}斩`
              }
            </div>

            ${
              loadoutParts.length > 0
                ? `<button class="home-loadout-pill" data-action="open-upgrades">${loadoutParts.join(' · ')}</button>`
                : ''
            }

            <button class="primary-cta" data-action="start-battle">开始御剑</button>
          </div>

          <div class="home-bottom-bar">
            <div class="home-dock">
              <button class="dock-btn" data-action="open-characters">
                <span class="dock-ico-well">
                  <span class="svg-ico">${ICONS.cultivator}</span>
                  ${canUnlockChar ? '<span class="dock-red-dot"></span>' : ''}
                </span>
                <span>剑修</span>
              </button>
              <button class="dock-btn" data-action="open-upgrades">
                <span class="dock-ico-well">
                  <span class="svg-ico">${ICONS.furnace}</span>
                  ${canUpgradeMeta ? '<span class="dock-red-dot"></span>' : ''}
                </span>
                <span>洞府</span>
              </button>
              <button class="dock-btn" data-action="open-codex-swords">
                <span class="dock-ico-well">
                  <span class="svg-ico">${ICONS.codex}</span>
                  ${codexSummary.claimableCount > 0 ? '<span class="dock-red-dot"></span>' : ''}
                </span>
                <span>图鉴</span>
              </button>
              <button class="dock-btn" data-action="open-codex-records">
                <span class="dock-ico-well">
                  <span class="svg-ico">${ICONS.trophy}</span>
                  ${claimableDaily > 0 ? '<span class="dock-red-dot"></span>' : ''}
                </span>
                <span>战绩</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private buildBattleHudHtml(): string {
    const save = saveManager.get();
    const char = getCharacterById(save.selectedCharacterId);

    return `
      <div class="battle-hud">
        <div id="hud-danger" class="hud-danger-flash" style="display:none;"></div>
        <div id="hud-lowhp" class="hud-lowhp-vignette" style="display:none;"></div>

        <div class="hud-top">
          <div class="hud-left-col">
            <div class="hud-hero-plate">
              <div id="hud-avatar-wrap" class="hud-hero-avatar" style="background:radial-gradient(circle,${char.primaryHex}55,${char.robeHex});">
                <img src="${getCharacterPortraitUrl(char.id)}" alt="${char.name}" />
              </div>
              <div class="hud-hero-metrics">
                <div class="hud-status-head">
                  <span id="hud-realm" class="hud-realm-tag">炼气期</span>
                  <span id="hud-power" class="hud-power-val">0</span>
                </div>
                <div class="hud-bar-track">
                  <div id="hud-hp-fill" class="hud-bar-fill" style="width:100%; background: linear-gradient(90deg, #33d18d, #79f7be);"></div>
                  <div id="hud-shield-fill" class="hud-shield-fill" style="width:0%;"></div>
                </div>
                <div class="hud-bar-track thin">
                  <div id="hud-realm-fill" class="hud-bar-fill" style="width:0%; background: linear-gradient(90deg, #5ee8dc, #f4cf73);"></div>
                </div>
                <div class="hud-sub-stats">
                  <span id="hud-swords">0剑 · 0斩</span>
                  <span id="hud-hp-text">100/100</span>
                </div>
              </div>
            </div>

            <div id="hud-status-chips" class="hud-chip-row"></div>

            <button
              class="hud-minimap-wrap pointer-auto ${this.minimapCollapsed ? 'collapsed' : ''}"
              data-action="toggle-minimap"
              aria-label="${this.minimapCollapsed ? '展开小地图' : '收起小地图'}"
              title="${this.minimapCollapsed ? '展开小地图' : '点击收起小地图'}"
            >
              ${
                this.minimapCollapsed
                  ? `<span class="hud-minimap-collapsed-label">图</span>`
                  : `<canvas id="hud-minimap-canvas" class="hud-minimap-canvas" width="176" height="176"></canvas>`
              }
            </button>
          </div>

          <div id="hud-center-capsule" class="hud-center-capsule">
            <span id="hud-alive">16/16</span>
            <span class="hud-dot-sep">·</span>
            <span id="hud-timer">00:00</span>
          </div>

          <div class="hud-right-col">
            <button class="hud-pause-btn pointer-auto" data-action="pause-battle" aria-label="暂停">
              <span class="svg-ico" style="width:16px;height:16px;">${ICONS.pause}</span>
            </button>
            <button
              id="hud-rank"
              class="hud-rank-box pointer-auto"
              data-action="open-leaderboard"
              aria-label="查看场内实时总榜"
            ></button>
            <div id="hud-killfeed" class="hud-killfeed"></div>
          </div>
        </div>

        <div id="hud-event-banner" class="hud-event-banner" style="display:none;"></div>
        <div id="hud-boss-bar" class="hud-boss-bar" style="display:none;">
          <div class="hud-boss-head">
            <span id="hud-boss-name" class="hud-boss-name">天劫剑皇</span>
            <span id="hud-boss-hp-text" class="hud-boss-hp-text">100%</span>
          </div>
          <div class="hud-boss-track">
            <div id="hud-boss-fill" class="hud-boss-fill" style="width:100%;"></div>
          </div>
        </div>
        <div id="hud-toasts" class="toast-stack"></div>
        <div id="hud-killstreak"></div>
        ${
          this.showFtueHint
            ? `<div id="hud-ftue" class="ftue-hint"><span class="ftue-dot"></span><span>滑动御剑</span></div>`
            : ''
        }

        <div class="skill-arc">
          <button id="btn-stance" class="skill-orb stance" data-action="toggle-stance" aria-label="切换聚阵散阵">
            <span id="stance-glyph" class="stance-glyph">聚</span>
            <span id="stance-label" class="skill-orb-label">收剑·防</span>
          </button>
          <button id="btn-shield" class="skill-orb shield" data-action="skill-shield" aria-label="${char.shieldName}">
            <span class="skill-orb-ico">${ICONS.skillShield}</span>
            <span class="skill-orb-label">${char.shieldName}</span>
            <span id="act-shield" class="skill-active-pill" style="display:none;"></span>
            <div id="cd-shield" class="skill-cd-sweep" style="display:none;"></div>
          </button>
          <button
            id="btn-burst"
            class="skill-orb burst"
            style="border-color:${char.primaryHex}; box-shadow: 0 8px 22px rgba(10,30,22,0.45), 0 0 18px ${char.primaryHex}55;"
            data-action="skill-burst"
            aria-label="${char.ultimateName}"
          >
            <span class="skill-orb-ico">${ICONS.skillBurst}</span>
            <span class="skill-orb-label">${char.ultimateShort}</span>
            <span id="act-burst" class="skill-active-pill" style="display:none;"></span>
            <div id="cd-burst" class="skill-cd-sweep" style="display:none;"></div>
          </button>
          <button id="btn-dash" class="skill-orb dash" data-action="skill-dash" aria-label="${char.dashName}">
            <span class="skill-orb-ico">${ICONS.skillDash}</span>
            <span class="skill-orb-label">${char.dashName}</span>
            <div id="cd-dash" class="skill-cd-sweep" style="display:none;"></div>
          </button>
        </div>
      </div>
    `;
  }

  private buildResultHtml(): string {
    const r = this.latestSummary;
    if (!r) return '';
    const save = saveManager.get();
    const claimableDaily = countClaimableDailyRewards(saveManager.getDailyState());
    const codexSummary = computeCodexSummary(save);
    const nextHero = CHARACTERS.find((c) => !save.unlockedCharacters.includes(c.id) && save.spiritStones >= c.cost);
    const nextArt = ARTIFACT_LIST.find((a) => (save.artifacts[a.id] ?? 0) === 0 && save.spiritStones >= a.unlockCost);
    const nextShortcut: { label: string; target: string; charId?: string } | null =
      claimableDaily > 0
        ? { label: `📜 有 ${claimableDaily} 项「每日仙令」可领 · 一键前往 ▸`, target: 'daily' }
        : codexSummary.claimableCount > 0
          ? { label: `📖 有 ${codexSummary.claimableCount} 项「藏剑阁收集奖励」可领 · 一键前往 ▸`, target: 'codex' }
          : nextHero
            ? { label: `✨ 可解锁新剑修「${nextHero.name}」· 一键前往 ▸`, target: 'hero', charId: nextHero.id }
            : nextArt
              ? { label: `🔮 可铸造本命法宝「${nextArt.name}」· 一键前往 ▸`, target: 'artifact' }
              : save.spiritStones >= BEAST_EGG_COST
                ? { label: `🥚 当前 ${save.spiritStones} 灵石 · 前往孵灵鼎抽灵兽 ▸`, target: 'egg' }
                : null;
    const title = r.victory ? '问道称尊' : '剑阵崩碎';
    const subtitle = r.victory
      ? '本场第一名'
      : r.killerName
        ? `第 ${r.rank} 名 · 败于 ${escapeHtml(r.killerName)}`
        : `第 ${r.rank} 名`;

    return `
      <div class="modal-backdrop">
        <div class="modal-card" style="text-align:center;">
          ${r.isNewRecord ? `<div class="record-stamp">新纪录</div>` : ''}
          <div class="result-emblem">
            ${r.victory ? ICONS.crown : ICONS.crossedSwords}
          </div>
          <h2 class="ceremony-title" style="color:${r.victory ? '#b3720d' : '#b82a2a'};">${title}</h2>
          <div class="result-appraisal-pill">${this.getMatchAppraisal(r)}</div>
          ${
            r.rankPromotedTo
              ? `<div class="rank-promote-banner">👑 剑道段位晋升 · 荣登「${r.rankPromotedTo}」！</div>`
              : ''
          }
          <p style="margin:6px 0 12px; font-size:12px; color:var(--ink-sub);">${subtitle}</p>

          <div class="stat-grid-2">
            <div class="stat-box">
              <div class="label">巅峰战力</div>
              <div class="val" data-countup="${r.peakPower}">${r.peakPower}</div>
            </div>
            <div class="stat-box">
              <div class="label">最高境界</div>
              <div class="val" style="color:var(--jade);">${r.realmName}</div>
            </div>
            <div class="stat-box">
              <div class="label">斩杀 / 吞剑</div>
              <div class="val">${r.kills} / ${r.swordsDevoured}</div>
            </div>
            <div class="stat-box">
              <div class="label">存活时长</div>
              <div class="val">${this.formatTime(r.survivalSec)}</div>
            </div>
          </div>

          ${(() => {
            const badges: string[] = [];
            if ((r.perfectDodges ?? 0) > 0) badges.push(`⚡完美闪避 ×${r.perfectDodges}`);
            if ((r.critHits ?? 0) > 0) badges.push(`💥会心暴击 ×${r.critHits}`);
            if ((r.maxStreak ?? 0) >= 2) badges.push(`🔥巅峰连斩 ×${r.maxStreak}`);
            return badges.length > 0
              ? `<div class="result-highlights-row">${badges.map((b) => `<span class="result-hl-pill">${b}</span>`).join('')}</div>`
              : '';
          })()}

          <div class="panel-item" style="margin-bottom:14px; border-color:var(--border-gold);">
            <div class="row-between">
              <span style="font-size:13px; color:var(--ink-sub); font-weight:600;">本局收获灵石</span>
              <span class="panel-balance" style="font-size:17px; color:var(--gold-ink);">
                <span class="svg-ico">${ICONS.spiritStone}</span>
                <span data-countup="${r.earnedStones}" data-prefix="+">+${r.earnedStones}</span>
              </span>
            </div>
            ${
              r.capturedBeasts && r.capturedBeasts.length > 0
                ? `<div style="margin-top:6px; text-align:left; font-size:11px; color:var(--gold-ink); font-weight:700; line-height:1.5;">
                    收服灵兽入洞府：${r.capturedBeasts.map((b) => `${b.shiny ? '★闪光' : ''}${b.name}`).join('、')}
                   </div>`
                : ''
            }
            ${
              r.newAchievements.length > 0
                ? `<div style="margin-top:8px; text-align:left; font-size:11px; color:var(--jade); font-weight:600; line-height:1.5;">
                    新达成成就：${r.newAchievements.map((a) => `【${a.name}】+${a.rewardStones}`).join('、')}
                   </div>`
                : ''
            }
            ${
              r.completedBounties && r.completedBounties.length > 0
                ? `<div style="margin-top:6px; text-align:left; font-size:11px; color:#b86e00; font-weight:700; line-height:1.5;">
                    每日仙令完成：${r.completedBounties.map((b) => `【${b.title}】+${b.rewardStones}石`).join('、')}
                   </div>`
                : ''
            }
            ${
              nextShortcut
                ? `<button class="result-shortcut-btn" data-action="result-shortcut" data-target="${nextShortcut.target}" ${nextShortcut.charId ? `data-id="${nextShortcut.charId}"` : ''}>
                    ${nextShortcut.label}
                   </button>`
                : ''
            }
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            <button class="mini-btn secondary" style="padding:12px;" data-action="return-home">返回仙府</button>
            <button class="mini-btn" style="padding:12px; font-size:14px;" data-action="start-battle">再战一局</button>
          </div>
          <button class="mini-btn secondary" style="width:100%; margin-top:8px; padding:9px; font-size:12px;" data-action="copy-report">
            ${this.reportCopied ? '已复制战报 ✓' : '复制战报分享'}
          </button>
        </div>
      </div>
    `;
  }

  private buildGlobalBoardHtml(): string {
    const save = saveManager.get();
    if (this.globalBoardLoading && !this.globalBoard) {
      return `<div class="panel-item" style="text-align:center; padding:26px 12px; color:var(--ink-sub); font-size:12px;">正在感应八荒天骄榜…</div>`;
    }

    const res = this.globalBoard;
    if (!res || !res.ok) {
      return `
        <div class="panel-item" style="text-align:center; padding:22px 12px;">
          <div style="font-size:13px; font-weight:700; color:var(--ink-sub);">${escapeHtml(res?.message ?? '暂未连接到天骄总榜')}</div>
          <button class="mini-btn secondary" style="margin-top:10px;" data-action="global-refresh">重新加载</button>
        </div>
      `;
    }

    const myRankHtml = res.myRank
      ? (() => {
          const meTier = evaluateRank(res.myRank).tier;
          return `
        <div class="global-rank-banner">
          <div>
            <div style="font-size:11px; color:var(--ink-sub);">我的全服排名</div>
            <div style="font-size:16px; font-weight:900; color:var(--gold-ink); margin-top:2px; display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
              <span>第 ${res.myRank.rank} 名 · ${escapeHtml(res.myRank.name)}</span>
              <span class="tier-mini-badge" style="background:${meTier.bgGradient};">${meTier.emblem}${meTier.short}</span>
            </div>
            <div style="font-size:10px; color:var(--ink-sub); margin-top:2px;">
              巅峰战力 ${res.myRank.bestPower} · ${res.myRank.totalWins}冠 · ${res.myRank.totalKills}斩
            </div>
          </div>
          ${
            save.cloud.alias
              ? `<button class="mini-btn secondary" style="padding:6px 10px;" data-action="global-refresh">刷新</button>`
              : `<button class="mini-btn" style="padding:6px 10px;" data-action="global-open-bind">绑定道号</button>`
          }
        </div>
      `;
        })()
      : `
        <div class="global-rank-banner">
          <div>
            <div style="font-size:12px; font-weight:800; color:var(--ink-main);">尚未登榜</div>
            <div style="font-size:10px; color:var(--ink-sub); margin-top:2px;">完成一局并同步云端即可参与全服排行</div>
          </div>
          <button class="mini-btn" style="padding:6px 11px;" data-action="global-sync-now">同步上榜</button>
        </div>
      `;

    if (res.entries.length === 0) {
      return `
        ${myRankHtml}
        <div class="panel-item" style="text-align:center; padding:22px 12px; font-size:12px; color:var(--ink-sub);">
          天骄榜虚位以待，成为第一位留名的剑修吧！
        </div>
      `;
    }

    return `
      ${myRankHtml}
      <div class="roster-list">
        ${res.entries
          .map((entry) => {
            const topCls = entry.rank === 1 ? 'top1' : entry.rank === 2 ? 'top2' : entry.rank === 3 ? 'top3' : '';
            const eTier = evaluateRank(entry).tier;
            return `
              <div class="roster-row ${entry.isMe ? 'me' : ''}">
                <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                  <span class="roster-rank-num ${topCls}">${entry.rank}</span>
                  <div style="min-width:0;">
                    <div style="font-size:13px; font-weight:800; color:var(--ink-main); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                      ${escapeHtml(entry.name)}${entry.isMe ? '<span class="roster-tag me">你</span>' : ''}
                      <span class="tier-mini-badge" style="background:${eTier.bgGradient};">${eTier.emblem}${eTier.short}</span>
                    </div>
                    <div style="font-size:10px; color:var(--ink-sub); margin-top:1px;">
                      ${entry.totalWins} 冠 · ${entry.totalKills} 斩
                    </div>
                  </div>
                </div>
                <div style="text-align:right; flex-shrink:0;">
                  <div style="font-size:14px; font-weight:800; color:var(--gold-ink); font-variant-numeric:tabular-nums;">${entry.bestPower}</div>
                  <div style="font-size:9px; color:var(--ink-muted);">巅峰战力</div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  private buildModalHtml(): string {
    if (this.modal === 'leaderboard' && this.latestHud) {
      const snap = this.latestHud;
      return `
        <div class="modal-backdrop" data-action="close-leaderboard">
          <div class="modal-card" data-stop-prop="1">
            <div class="panel-header">
              <div class="panel-title-group">
                <h2 class="panel-title">场内实时总榜</h2>
                <span style="font-size:12px; color:var(--jade); font-weight:700;">存活 ${snap.aliveCount} 人 · 第 ${snap.rank} 名</span>
              </div>
              <button class="close-btn" data-action="close-leaderboard" aria-label="关闭"><span class="svg-ico" style="width:16px;height:16px;">${ICONS.close}</span></button>
            </div>
            <div class="roster-list">
              ${snap.leaderboard
                .map((entry, idx) => {
                  const rankNum = idx + 1;
                  const topCls = rankNum === 1 ? 'top1' : rankNum === 2 ? 'top2' : rankNum === 3 ? 'top3' : '';
                  const tagHtml = entry.isPlayer
                    ? `<span class="roster-tag me">你</span>`
                    : entry.isBoss
                      ? `<span class="roster-tag boss">剑尊</span>`
                      : '';
                  return `
                    <div class="roster-row ${entry.isPlayer ? 'me' : ''}">
                      <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                        <span class="roster-rank-num ${topCls}">${rankNum}</span>
                        <div style="min-width:0;">
                          <div style="font-size:13px; font-weight:800; color:var(--ink-main); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                            ${entry.name}${tagHtml}
                          </div>
                          <div style="font-size:10px; color:var(--ink-sub); margin-top:1px;">
                            ${entry.realmShort} · ${entry.swords}兵 · ${entry.kills}斩
                          </div>
                        </div>
                      </div>
                      <div style="text-align:right; flex-shrink:0;">
                        <div style="font-size:14px; font-weight:800; color:var(--gold-ink); font-variant-numeric:tabular-nums;">${entry.power}</div>
                        <div style="font-size:9px; color:var(--ink-muted);">战力</div>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
            <button class="mini-btn secondary" style="width:100%; margin-top:12px; padding:10px;" data-action="close-leaderboard">返回战局</button>
          </div>
        </div>
      `;
    }

    if (this.modal === 'merchant' && this.latestMerchant) {
      const m = this.latestMerchant;
      const canReroll = m.soulCoins >= m.rerollCost;
      return `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div style="text-align:center; margin-bottom:10px;">
              <div style="font-size:11px; letter-spacing:2px; color:var(--gold-ink); font-weight:800;">
                奇遇仙缘${m.discountPct > 0 ? ` · 金蟾享${100 - m.discountPct}折` : ''}
              </div>
              <h2 class="ceremony-title" style="color:var(--ink-main); margin-top:2px;">云游奇珍阁</h2>
              <div style="display:flex; justify-content:center; gap:12px; margin-top:6px; font-size:12px; font-weight:800;">
                <span style="color:var(--jade);">战功灵魄：${m.soulCoins}</span>
                <span style="color:#c93545;">当前气血：${m.hp}/${m.maxHp}</span>
              </div>
            </div>
            <div class="talent-stack">
              ${m.offers
                .map((of) => {
                  const isBlood = of.costType === 'hp_pct';
                  const canAfford = isBlood ? m.hp > Math.floor(m.hp * (of.costValue / 100)) + 10 : m.soulCoins >= of.costValue;
                  const costLabel = isBlood ? `🩸献祭 ${of.costValue}% 气血` : `✨ ${of.costValue} 灵魄`;
                  return `
                    <button
                      class="talent-card ${isBlood ? 'blood-pact' : ''}"
                      data-action="merchant-buy"
                      data-id="${of.offerId}"
                      ${canAfford ? '' : 'disabled'}
                    >
                      <div style="flex:1; text-align:left;">
                        <div class="row-between">
                          <strong style="font-size:14px; color:${isBlood ? '#b82032' : 'var(--ink-main)'};">${of.title}</strong>
                          <span class="merchant-cost-pill ${isBlood ? 'blood' : ''}">${costLabel}</span>
                        </div>
                        <div style="font-size:11px; color:var(--ink-sub); margin-top:4px; line-height:1.42;">${of.desc}</div>
                      </div>
                    </button>
                  `;
                })
                .join('')}
            </div>
            <div style="display:flex; gap:8px; margin-top:12px;">
              <button class="mini-btn" style="flex:1; padding:10px;" data-action="merchant-reroll" ${canReroll ? '' : 'disabled'}>
                换一批 (${m.rerollCost}灵魄)
              </button>
              <button class="mini-btn secondary" style="flex:1; padding:10px;" data-action="merchant-close">
                返回战局
              </button>
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'breakthrough' && this.latestBreakthrough) {
      const bt = this.latestBreakthrough;
      const rarityMeta: Record<string, { label: string; sealColor: string; inkColor: string }> = {
        common: { label: '凡阶秘法', sealColor: '#7be8cf', inkColor: '#1b7a5b' },
        rare: { label: '玄阶剑诀', sealColor: '#78ccff', inkColor: '#1a6eb8' },
        epic: { label: '地阶神通', sealColor: '#d7a8ff', inkColor: '#7332b8' },
        legendary: { label: '仙阶至宝', sealColor: '#ffd859', inkColor: '#b57409' },
      };
      return `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div style="text-align:center; margin-bottom:10px;">
              <div style="font-size:11px; letter-spacing:2px; color:var(--jade); font-weight:700;">择一领悟</div>
              <h2 class="ceremony-title" style="color:var(--gold-ink); margin-top:2px;">破境 · ${bt.realmName}</h2>
            </div>
            ${
              bt.synergyProgress.length > 0
                ? `<div class="bt-synergy-row">
                    ${bt.synergyProgress
                      .map(
                        (sp) =>
                          `<span class="bt-synergy-pill ${sp.active ? 'active' : ''}">${sp.name} ${sp.count}/${sp.threshold}${sp.active ? ' ✓' : ''}</span>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
            <div class="talent-list">
              ${bt.choices
                .map((t, idx) => {
                  const rm = rarityMeta[t.rarity] ?? rarityMeta.common;
                  const hint = bt.choiceHints?.[t.id];
                  return `
                  <button class="talent-card rarity-${t.rarity} ${hint?.tier === 'awaken' ? 'hint-awaken' : ''}" style="animation-delay:${idx * 65}ms;" data-action="pick-talent" data-id="${t.id}">
                    ${renderTalentSealSvg(t.applyKey, rm.sealColor)}
                    <div style="flex:1; min-width:0;">
                      <div class="row-between" style="gap:6px;">
                        <span style="font-size:15px; font-weight:800; color:var(--ink-main);">${t.name}</span>
                        <span class="rarity-pill" style="color:${rm.inkColor};">${rm.label}</span>
                      </div>
                      ${
                        hint
                          ? `<div style="margin-top:3px;"><span class="talent-hint-badge tier-${hint.tier}">${hint.label}</span></div>`
                          : ''
                      }
                      <div style="font-size:12px; color:var(--ink-sub); margin-top:4px; line-height:1.42;">${t.desc}</div>
                    </div>
                  </button>
                `;
                })
                .join('')}
            </div>
            ${
              bt.rerollsLeft > 0
                ? `<button class="mini-btn secondary" style="width:100%; margin-top:10px; padding:9px;" data-action="reroll-breakthrough">重随天机（免费 ${bt.rerollsLeft} 次）</button>`
                : ''
            }
          </div>
        </div>
      `;
    }

    if (this.modal === 'characters') {
      const save = saveManager.get();
      const ch = getCharacterById(this.previewCharId);
      const unlocked = save.unlockedCharacters.includes(ch.id);
      const selected = save.selectedCharacterId === ch.id;
      const ascLv = save.characterLevels[ch.id] ?? 0;
      const ascMaxed = ascLv >= HERO_MAX_ASCENSION;
      const ascCost = getHeroAscensionCost(ascLv);
      const ascTitle = HERO_ASCENSION_TITLES[ascLv] ?? '凡境';
      const effectiveHp = ch.baseHp + ascLv * 12;

      return `
        <div class="sheet-backdrop" data-action="close-modal">
          <div class="sheet-panel" data-stop-prop="1">
            <div class="sheet-handle"></div>
            <div class="panel-header">
              <div class="panel-title-group">
                <h2 class="panel-title">剑修角色 (${save.unlockedCharacters.length}/${CHARACTERS.length})</h2>
                <span class="panel-balance"><span class="svg-ico" style="width:15px;height:15px;">${ICONS.spiritStone}</span>${save.spiritStones}</span>
              </div>
              <button class="close-btn" data-action="close-modal" aria-label="关闭"><span class="svg-ico" style="width:16px;height:16px;">${ICONS.close}</span></button>
            </div>
            <div class="sheet-scroll">
              <div class="hero-showcase-card">
                <div class="hero-stage-portrait" style="background:radial-gradient(circle at 50% 42%,${ch.primaryHex}55,${ch.robeHex}); border-color:${ch.primaryHex};">
                  <img src="${getCharacterPortraitUrl(ch.id)}" alt="${ch.name}" />
                </div>
                <div style="flex:1; min-width:0;">
                  <div class="row-between">
                    <div style="font-weight:900; font-size:18px; color:var(--ink-main); font-family:var(--font-serif); letter-spacing:1px;">
                      ${ch.name}
                      ${unlocked && ascLv > 0 ? `<span style="font-size:11px; color:#c47a00; font-weight:800; margin-left:4px;">${ascTitle}</span>` : ''}
                    </div>
                    <span class="hero-role-badge" style="color:${ch.cost >= 800 ? '#a85a00' : 'var(--jade)'}; border-color:${ch.primaryHex}88;">
                      ${ch.tierLabel} · ${ch.roleTag}
                    </span>
                  </div>
                  <div class="hero-starter-row">
                    开局：${ch.startingSwords
                      .filter((s) => s.quality >= 1)
                      .map((s) => {
                        const q = QUALITIES[s.quality];
                        const st = SWORD_TYPES[s.element];
                        return `<span style="color:${q?.colorHex ?? '#333'}; font-weight:800;">${q?.shortName ?? ''}${st?.shortName ?? ''}×${s.count}</span>`;
                      })
                      .join(' · ')}
                  </div>
                  <div class="hero-sig-box">
                    <div><strong style="color:var(--jade);">被动 · ${ch.passiveTitle}：</strong>${ch.passiveDesc}</div>
                    <div style="margin-top:4px;"><strong style="color:var(--gold-ink);">大招 · ${ch.ultimateName}：</strong>${ch.ultimateDesc}</div>
                    ${
                      unlocked
                        ? `<div style="margin-top:4px; color:#9a5800;"><strong>破境加成 (${ascLv}/${HERO_MAX_ASCENSION})：</strong>气血 +${ascLv * 12} · 全剑攻 +${ascLv * 5}% · 大招CD -${ascLv * 3}%</div>`
                        : ''
                    }
                  </div>
                  <div class="char-stat-bars">
                    <div class="char-meter">
                      <div class="char-meter-head"><span>气血</span><strong>${effectiveHp}</strong></div>
                      <div class="char-meter-track">
                        <div class="char-meter-fill" style="width:${Math.min(100, Math.round((effectiveHp / 260) * 100))}%; background:linear-gradient(90deg,#2bb87c,#66e6a8);"></div>
                      </div>
                    </div>
                    <div class="char-meter">
                      <div class="char-meter-head"><span>身法</span><strong>${ch.baseSpeed}</strong></div>
                      <div class="char-meter-track">
                        <div class="char-meter-fill" style="width:${Math.min(100, Math.round((ch.baseSpeed / 255) * 100))}%; background:linear-gradient(90deg,#2c8cd6,#70c8ff);"></div>
                      </div>
                    </div>
                    <div class="char-meter">
                      <div class="char-meter-head"><span>剑速</span><strong>${ch.baseOrbitSpeed.toFixed(2)}</strong></div>
                      <div class="char-meter-track">
                        <div class="char-meter-fill" style="width:${Math.min(100, Math.round((ch.baseOrbitSpeed / 2.75) * 100))}%; background:linear-gradient(90deg,#d98a1c,#f7cf60);"></div>
                      </div>
                    </div>
                  </div>
                  <div style="margin-top:10px; display:flex; gap:8px; justify-content:flex-end;">
                    ${
                      unlocked
                        ? `
                          ${
                            selected
                              ? `<span style="display:inline-flex; align-items:center; gap:4px; font-size:12px; color:var(--jade); font-weight:800; padding:6px 10px; border-radius:9px; background:rgba(25,135,100,0.1);"><span class="svg-ico" style="width:14px;height:14px;">${ICONS.check}</span>已出战</span>`
                              : `<button class="mini-btn secondary" style="flex:1;" data-action="select-char" data-id="${ch.id}">选择出战</button>`
                          }
                          ${
                            ascMaxed
                              ? `<span style="display:inline-flex; align-items:center; font-size:11px; color:#b86e00; font-weight:900; padding:6px 10px; border-radius:9px; background:rgba(245,196,74,0.18);">★飞升圆满</span>`
                              : `<button class="mini-btn" style="flex:1;" data-action="ascend-char" data-id="${ch.id}" ${save.spiritStones < ascCost ? 'disabled' : ''}>破境 ${ascCost}石</button>`
                          }
                        `
                        : `<button class="mini-btn" style="width:100%;" data-action="unlock-char" data-id="${ch.id}" ${save.spiritStones < ch.cost ? 'disabled' : ''}>${ch.cost} 灵石解锁</button>`
                    }
                  </div>
                </div>
              </div>

              <div class="hero-strip">
                ${CHARACTERS.map((item) => {
                  const itemUnlocked = save.unlockedCharacters.includes(item.id);
                  const itemSelected = save.selectedCharacterId === item.id;
                  const itemAsc = save.characterLevels[item.id] ?? 0;
                  const previewing = item.id === ch.id;
                  const tagHtml = itemSelected
                    ? `<span class="hero-thumb-tag">出战</span>`
                    : !itemUnlocked
                      ? `<span class="hero-thumb-tag locked">${item.cost}石</span>`
                      : itemAsc > 0
                        ? `<span class="hero-thumb-tag asc">${itemAsc}重</span>`
                        : '';
                  return `
                    <button class="hero-thumb-btn ${previewing ? 'previewing' : ''}" data-action="preview-char" data-id="${item.id}">
                      ${tagHtml}
                      <div class="hero-thumb-img" style="background:radial-gradient(circle,${item.primaryHex}44,${item.robeHex});">
                        <img src="${getCharacterPortraitUrl(item.id)}" alt="${item.name}" />
                      </div>
                      <span class="hero-thumb-name">${item.name}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'upgrades') {
      const save = saveManager.get();
      const pendingStones = computePendingWorkforceStones(
        save.beasts,
        save.workStations,
        save.lastBeastHarvestAt,
        Date.now(),
        save.workStationLevels
      );
      const yieldPerHr = computeWorkforceYieldPerHour(save.beasts, save.workStations, save.workStationLevels);
      const workBuffs = computeWorkforceBattleBonuses(save.beasts, save.workStations, save.workStationLevels);
      const buffParts: string[] = [];
      if (workBuffs.maxHpFlat > 0) buffParts.push(`气血+${workBuffs.maxHpFlat}`);
      if (workBuffs.speedPct > 0) buffParts.push(`移速+${Math.round(workBuffs.speedPct * 100)}%`);
      if (workBuffs.orbitSpeedPct > 0) buffParts.push(`剑速+${Math.round(workBuffs.orbitSpeedPct * 100)}%`);
      if (workBuffs.atkPct > 0) buffParts.push(`攻击+${Math.round(workBuffs.atkPct * 100)}%`);
      if (workBuffs.magnetPct > 0) buffParts.push(`磁吸+${Math.round(workBuffs.magnetPct * 100)}%`);
      if (workBuffs.critDmgPct > 0) buffParts.push(`暴伤+${Math.round(workBuffs.critDmgPct * 100)}%`);
      if (workBuffs.bonusStartSwords > 0) buffParts.push(`开局+${workBuffs.bonusStartSwords}玄品剑`);
      if (workBuffs.bonusTier3Swords > 0) buffParts.push(`开局+${workBuffs.bonusTier3Swords}地品剑`);

      const beastStationMap = new Map<BeastId, WorkStationId>();
      for (const st of WORK_STATIONS) {
        const bid = save.workStations[st.id];
        if (bid) beastStationMap.set(bid, st.id);
      }

      const pityLeft = 5 - (save.beastHatchCount % 5);
      const rarityBadge: Record<string, { label: string; color: string }> = {
        common: { label: '灵阶', color: '#2b8a6b' },
        rare: { label: '珍稀', color: '#2878c4' },
        epic: { label: '史诗', color: '#8a42d6' },
        mythic: { label: '神话', color: '#c47800' },
      };

      const beastsTabHtml = `
        <div class="work-harvest-card">
          <div>
            <div style="font-size:13px; font-weight:900; color:var(--ink-main);">灵兽洞府产石 · ${yieldPerHr} 灵石/时</div>
            <div style="font-size:10.5px; color:var(--jade); font-weight:700; margin-top:2px;">
              ${buffParts.length > 0 ? `出战加持：${buffParts.join(' · ')}` : '战场半血自动收服，或下方孵灵鼎直接孵化！'}
            </div>
          </div>
          <button class="mini-btn" data-action="harvest-beasts" ${pendingStones <= 0 ? 'disabled' : ''}>
            ${pendingStones > 0 ? `收取 +${pendingStones}` : '积累中'}
          </button>
        </div>

        <div class="egg-hatch-card">
          <div style="flex:1; min-width:0;">
            <div style="font-size:13px; font-weight:900; color:#8c4800;">🥚 孵灵鼎 · 灵兽盲盒</div>
            <div style="font-size:10.5px; color:var(--ink-sub); margin-top:2px;">
              15% ★闪光率 · 距保底史诗/神话还差 <strong style="color:#a84e00;">${pityLeft}</strong> 抽（可出太初应龙）
            </div>
          </div>
          <button class="mini-btn" data-action="hatch-beast" ${save.spiritStones < BEAST_EGG_COST ? 'disabled' : ''}>
            孵化 ${BEAST_EGG_COST}石
          </button>
        </div>

        ${
          this.lastHatchNotice
            ? `
              <div class="hatch-result-banner">
                <img src="${getBeastPortraitUrl(this.lastHatchNotice.id)}" alt="" />
                <div style="flex:1; font-size:12px; font-weight:800; color:var(--ink-main);">
                  ${this.lastHatchNotice.text}
                </div>
              </div>
            `
            : ''
        }

        <div class="work-station-grid">
          ${WORK_STATIONS.map((st) => {
            const bid = save.workStations[st.id];
            const owned = bid ? save.beasts[bid] : null;
            const cfg = bid ? BEASTS[bid] : null;
            const stLv = save.workStationLevels[st.id] ?? 1;
            const stMaxed = stLv >= WORK_STATION_MAX_LEVEL;
            const stCost = getWorkStationUpgradeCost(stLv);
            return `
              <div class="work-station-slot ${owned ? 'occupied' : ''}">
                <div class="work-station-name">${st.name} <span style="color:var(--gold-ink);">Lv.${stLv}</span></div>
                ${
                  owned && cfg
                    ? `
                      <img class="work-station-img" src="${getBeastPortraitUrl(cfg.id)}" alt="${cfg.name}" />
                      <div class="work-station-beast">${owned.shiny ? '★' : ''}${cfg.name} ${owned.stars}★</div>
                      <button class="work-unassign-btn" data-action="unassign-station" data-station="${st.id}">休息</button>
                    `
                    : `<div class="work-station-empty">空位<br/><span>下方派驻</span></div>`
                }
                ${
                  stMaxed
                    ? `<span class="work-lv-max">工坊满级</span>`
                    : `<button class="work-up-btn" data-action="upgrade-station" data-station="${st.id}" ${save.spiritStones < stCost ? 'disabled' : ''}>扩建 ${stCost}石</button>`
                }
              </div>
            `;
          }).join('')}
        </div>

        <div class="section-heading" style="margin-top:10px;">山海灵兽录 (${Object.keys(save.beasts).length}/${BEAST_LIST.length})</div>
        <div class="item-list">
          ${BEAST_LIST.map((b) => {
            const owned = save.beasts[b.id];
            const deployed = save.deployedBeastId === b.id;
            const workingStation = beastStationMap.get(b.id);
            const rb = rarityBadge[b.rarity] ?? rarityBadge.common;
            const starCost = owned ? getBeastStarUpCost(owned.stars) : 0;
            return `
              <div class="panel-item ${owned ? '' : 'beast-locked'}">
                <div style="display:flex; gap:10px; align-items:center;">
                  <div class="beast-portrait-box" style="border-color:${owned ? b.colorHex : 'rgba(120,140,130,0.3)'};">
                    <img src="${getBeastPortraitUrl(b.id)}" alt="${b.name}" />
                  </div>
                  <div style="flex:1; min-width:0;">
                    <div class="row-between">
                      <strong style="font-size:13px; color:var(--ink-main);">
                        <span style="font-size:10px; color:${rb.color}; margin-right:3px;">[${rb.label}]</span>
                        ${owned?.shiny ? '<span style="color:#d68a00;">★闪光 </span>' : ''}${b.name}
                        ${owned ? `<span style="font-size:11px; color:var(--gold-ink);">${'★'.repeat(owned.stars)}</span>` : ''}
                      </strong>
                      <span style="font-size:10px; color:var(--jade); font-weight:800;">${b.stonesPerHour}石/时</span>
                    </div>
                    <div style="font-size:10.5px; color:var(--ink-sub); margin-top:2px; line-height:1.35;">
                      <strong>${b.skillName}：</strong>${b.skillDesc}
                    </div>
                    <div style="font-size:10px; color:var(--gold-ink); margin-top:2px;">${b.workBonusLabel}</div>
                    ${
                      owned
                        ? `
                          <div style="display:flex; flex-wrap:wrap; gap:5px; margin-top:6px;">
                            <button class="mini-btn ${deployed ? '' : 'secondary'}" style="padding:4px 8px; font-size:10.5px;" data-action="deploy-beast" data-id="${b.id}">
                              ${deployed ? '出战中 ✓' : '随行出战'}
                            </button>
                            <button class="mini-btn ${workingStation ? '' : 'secondary'}" style="padding:4px 8px; font-size:10.5px;" data-action="work-beast" data-id="${b.id}">
                              ${workingStation ? '打工中 ✓' : '派去打工'}
                            </button>
                            ${
                              owned.stars < 5
                                ? `<button class="mini-btn" style="padding:4px 8px; font-size:10.5px;" data-action="starup-beast" data-id="${b.id}" ${save.spiritStones < starCost ? 'disabled' : ''}>升星 ${starCost}石</button>`
                                : `<span style="font-size:10px; color:#b86e00; font-weight:800; align-self:center; padding-left:2px;">5★圆满</span>`
                            }
                          </div>
                        `
                        : `<div style="font-size:10px; color:var(--ink-muted); margin-top:4px;">未收服 · 战场半血自动收服，或在上方孵灵鼎抽取</div>`
                    }
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      const artifactsTabHtml = `
        <div class="work-harvest-card" style="margin-bottom:10px;">
          <div>
            <div style="font-size:13px; font-weight:900; color:var(--ink-main);">
              本命法宝 · 已佩戴 ${save.equippedArtifacts.length}/${MAX_EQUIPPED_ARTIFACTS} 件
            </div>
            <div style="font-size:10.5px; color:var(--jade); font-weight:700; margin-top:2px;">
              法宝永久解锁并可强化至 Lv.5，最多任选 2 件带入战场构筑流派！
            </div>
          </div>
        </div>
        <div class="item-list">
          ${ARTIFACT_LIST.map((art) => {
            const lv = save.artifacts[art.id] ?? 0;
            const unlocked = lv > 0;
            const equipped = save.equippedArtifacts.includes(art.id);
            const maxed = lv >= art.maxLevel;
            const cost = getArtifactUpgradeCost(art, lv);
            const pips = Array.from({ length: art.maxLevel }, (_, idx) =>
              `<span class="level-pip ${idx < lv ? 'filled' : ''}"></span>`
            ).join('');
            return `
              <div class="panel-item ${equipped ? 'artifact-equipped' : ''}">
                <div class="row-between">
                  <div style="min-width:0;">
                    <div style="font-weight:900; font-size:14px; color:var(--ink-main);">
                      ${art.name}
                      <span class="artifact-tag" style="color:${art.color};">${art.tag}</span>
                      ${unlocked ? `<span style="font-size:11px; color:var(--jade); font-weight:800;">Lv.${lv}/${art.maxLevel}</span>` : ''}
                    </div>
                    <div style="font-size:11px; color:var(--ink-sub); margin-top:3px; line-height:1.38;">${art.desc}</div>
                    <div style="font-size:10.5px; color:var(--gold-ink); font-weight:700; margin-top:3px;">
                      ${unlocked ? `当前效果：${getArtifactEffectSummary(art.id, lv)}` : `解锁效果：${getArtifactEffectSummary(art.id, 1)}`}
                    </div>
                    ${unlocked ? `<div class="level-pips">${pips}</div>` : ''}
                  </div>
                </div>
                <div style="display:flex; gap:6px; margin-top:8px; justify-content:flex-end;">
                  ${
                    unlocked
                      ? `<button class="mini-btn ${equipped ? '' : 'secondary'}" style="padding:5px 12px; font-size:11px;" data-action="equip-artifact" data-id="${art.id}">
                          ${equipped ? '已佩戴 ✓' : '佩戴出战'}
                        </button>`
                      : ''
                  }
                  ${
                    maxed
                      ? `<span style="font-size:11px; color:var(--gold-ink); font-weight:800; align-self:center;">法宝圆满</span>`
                      : `<button class="mini-btn" style="padding:5px 12px; font-size:11px;" data-action="upgrade-artifact" data-id="${art.id}" ${save.spiritStones < cost ? 'disabled' : ''}>
                          ${unlocked ? `强化 ${cost}石` : `铸造 ${cost}石`}
                        </button>`
                  }
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      const metaTabHtml = `
        <div class="item-list">
          ${META_UPGRADES.map((up) => {
            const lv = save.metaUpgrades[up.id] ?? 0;
            const maxed = lv >= up.maxLevel;
            const cost = getMetaUpgradeCost(up, lv);
            const pips = Array.from({ length: up.maxLevel }, (_, idx) =>
              `<span class="level-pip ${idx < lv ? 'filled' : ''}"></span>`
            ).join('');
            return `
              <div class="panel-item ${this.lastUpgradedId === up.id ? 'just-upgraded' : ''}">
                <div class="row-between">
                  <div style="min-width:0; flex:1; padding-right:8px;">
                    <div style="font-weight:800; font-size:14px; color:var(--ink-main);">${up.name} <span style="font-size:11px; color:var(--jade); font-weight:700;">Lv.${lv}/${up.maxLevel}</span></div>
                    <div style="font-size:11px; color:var(--ink-sub); margin-top:2px;">每级 ${up.perLevelLabel}</div>
                    <div class="level-pips">${pips}</div>
                  </div>
                  ${
                    maxed
                      ? `<span style="font-size:12px; color:var(--gold-ink); font-weight:800; white-space:nowrap;">已圆满</span>`
                      : `<button class="mini-btn" data-action="buy-upgrade" data-id="${up.id}" ${save.spiritStones < cost ? 'disabled' : ''}>${cost} 灵石</button>`
                  }
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      return `
        <div class="sheet-backdrop" data-action="close-modal">
          <div class="sheet-panel" data-stop-prop="1">
            <div class="sheet-handle"></div>
            <div class="panel-header">
              <div class="panel-title-group">
                <h2 class="panel-title">洞府仙居</h2>
                <span class="panel-balance"><span class="svg-ico" style="width:15px;height:15px;">${ICONS.spiritStone}</span>${save.spiritStones}</span>
              </div>
              <button class="close-btn" data-action="close-modal" aria-label="关闭"><span class="svg-ico" style="width:16px;height:16px;">${ICONS.close}</span></button>
            </div>
            <div class="tab-bar cols-3">
              <button class="tab-btn ${this.caveTab === 'beasts' ? 'active' : ''}" data-action="cave-tab" data-tab="beasts">
                灵兽${pendingStones >= 5 ? ` +${pendingStones}` : ''}
              </button>
              <button class="tab-btn ${this.caveTab === 'artifacts' ? 'active' : ''}" data-action="cave-tab" data-tab="artifacts">
                本命法宝 (${save.equippedArtifacts.length}/${MAX_EQUIPPED_ARTIFACTS})
              </button>
              <button class="tab-btn ${this.caveTab === 'meta' ? 'active' : ''}" data-action="cave-tab" data-tab="meta">功法修炼</button>
            </div>
            <div class="sheet-scroll">
              ${
                this.caveTab === 'beasts'
                  ? beastsTabHtml
                  : this.caveTab === 'artifacts'
                    ? artifactsTabHtml
                    : metaTabHtml
              }
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'codex') {
      const save = saveManager.get();
      return `
        <div class="sheet-backdrop" data-action="close-modal">
          <div class="sheet-panel" data-stop-prop="1">
            <div class="sheet-handle"></div>
            <div class="panel-header">
              <h2 class="panel-title">图鉴与战绩</h2>
              <button class="close-btn" data-action="close-modal" aria-label="关闭"><span class="svg-ico" style="width:16px;height:16px;">${ICONS.close}</span></button>
            </div>
            <div class="tab-bar cols-3">
              <button class="tab-btn ${this.codexTab === 'swords' ? 'active' : ''}" data-action="codex-tab" data-tab="swords">飞剑图鉴</button>
              <button class="tab-btn ${this.codexTab === 'records' ? 'active' : ''}" data-action="codex-tab" data-tab="records">战绩成就</button>
              <button class="tab-btn ${this.codexTab === 'global' ? 'active' : ''}" data-action="codex-tab" data-tab="global">天骄总榜</button>
            </div>
            <div class="sheet-scroll">
              ${
                this.codexTab === 'swords'
                  ? (() => {
                      const cs = computeCodexSummary(save);
                      return `
                  <div class="codex-milestone-box">
                    <div class="row-between">
                      <div>
                        <strong style="font-size:13px; color:var(--ink-main);">📖 藏剑阁收录度 ${cs.collected}/${cs.total} (${cs.pct}%)</strong>
                        <div style="font-size:10px; color:var(--ink-sub); margin-top:1px;">
                          品阶 ${cs.qualitiesCount}/7 · 神兵 ${cs.elementsCount}/7 · 灵兽 ${cs.beastsCount}/8
                        </div>
                      </div>
                      <span class="codex-atk-pill">全剑攻 +${Math.round(cs.atkBonusPct * 100)}%</span>
                    </div>
                    <div class="daily-prog-track" style="margin-top:7px;">
                      <div class="daily-prog-fill" style="width:${cs.pct}%;"></div>
                    </div>
                    <div class="codex-milestone-grid">
                      ${cs.milestones
                        .map(
                          (m) => `
                            <div class="codex-ms-item ${m.reached && !m.claimed ? 'ready' : ''} ${m.claimed ? 'done' : ''}">
                              <div style="font-size:10.5px; font-weight:800; color:var(--ink-main);">${m.title} (${m.targetCount})</div>
                              <div style="font-size:9.5px; color:var(--jade); font-weight:700;">全攻+${Math.round(m.atkBonusPct * 100)}%</div>
                              ${
                                m.claimed
                                  ? `<span style="font-size:9.5px; color:var(--ink-muted); font-weight:700;">已领 ✓</span>`
                                  : `<button class="mini-btn ${m.reached ? '' : 'secondary'}" style="padding:3px 6px; font-size:9.5px; margin-top:3px; width:100%;" data-action="claim-codex" data-id="${m.id}" ${m.reached ? '' : 'disabled'}>+${m.rewardStones}石</button>`
                              }
                            </div>
                          `
                        )
                        .join('')}
                    </div>
                  </div>
                  <div class="section-heading" style="margin-top:12px;">剑阵羁绊 & 二阶觉醒</div>
                  <div class="synergy-chip-grid">
                    ${SYNERGIES.map(
                      (syn) => `
                        <div class="synergy-info-card">
                          <div class="row-between">
                            <span style="font-size:12px; font-weight:800; color:var(--ink-main);">${syn.name}</span>
                            <span style="font-size:10px; font-weight:800; color:var(--jade);">${syn.threshold}把 / 醒${syn.awakenedThreshold}把</span>
                          </div>
                          <div style="font-size:10px; color:var(--ink-sub); margin-top:3px;">一阶：${syn.desc}</div>
                          <div style="font-size:10px; color:var(--gold-ink); font-weight:700; margin-top:2px;">✨${syn.awakenedName}：${syn.awakenedDesc}</div>
                        </div>
                      `
                    ).join('')}
                  </div>
                  <div class="section-heading">七品剑阶 · 4合1凝练</div>
                  <div class="item-list" style="margin-bottom:14px;">
                    ${QUALITIES.map((q) => {
                      const found = save.discoveredQualities.includes(q.tier);
                      const paperQualityInk = ['#4d6359', '#167a52', '#1766b5', '#6e32b8', '#c45b0e', '#c22346', '#a66b07'][q.tier] ?? '#1d352a';
                      return `
                        <div class="codex-sword-card" style="opacity:${found ? 1 : 0.58};">
                          <div class="sword-preview-badge">
                            ${renderSwordMiniatureSvg(q.tier, 'standard')}
                          </div>
                          <div style="flex:1; min-width:0;">
                            <div class="row-between">
                              <span style="font-weight:800; font-size:13px; color:${paperQualityInk};">${q.name}</span>
                              <span style="font-size:11px; color:var(--ink-muted);">战力 ${q.powerValue} · 攻 ${q.atkMult}x</span>
                            </div>
                            <div style="font-size:11px; color:var(--ink-sub); margin-top:2px;">${found ? `已收录 · 耐久 ${q.durabilityMult}x` : '未收录'}</div>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                  <div class="section-heading" style="color:var(--jade);">七大神兵 · 刀剑双绝</div>
                  <div class="item-list">
                    ${SWORD_TYPE_LIST.map((el) => {
                      const found = save.discoveredElements.includes(el.id);
                      const paperElInk: Record<string, string> = {
                        standard: '#225e4a',
                        saber: '#a8640d',
                        thunder: '#1c63b8',
                        ice: '#0f788f',
                        fire: '#c44516',
                        vampire: '#b31f53',
                        heavy: '#8c520a',
                      };
                      return `
                        <div class="codex-sword-card" style="opacity:${found ? 1 : 0.6};">
                          <div class="sword-preview-badge">
                            ${renderSwordMiniatureSvg(3, el.id)}
                          </div>
                          <div style="flex:1; min-width:0;">
                            <div class="row-between">
                              <span style="font-weight:800; font-size:13px; color:${paperElInk[el.id] ?? '#1d352a'};">${el.name}</span>
                              <span style="font-size:11px; color:var(--gold-ink); font-weight:700;">${el.traitTitle}</span>
                            </div>
                            <div style="font-size:11px; color:var(--ink-sub); margin-top:3px; line-height:1.38;">${el.traitDesc}</div>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                `;
                    })()
                  : this.codexTab === 'records'
                    ? (() => {
                        const dailyState = saveManager.getDailyState();
                        const todayBounties = getDailyBountiesForDate(dailyState.dateKey);
                        const allDailyDone = todayBounties.every(
                          (b) => (dailyState.progress[b.id] ?? 0) >= b.target
                        );
                        const claimableCount = countClaimableDailyRewards(dailyState);
                        const rankEval = evaluateRank({
                          bestPower: Math.max(save.records.survival.bestPower, save.records.endless.bestPower),
                          totalWins: save.records.survival.wins + save.records.endless.wins,
                          totalKills: save.totalKills,
                        });
                        return `
                  <div class="rank-ladder-card">
                    <div class="row-between">
                      <div style="display:flex; align-items:center; gap:9px;">
                        <div class="rank-emblem-orb" style="background:${rankEval.tier.bgGradient};">${rankEval.tier.emblem}</div>
                        <div>
                          <div style="font-size:14px; font-weight:900; color:${rankEval.tier.color};">${rankEval.tier.name}</div>
                          <div style="font-size:10.5px; color:var(--ink-sub); margin-top:1px;">
                            剑道积分 ${rankEval.score}${rankEval.nextTier ? ` · 距「${rankEval.nextTier.name}」差 ${rankEval.pointsToNext} 分` : ' · 已登绝巅！'}
                          </div>
                        </div>
                      </div>
                      <span class="tier-mini-badge" style="background:${rankEval.tier.bgGradient}; font-size:11px; padding:3px 8px;">${rankEval.progressPct}%</span>
                    </div>
                    <div class="daily-prog-track" style="margin-top:8px;">
                      <div class="daily-prog-fill" style="width:${rankEval.progressPct}%; background:${rankEval.tier.bgGradient};"></div>
                    </div>
                  </div>
                  <div class="daily-bounty-box" style="margin-top:10px;">
                    <div class="row-between" style="margin-bottom:8px;">
                      <div>
                        <strong style="font-size:13px; color:var(--ink-main);">📜 每日仙令 · 悬赏任务</strong>
                        <div style="font-size:10px; color:var(--ink-sub); margin-top:1px;">每日零点刷新，全部完成领额外全勤宝箱</div>
                      </div>
                      ${
                        claimableCount >= 2
                          ? `<button class="mini-btn" style="padding:5px 9px; font-size:10.5px;" data-action="claim-all-bounties">一键全领 (${claimableCount})</button>`
                          : dailyState.bonusClaimed
                            ? `<span style="font-size:10.5px; color:var(--jade); font-weight:800;">全勤已领 ✓</span>`
                            : `<button class="mini-btn" style="padding:5px 9px; font-size:10.5px;" data-action="claim-daily-bonus" ${allDailyDone ? '' : 'disabled'}>全勤 +${DAILY_ALL_CLEAR_BONUS}石</button>`
                      }
                    </div>
                    <div class="daily-bounty-list">
                      ${todayBounties
                        .map((b) => {
                          const cur = Math.min(b.target, dailyState.progress[b.id] ?? 0);
                          const done = cur >= b.target;
                          const claimed = dailyState.claimedIds.includes(b.id);
                          const pct = Math.round((cur / Math.max(1, b.target)) * 100);
                          return `
                            <div class="daily-bounty-row ${done && !claimed ? 'ready' : ''}">
                              <div style="flex:1; min-width:0;">
                                <div class="row-between">
                                  <strong style="font-size:12px; color:var(--ink-main);">${b.title}</strong>
                                  <span style="font-size:10px; color:var(--ink-sub); font-weight:700;">${cur}/${b.target}</span>
                                </div>
                                <div style="font-size:10.5px; color:var(--ink-sub); margin-top:2px;">${b.desc}</div>
                                <div class="daily-prog-track"><div class="daily-prog-fill" style="width:${pct}%;"></div></div>
                              </div>
                              ${
                                claimed
                                  ? `<span style="font-size:10.5px; color:var(--jade); font-weight:800; flex-shrink:0;">已领 ✓</span>`
                                  : `<button class="mini-btn ${done ? '' : 'secondary'}" style="padding:5px 9px; font-size:10.5px; flex-shrink:0;" data-action="claim-bounty" data-id="${b.id}" ${done ? '' : 'disabled'}>+${b.rewardStones}石</button>`
                              }
                            </div>
                          `;
                        })
                        .join('')}
                    </div>
                  </div>
                  <div class="stat-grid-2" style="margin-top:10px;">
                    <div class="stat-box">
                      <div class="label">八荒演武 · 夺冠 / 巅峰</div>
                      <div class="val" style="font-size:15px;">${save.records.survival.wins} 冠 / ${save.records.survival.bestPower}</div>
                    </div>
                    <div class="stat-box">
                      <div class="label">无尽剑海 · 巅峰 / 斩杀</div>
                      <div class="val" style="font-size:15px;">${save.records.endless.bestPower} / ${save.records.endless.bestKills}</div>
                    </div>
                    <div class="stat-box">
                      <div class="label">累计斩杀剑修</div>
                      <div class="val">${save.totalKills}</div>
                    </div>
                    <div class="stat-box">
                      <div class="label">累计吞噬飞剑</div>
                      <div class="val">${save.totalSwordsDevoured}</div>
                    </div>
                  </div>
                  <div class="section-heading">仙途成就 (${save.unlockedAchievements.length}/${ACHIEVEMENTS.length})</div>
                  <div class="item-list">
                    ${ACHIEVEMENTS.map((a) => {
                      const done = save.unlockedAchievements.includes(a.id);
                      return `
                        <div class="panel-item" style="border-color:${done ? 'var(--border-gold)' : 'rgba(182,152,98,0.28)'}; opacity:${done ? 1 : 0.68};">
                          <div class="row-between">
                            <span style="display:inline-flex; align-items:center; gap:6px; font-weight:800; font-size:13px; color:${done ? 'var(--gold-ink)' : 'var(--ink-main)'};">
                              <span class="svg-ico" style="width:15px;height:15px;color:${done ? 'var(--jade)' : 'var(--ink-muted)'};">${done ? ICONS.check : ICONS.lock}</span>
                              ${a.name}
                            </span>
                            <span style="font-size:11px; color:var(--jade); font-weight:800;">+${a.rewardStones} 灵石</span>
                          </div>
                          <div style="font-size:11px; color:var(--ink-sub); margin-top:4px;">${a.desc}</div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                `;
                      })()
                    : this.buildGlobalBoardHtml()
              }
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'settings' || this.modal === 'pause') {
      const save = saveManager.get();
      const s = save.settings;
      const cloud = save.cloud;
      const isPause = this.modal === 'pause';
      const gfxLabels: Record<GraphicsQuality, string> = {
        auto: '自动适配',
        high: '极致',
        medium: '流畅',
        low: '省电',
      };
      const syncBusy = cloudSaveService.isSyncing();
      const syncStatusText = syncBusy
        ? '同步中…'
        : cloud.lastSyncedAt
          ? `已同步 ${new Date(cloud.lastSyncedAt).toTimeString().slice(0, 5)}`
          : '仅本地存档';

      const safeAlias = cloud.alias ? escapeHtml(cloud.alias) : '';
      const safeBindDraft = escapeHtml(this.cloudDraft.bindAlias || cloud.alias || '');
      const safeRestoreDraft = escapeHtml(this.cloudDraft.restoreCode);
      const safeLoginDraft = escapeHtml(this.cloudDraft.loginAlias);
      const safeFeedback = this.cloudFeedback ? escapeHtml(this.cloudFeedback.text) : '';

      const cloudSectionHtml = isPause
        ? ''
        : `
          <div class="cloud-card">
            <div class="cloud-head">
              <span class="cloud-title">
                云端存档
                ${safeAlias ? `<span class="cloud-alias-badge">${safeAlias}</span>` : ''}
              </span>
              <span class="cloud-status ${cloud.lastSyncedAt ? 'synced' : ''}">${syncStatusText}</span>
            </div>

            <div class="cloud-code-row">
              <div class="cloud-code-box">${escapeHtml(cloud.syncCode)}</div>
              <button class="mini-btn secondary" style="padding:7px 10px;" data-action="cloud-copy">复制</button>
              <button class="mini-btn" style="padding:7px 11px;" data-action="cloud-sync" ${syncBusy ? 'disabled' : ''}>同步</button>
            </div>

            <div class="cloud-subtabs">
              <button class="cloud-subtab ${this.cloudTab === 'restore' ? 'active' : ''}" data-action="cloud-tab" data-tab="restore">换机找回</button>
              <button class="cloud-subtab ${this.cloudTab === 'bind' ? 'active' : ''}" data-action="cloud-tab" data-tab="bind">${safeAlias ? '修改道号' : '绑定道号'}</button>
            </div>

            ${
              this.cloudTab === 'restore'
                ? `
                  <div class="cloud-form-row">
                    <input id="cloud-restore-code" class="cloud-input" type="text" placeholder="输入仙缘码（如 JT-XXXX-XXXX）" maxlength="16" value="${safeRestoreDraft}" />
                    <button class="mini-btn secondary" style="padding:7px 12px;" data-action="cloud-restore-code" ${syncBusy ? 'disabled' : ''}>恢复</button>
                  </div>
                  <div class="cloud-divider">或使用已绑定的道号与口令找回</div>
                  <div class="cloud-form-grid">
                    <input id="cloud-login-alias" class="cloud-input" type="text" placeholder="道号" maxlength="12" value="${safeLoginDraft}" />
                    <input id="cloud-login-pass" class="cloud-input" type="password" placeholder="口令" maxlength="24" />
                  </div>
                  <button class="mini-btn secondary" style="width:100%;" data-action="cloud-login" ${syncBusy ? 'disabled' : ''}>道号找回存档</button>
                `
                : `
                  <div class="cloud-form-grid">
                    <input id="cloud-bind-alias" class="cloud-input" type="text" placeholder="道号（2~12字）" maxlength="12" value="${safeBindDraft}" />
                    <input id="cloud-bind-pass" class="cloud-input" type="password" placeholder="口令（4位以上）" maxlength="24" />
                  </div>
                  <button class="mini-btn" style="width:100%;" data-action="cloud-bind" ${syncBusy ? 'disabled' : ''}>绑定道号并上传</button>
                `
            }

            ${
              this.cloudFeedback
                ? `<div class="cloud-msg ${this.cloudFeedback.ok ? 'ok' : 'err'}">${safeFeedback}</div>`
                : ''
            }
          </div>
        `;

      const pauseKitHtml = isPause
        ? (() => {
            const curHero = getCharacterById(save.selectedCharacterId);
            const syns = this.latestHud?.activeSynergies ?? [];
            const relics = this.latestHud?.ownedRelics ?? [];
            const beasts = this.latestHud?.squadBeasts ?? [];
            const qBreak = this.latestHud?.qualityBreakdown ?? [];
            const mStats = this.latestHud?.matchStats;
            const eqArts = save.equippedArtifacts
              .map((aid) => ({ cfg: ARTIFACTS[aid], lv: save.artifacts[aid] ?? 0 }))
              .filter((x) => x.lv > 0);
            const qStrip = QUALITIES.map((q) => {
              const cnt = qBreak[q.tier] ?? 0;
              if (cnt <= 0) return '';
              return `<span class="pause-q-pill" style="border-color:${q.colorHex};">${q.name[0]}×${cnt}</span>`;
            })
              .filter(Boolean)
              .join('');
            return `
              <div class="pause-kit-card">
                <div class="row-between" style="margin-bottom:6px;">
                  <strong style="font-size:13px; color:var(--ink-main);">${curHero.name} · 技能与流派</strong>
                  <span style="font-size:10px; color:var(--jade); font-weight:800;">${curHero.roleTag}</span>
                </div>
                ${qStrip ? `<div class="pause-quality-strip">${qStrip}</div>` : ''}
                ${
                  mStats && (mStats.perfectDodges > 0 || mStats.critHits > 0 || mStats.maxStreak >= 2)
                    ? `<div class="pause-kit-syns" style="margin-top:4px; margin-bottom:4px;">本局操作：${
                        mStats.perfectDodges > 0 ? `⚡完美闪避×${mStats.perfectDodges} ` : ''
                      }${mStats.critHits > 0 ? `💥暴击×${mStats.critHits} ` : ''}${
                        mStats.maxStreak >= 2 ? `🔥最高连斩×${mStats.maxStreak}` : ''
                      }</div>`
                    : ''
                }
                <div class="pause-kit-line"><span>被动</span>${curHero.passiveTitle}：${curHero.passiveDesc}</div>
                <div class="pause-kit-line"><span>大招</span><strong>${curHero.ultimateName}</strong>：${curHero.ultimateDesc}</div>
                <div class="pause-kit-line"><span>护盾</span><strong>${curHero.shieldName}</strong>：获得 45% 最大生命护盾条并震退近敌${curHero.signatureId === 'frost_nova' ? '，附带寒霜减速 2.6秒' : curHero.signatureId === 'taiji_mirror' ? '，期间反伤 65%' : ''}</div>
                <div class="pause-kit-line"><span>位移</span><strong>${curHero.dashName}</strong>：极速突进拉开身位${curHero.signatureId === 'thunder_blink' ? '，并劈出 3 道链雷' : ''}</div>
                <div class="pause-kit-line"><span>阵型</span><strong>收剑/放剑</strong>：收剑减伤 24% 转速+35%；放剑广域扫荡</div>
                ${
                  eqArts.length > 0
                    ? `<div class="pause-kit-syns">本命法宝：${eqArts
                        .map((x) => `<strong style="color:#9e5a00;">🔮${x.cfg.name}Lv.${x.lv}</strong>(${getArtifactEffectSummary(x.cfg.id, x.lv)})`)
                        .join(' · ')}</div>`
                    : ''
                }
                ${
                  beasts.length > 0
                    ? `<div class="pause-kit-syns">随行灵兽：${beasts
                        .map((b) => `<strong style="color:var(--jade);">🐾${b.shiny ? '★' : ''}${b.name}</strong>`)
                        .join('、')}</div>`
                    : ''
                }
                ${
                  relics.length > 0
                    ? `<div class="pause-kit-syns">本命遗物：${relics
                        .map((rel) => `<strong style="color:#9e4200;">${rel.name}</strong>(${rel.desc})`)
                        .join(' · ')}</div>`
                    : ''
                }
                ${
                  syns.length > 0
                    ? `<div class="pause-kit-syns">已激活羁绊：${syns
                        .map((x) =>
                          x.awakened
                            ? `<strong style="color:${x.color};">✨${x.awakenedName}(${x.awakenedDesc})</strong>`
                            : `<strong style="color:${x.color};">${x.name}(${x.desc})</strong>`
                        )
                        .join('、')}</div>`
                    : ''
                }
              </div>
            `;
          })()
        : '';

      const inner = `
        <div class="panel-header">
          <h2 class="panel-title">${isPause ? '战局暂停' : '仙府设置'}</h2>
          <button class="close-btn" data-action="${isPause ? 'resume-battle' : 'close-modal'}" aria-label="关闭"><span class="svg-ico" style="width:16px;height:16px;">${ICONS.close}</span></button>
        </div>

        <div class="sheet-scroll">
          ${pauseKitHtml}
          <div class="setting-row">
            <span>背景音乐</span>
            <button class="ui-switch ${s.musicEnabled ? 'on' : ''}" data-action="toggle-music" role="switch" aria-checked="${s.musicEnabled}"><span class="ui-switch-knob"></span></button>
          </div>
          <div class="setting-row">
            <span>战斗音效</span>
            <button class="ui-switch ${s.soundEnabled ? 'on' : ''}" data-action="toggle-sound" role="switch" aria-checked="${s.soundEnabled}"><span class="ui-switch-knob"></span></button>
          </div>
          <div class="setting-row">
            <span>中文配音</span>
            <button class="ui-switch ${s.voiceEnabled ? 'on' : ''}" data-action="toggle-voice" role="switch" aria-checked="${s.voiceEnabled}"><span class="ui-switch-knob"></span></button>
          </div>
          <div class="setting-row">
            <span>震动反馈</span>
            <button class="ui-switch ${s.vibration ? 'on' : ''}" data-action="toggle-vibration" role="switch" aria-checked="${s.vibration}"><span class="ui-switch-knob"></span></button>
          </div>
          <div class="setting-row">
            <span>画质</span>
            <button class="toggle-chip on" data-action="cycle-graphics">${gfxLabels[s.graphics]}</button>
          </div>
          <div class="setting-row">
            <span>摇杆</span>
            <button class="toggle-chip on" data-action="toggle-joystick">${s.joystickMode === 'floating' ? '浮动' : '固定'}</button>
          </div>
          <div class="setting-row" style="border-bottom:none;">
            <span>伤害数字</span>
            <button class="ui-switch ${s.showDamageNumbers ? 'on' : ''}" data-action="toggle-dmg" role="switch" aria-checked="${s.showDamageNumbers}"><span class="ui-switch-knob"></span></button>
          </div>
          ${cloudSectionHtml}
        </div>

        ${
          isPause
            ? `
            <div style="display:flex; flex-direction:column; gap:10px; margin-top:14px;">
              <button class="primary-cta full" style="height:46px; font-size:17px;" data-action="resume-battle">继续战斗</button>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                <button class="mini-btn secondary" style="padding:11px;" data-action="start-battle">重新开局</button>
                <button class="mini-btn danger" style="padding:11px;" data-action="quit-to-home">退出</button>
              </div>
            </div>
          `
            : ''
        }
      `;

      if (isPause) {
        return `<div class="modal-backdrop"><div class="modal-card">${inner}</div></div>`;
      }
      return `<div class="sheet-backdrop" data-action="close-modal"><div class="sheet-panel" data-stop-prop="1"><div class="sheet-handle"></div>${inner}</div></div>`;
    }

    return '';
  }

  private attachListeners(): void {
    // Prevent clicks inside bottom sheet content from triggering backdrop close
    this.root.querySelectorAll<HTMLElement>('[data-stop-prop]').forEach((el) => {
      el.addEventListener('click', (e) => e.stopPropagation());
    });

    // Instant pointerdown response for battle active skill buttons on mobile touch
    const skillActions: Record<string, () => void> = {
      'skill-dash': () => gameBridge.emit('skillDash'),
      'skill-burst': () => gameBridge.emit('skillBurst'),
      'skill-shield': () => gameBridge.emit('skillShield'),
      'toggle-stance': () => gameBridge.emit('toggleStance'),
    };

    this.root.querySelectorAll<HTMLElement>('[data-action]').forEach((el) => {
      const action = el.dataset.action;
      if (!action) return;

      if (action in skillActions) {
        el.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.unlock();
          skillActions[action]();
        });
        return;
      }

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        soundEngine.unlock();

        switch (action) {
          case 'start-battle':
            this.startBattle();
            break;
          case 'select-mode': {
            const mode = el.dataset.mode as GameModeId;
            if (mode) {
              soundEngine.playUiClick();
              saveManager.selectMode(mode);
              this.render();
            }
            break;
          }
          case 'select-difficulty': {
            const diff = el.dataset.diff as DifficultyId;
            if (diff) {
              soundEngine.playUiClick();
              saveManager.selectDifficulty(diff);
              this.render();
            }
            break;
          }
          case 'open-characters':
            soundEngine.playUiClick();
            this.previewCharId = saveManager.get().selectedCharacterId;
            this.modal = 'characters';
            this.render();
            break;
          case 'open-upgrades':
            soundEngine.playUiClick();
            this.modal = 'upgrades';
            this.render();
            break;
          case 'open-codex-swords':
            soundEngine.playUiClick();
            this.codexTab = 'swords';
            this.modal = 'codex';
            this.render();
            break;
          case 'open-codex-records':
            soundEngine.playUiClick();
            this.codexTab = 'records';
            this.modal = 'codex';
            this.render();
            break;
          case 'open-settings':
            soundEngine.playUiClick();
            this.cloudFeedback = null;
            this.modal = 'settings';
            this.render();
            break;
          case 'cloud-tab':
            soundEngine.playUiClick();
            this.cloudTab = el.dataset.tab === 'bind' ? 'bind' : 'restore';
            this.cloudFeedback = null;
            this.render();
            break;
          case 'cloud-copy': {
            soundEngine.playUiClick();
            const code = saveManager.get().cloud.syncCode;
            if (navigator.clipboard?.writeText) {
              void navigator.clipboard.writeText(code).then(
                () => {
                  this.cloudFeedback = { ok: true, text: `已复制仙缘码：${code}` };
                  this.render();
                },
                () => {
                  this.cloudFeedback = { ok: true, text: `请手动长按复制：${code}` };
                  this.render();
                }
              );
            } else {
              this.cloudFeedback = { ok: true, text: `请手动长按复制：${code}` };
              this.render();
            }
            break;
          }
          case 'cloud-sync':
            soundEngine.playUiClick();
            void cloudSaveService.syncUp(false).then((res) => {
              this.cloudFeedback = { ok: res.ok, text: res.message };
              this.render();
            });
            break;
          case 'cloud-restore-code': {
            soundEngine.playUiClick();
            const codeInput = this.root.querySelector<HTMLInputElement>('#cloud-restore-code');
            const val = codeInput?.value ?? '';
            this.cloudDraft.restoreCode = val;
            void cloudSaveService.restoreByCode(val).then((res) => {
              this.cloudFeedback = { ok: res.ok, text: res.message };
              if (res.ok) {
                this.cloudDraft.restoreCode = '';
                soundEngine.playSynthesis();
              }
              this.render();
            });
            break;
          }
          case 'cloud-bind': {
            soundEngine.playUiClick();
            const aliasInput = this.root.querySelector<HTMLInputElement>('#cloud-bind-alias');
            const passInput = this.root.querySelector<HTMLInputElement>('#cloud-bind-pass');
            const aliasVal = aliasInput?.value ?? '';
            this.cloudDraft.bindAlias = aliasVal;
            void cloudSaveService.bindAlias(aliasVal, passInput?.value ?? '').then((res) => {
              this.cloudFeedback = { ok: res.ok, text: res.message };
              if (res.ok) {
                this.cloudDraft.bindAlias = '';
                soundEngine.playSynthesis();
              }
              this.render();
            });
            break;
          }
          case 'cloud-login': {
            soundEngine.playUiClick();
            const aliasInput = this.root.querySelector<HTMLInputElement>('#cloud-login-alias');
            const passInput = this.root.querySelector<HTMLInputElement>('#cloud-login-pass');
            const aliasVal = aliasInput?.value ?? '';
            this.cloudDraft.loginAlias = aliasVal;
            void cloudSaveService.loginByAlias(aliasVal, passInput?.value ?? '').then((res) => {
              this.cloudFeedback = { ok: res.ok, text: res.message };
              if (res.ok) {
                this.cloudDraft.loginAlias = '';
                soundEngine.playSynthesis();
              }
              this.render();
            });
            break;
          }
          case 'close-modal':
            soundEngine.playUiClick();
            this.lastHatchNotice = null;
            if (this.modal === 'characters') {
              const equipped = saveManager.get().selectedCharacterId;
              this.previewCharId = equipped;
              gameBridge.emit('previewCharacter', equipped);
            }
            this.modal = 'none';
            this.render();
            break;
          case 'codex-tab': {
            soundEngine.playUiClick();
            const tab = el.dataset.tab;
            this.codexTab = tab === 'records' ? 'records' : tab === 'global' ? 'global' : 'swords';
            if (this.codexTab === 'global') {
              this.loadGlobalLeaderboard();
            } else {
              this.render();
            }
            break;
          }
          case 'global-refresh':
            soundEngine.playUiClick();
            this.loadGlobalLeaderboard();
            break;
          case 'global-sync-now':
            soundEngine.playUiClick();
            this.globalBoardLoading = true;
            this.render();
            void cloudSaveService.syncUp(false).then(() => {
              this.loadGlobalLeaderboard();
            });
            break;
          case 'global-open-bind':
            soundEngine.playUiClick();
            this.cloudTab = 'bind';
            this.cloudFeedback = null;
            this.modal = 'settings';
            this.render();
            break;
          case 'copy-report': {
            soundEngine.playUiClick();
            const r = this.latestSummary;
            if (r) {
              const appraisal = this.getMatchAppraisal(r);
              const modeName = GAME_MODES[r.mode].name;
              const text = `【剑吞八荒·${modeName}】获评「${appraisal}」｜巅峰战力 ${r.peakPower} · ${r.realmName} · ${r.kills}斩/${r.swordsDevoured}兵 · 存活 ${this.formatTime(r.survivalSec)}！`;
              if (navigator.clipboard?.writeText) {
                void navigator.clipboard.writeText(text).finally(() => {
                  this.reportCopied = true;
                  this.render();
                });
              } else {
                this.reportCopied = true;
                this.render();
              }
            }
            break;
          }
          case 'preview-char':
            soundEngine.playUiClick();
            if (el.dataset.id) {
              this.previewCharId = el.dataset.id;
              gameBridge.emit('previewCharacter', el.dataset.id);
              soundEngine.playVoice(getHeroVoiceId(el.dataset.id), 4, 0);
              this.render();
            }
            break;
          case 'select-char':
            soundEngine.playUiClick();
            if (el.dataset.id) {
              this.previewCharId = el.dataset.id;
              saveManager.selectCharacter(el.dataset.id);
              gameBridge.emit('previewCharacter', el.dataset.id);
              soundEngine.playVoice(getHeroVoiceId(el.dataset.id), 4, 0);
              void cloudSaveService.syncUp(true);
            }
            this.render();
            break;
          case 'unlock-char': {
            const ch = CHARACTERS.find((c) => c.id === el.dataset.id);
            if (ch && saveManager.unlockCharacter(ch.id, ch.cost)) {
              this.previewCharId = ch.id;
              soundEngine.playBreakthrough();
              gameBridge.emit('previewCharacter', ch.id);
              soundEngine.playVoice(getHeroVoiceId(ch.id), 4, 0);
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'ascend-char': {
            const cid = el.dataset.id;
            if (cid && saveManager.ascendCharacter(cid)) {
              soundEngine.playBreakthrough();
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'buy-upgrade': {
            const id = el.dataset.id as Parameters<typeof saveManager.buyMetaUpgrade>[0];
            if (id && saveManager.buyMetaUpgrade(id)) {
              this.lastUpgradedId = id;
              window.setTimeout(() => {
                if (this.lastUpgradedId === id) {
                  this.lastUpgradedId = null;
                }
              }, 560);
              soundEngine.playSynthesis();
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'pause-battle':
            soundEngine.playUiClick();
            gameBridge.emit('setPaused', true);
            break;
          case 'open-leaderboard':
            soundEngine.playUiClick();
            if (this.screen === 'battle' && this.modal === 'none') {
              this.modal = 'leaderboard';
              gameBridge.emit('setPaused', true);
              this.render();
            }
            break;
          case 'close-leaderboard':
            soundEngine.playUiClick();
            this.modal = 'none';
            gameBridge.emit('setPaused', false);
            this.render();
            break;
          case 'resume-battle':
            soundEngine.playUiClick();
            this.modal = 'none';
            gameBridge.emit('setPaused', false);
            this.render();
            break;
          case 'quit-to-home':
          case 'return-home':
            soundEngine.playUiClick();
            this.clearFtueHint();
            gameBridge.emit('quitMatch');
            this.latestMerchant = null;
            this.latestBreakthrough = null;
            this.screen = 'home';
            this.modal = 'none';
            this.render();
            break;
          case 'pick-talent':
            if (el.dataset.id) {
              this.modal = 'none';
              this.latestBreakthrough = null;
              this.render();
              gameBridge.emit('selectTalent', el.dataset.id);
            }
            break;
          case 'reroll-breakthrough':
            soundEngine.playUiClick();
            gameBridge.emit('rerollBreakthrough');
            break;
          case 'merchant-buy':
            if (el.dataset.id) {
              soundEngine.playUiClick();
              gameBridge.emit('merchantBuy', el.dataset.id);
            }
            break;
          case 'merchant-reroll':
            soundEngine.playUiClick();
            gameBridge.emit('merchantReroll');
            break;
          case 'merchant-close':
            soundEngine.playUiClick();
            this.modal = 'none';
            this.latestMerchant = null;
            this.render();
            gameBridge.emit('merchantClose');
            break;
          case 'cave-tab':
            soundEngine.playUiClick();
            this.caveTab =
              el.dataset.tab === 'meta' ? 'meta' : el.dataset.tab === 'artifacts' ? 'artifacts' : 'beasts';
            this.render();
            break;
          case 'hatch-beast': {
            const res = saveManager.hatchBeastEgg();
            if (res.ok && res.id) {
              const cfg = BEASTS[res.id];
              soundEngine.playBreakthrough();
              const extra = res.refundedStones
                ? `已满星 · 返还 ${res.refundedStones} 灵石！`
                : res.isNew
                  ? '新灵兽解锁并入驻洞府！'
                  : res.starsUp
                    ? `升星至 ${res.beast?.stars ?? 1}★！`
                    : `灵契 +1（当前 ${res.beast?.stars ?? 1}★）`;
              const achBonus =
                res.newAchievements && res.newAchievements.length > 0
                  ? ` · 达成成就「${res.newAchievements.map((a) => a.name).join('、')}」`
                  : '';
              this.lastHatchNotice = {
                id: res.id,
                shiny: Boolean(res.shiny),
                text: `🎉 孵出 ${res.shiny ? '★闪光 ' : ''}${cfg.name}！${extra}${achBonus}`,
              };
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'upgrade-station': {
            const st = el.dataset.station as WorkStationId | undefined;
            if (st && saveManager.upgradeWorkStation(st)) {
              soundEngine.playSynthesis();
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'starup-beast': {
            const bid = el.dataset.id as BeastId | undefined;
            if (bid && saveManager.starUpBeastWithStones(bid)) {
              soundEngine.playBreakthrough();
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'upgrade-artifact': {
            const aid = el.dataset.id as ArtifactId | undefined;
            if (aid) {
              const res = saveManager.upgradeArtifact(aid);
              if (res.ok) {
                soundEngine.playBreakthrough();
                void cloudSaveService.syncUp(true);
                this.render();
              }
            }
            break;
          }
          case 'equip-artifact': {
            const aid = el.dataset.id as ArtifactId | undefined;
            if (aid && saveManager.toggleEquipArtifact(aid)) {
              soundEngine.playUiClick();
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'harvest-beasts': {
            const gained = saveManager.harvestWorkforceStones();
            if (gained > 0) {
              soundEngine.playSynthesis();
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'deploy-beast': {
            const bid = el.dataset.id as BeastId | undefined;
            if (bid) {
              soundEngine.playUiClick();
              const cur = saveManager.get().deployedBeastId;
              saveManager.deployBeast(cur === bid ? null : bid);
              gameBridge.emit('refreshLobby');
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'claim-bounty': {
            const bid = el.dataset.id;
            if (bid && saveManager.claimDailyBounty(bid) > 0) {
              soundEngine.playSynthesis();
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'claim-daily-bonus': {
            if (saveManager.claimDailyAllClearBonus() > 0) {
              soundEngine.playBreakthrough();
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'claim-all-bounties': {
            if (saveManager.claimAllDailyBounties() > 0) {
              soundEngine.playBreakthrough();
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'claim-codex': {
            const cid = el.dataset.id;
            if (cid && saveManager.claimCodexMilestone(cid) > 0) {
              soundEngine.playBreakthrough();
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'result-shortcut': {
            soundEngine.playUiClick();
            this.clearFtueHint();
            gameBridge.emit('quitMatch');
            this.latestMerchant = null;
            this.latestBreakthrough = null;
            this.screen = 'home';
            const tgt = el.dataset.target;
            if (tgt === 'daily') {
              this.codexTab = 'records';
              this.modal = 'codex';
            } else if (tgt === 'codex') {
              this.codexTab = 'swords';
              this.modal = 'codex';
            } else if (tgt === 'hero') {
              if (el.dataset.id) {
                this.previewCharId = el.dataset.id;
                gameBridge.emit('previewCharacter', el.dataset.id);
              }
              this.modal = 'characters';
            } else if (tgt === 'artifact') {
              this.caveTab = 'artifacts';
              this.modal = 'upgrades';
            } else {
              this.caveTab = 'beasts';
              this.modal = 'upgrades';
            }
            this.render();
            break;
          }
          case 'work-beast': {
            const bid = el.dataset.id as BeastId | undefined;
            if (bid) {
              soundEngine.playUiClick();
              const stMap = saveManager.get().workStations;
              const existingStation = WORK_STATIONS.find((s) => stMap[s.id] === bid)?.id;
              if (existingStation) {
                saveManager.assignWorkStation(existingStation, null);
              } else {
                const emptySt = WORK_STATIONS.find((s) => !stMap[s.id])?.id ?? 'mine';
                saveManager.assignWorkStation(emptySt, bid);
              }
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'unassign-station': {
            const st = el.dataset.station as WorkStationId | undefined;
            if (st) {
              soundEngine.playUiClick();
              saveManager.assignWorkStation(st, null);
              void cloudSaveService.syncUp(true);
              this.render();
            }
            break;
          }
          case 'toggle-quick-audio': {
            const s = saveManager.get().settings;
            const turnOn = !(s.musicEnabled || s.soundEnabled || s.voiceEnabled);
            saveManager.updateSettings({
              musicEnabled: turnOn,
              soundEnabled: turnOn,
              voiceEnabled: turnOn,
            });
            soundEngine.syncMixerGains();
            if (turnOn) soundEngine.playUiClick();
            this.render();
            break;
          }
          case 'toggle-music': {
            const s = saveManager.get().settings;
            saveManager.updateSettings({ musicEnabled: !s.musicEnabled });
            soundEngine.syncMixerGains();
            soundEngine.playUiClick();
            this.render();
            break;
          }
          case 'toggle-sound': {
            const s = saveManager.get().settings;
            saveManager.updateSettings({ soundEnabled: !s.soundEnabled });
            soundEngine.syncMixerGains();
            soundEngine.playUiClick();
            this.render();
            break;
          }
          case 'toggle-voice': {
            const s = saveManager.get().settings;
            saveManager.updateSettings({ voiceEnabled: !s.voiceEnabled });
            soundEngine.syncMixerGains();
            soundEngine.playUiClick();
            this.render();
            break;
          }
          case 'toggle-vibration': {
            const s = saveManager.get().settings;
            saveManager.updateSettings({ vibration: !s.vibration });
            soundEngine.playUiClick();
            this.render();
            break;
          }
          case 'cycle-graphics': {
            const order: GraphicsQuality[] = ['auto', 'high', 'medium', 'low'];
            const cur = saveManager.get().settings.graphics;
            const next = order[(order.indexOf(cur) + 1) % order.length];
            saveManager.updateSettings({ graphics: next });
            soundEngine.playUiClick();
            this.render();
            break;
          }
          case 'toggle-joystick': {
            const cur = saveManager.get().settings.joystickMode;
            saveManager.updateSettings({ joystickMode: cur === 'floating' ? 'fixed' : 'floating' });
            soundEngine.playUiClick();
            this.render();
            break;
          }
          case 'toggle-minimap':
            soundEngine.playUiClick();
            this.minimapCollapsed = !this.minimapCollapsed;
            this.render();
            break;
          case 'toggle-dmg': {
            const cur = saveManager.get().settings.showDamageNumbers;
            saveManager.updateSettings({ showDamageNumbers: !cur });
            soundEngine.playUiClick();
            this.render();
            break;
          }
        }
      });
    });

    if (this.screen === 'battle') {
      const q = <T extends HTMLElement>(id: string) => this.root.querySelector<T>(`#${id}`);
      const realmTag = q('hud-realm');
      if (realmTag) {
        this.hudRefs = {
          avatarWrap: q('hud-avatar-wrap')!,
          realmTag,
          powerVal: q('hud-power')!,
          hpFill: q('hud-hp-fill')!,
          shieldFill: q('hud-shield-fill')!,
          realmFill: q('hud-realm-fill')!,
          swordCount: q('hud-swords')!,
          hpText: q('hud-hp-text')!,
          centerCapsule: q('hud-center-capsule')!,
          aliveText: q('hud-alive')!,
          timerText: q('hud-timer')!,
          rankBox: q('hud-rank')!,
          eventBanner: q('hud-event-banner')!,
          bossBar: q('hud-boss-bar'),
          bossName: q('hud-boss-name'),
          bossFill: q('hud-boss-fill'),
          bossHpText: q('hud-boss-hp-text'),
          dangerOverlay: q('hud-danger')!,
          lowHpOverlay: q('hud-lowhp')!,
          toastStack: q('hud-toasts')!,
          killFeedSlot: q('hud-killfeed'),
          streakSlot: q('hud-killstreak'),
          statusChips: q('hud-status-chips'),
          dashBtn: q<HTMLButtonElement>('btn-dash')!,
          burstBtn: q<HTMLButtonElement>('btn-burst')!,
          shieldBtn: q<HTMLButtonElement>('btn-shield')!,
          stanceBtn: q<HTMLButtonElement>('btn-stance')!,
          stanceGlyph: q('stance-glyph')!,
          stanceLabel: q('stance-label')!,
          dashCd: q('cd-dash')!,
          burstCd: q('cd-burst')!,
          shieldCd: q('cd-shield')!,
          burstAct: q('act-burst'),
          shieldAct: q('act-shield'),
          minimapCanvas: q<HTMLCanvasElement>('hud-minimap-canvas'),
        };
      }
    }
  }

  private patchBattleHud(snap: HudSnapshot): void {
    const r = this.hudRefs;
    if (!r) return;

    const hpRatio = Math.max(0, Math.min(1, snap.hp / Math.max(1, snap.maxHp)));
    const shieldRatio = Math.max(0, Math.min(1, snap.shieldHp / Math.max(1, snap.maxHp)));
    r.avatarWrap.style.borderColor = snap.realmColor;
    r.realmTag.textContent = snap.realmName;
    r.realmTag.style.color = snap.realmColor;
    r.powerVal.textContent = `${snap.power}`;
    r.hpFill.style.width = `${hpRatio * 100}%`;
    r.hpFill.style.background =
      hpRatio <= 0.3
        ? 'linear-gradient(90deg, #e03542, #ff6b72)'
        : hpRatio <= 0.55
          ? 'linear-gradient(90deg, #e89624, #ffd166)'
          : 'linear-gradient(90deg, #33d18d, #79f7be)';
    r.shieldFill.style.width = `${shieldRatio * 100}%`;
    r.realmFill.style.width = `${Math.round(snap.nextRealmProgress * 100)}%`;
    r.swordCount.textContent = `${snap.swordCount}剑 · ${snap.kills}斩`;
    r.hpText.textContent = snap.shieldHp > 0 ? `${snap.hp}+${snap.shieldHp}盾/${snap.maxHp}` : `${snap.hp}/${snap.maxHp}`;

    r.aliveText.textContent =
      snap.mode === 'survival' ? `存 ${snap.aliveCount}/${snap.totalCount}` : `第${snap.rank}名`;
    r.timerText.textContent = this.formatTime(snap.elapsedSec);
    r.centerCapsule.classList.toggle('shrinking', snap.safeZoneShrinking);

    r.dangerOverlay.style.display = snap.inDangerZone ? 'block' : 'none';
    r.lowHpOverlay.style.display = snap.hp > 0 && hpRatio <= 0.3 && !snap.inDangerZone ? 'block' : 'none';

    if (r.statusChips) {
      const chipSig =
        snap.activeSynergies.map((s) => `${s.id}:${s.awakened ? 2 : 1}`).join(',') +
        '|' +
        snap.activeBuffs.map((b) => b.label).join(',') +
        '|' +
        snap.soulCoins +
        '|' +
        snap.squadBeasts.length +
        '|' +
        snap.ownedRelics.map((x) => x.id).join(',');
      if (chipSig !== this.lastChipSignature) {
        this.lastChipSignature = chipSig;
        const synHtml = snap.activeSynergies
          .map((s) => {
            if (s.awakened) {
              return `<span class="hud-mini-chip awakened" style="color:${s.color};">✨${s.awakenedName}</span>`;
            }
            const shortEff = s.desc.split('·')[0].trim();
            return `<span class="hud-mini-chip" style="color:${s.color};">${s.name}·${shortEff}</span>`;
          })
          .join('');
        const buffHtml = snap.activeBuffs
          .map((b) => `<span class="hud-mini-chip" style="color:${b.color};">${b.label}</span>`)
          .join('');
        const metaChips =
          (snap.soulCoins > 0 ? `<span class="hud-mini-chip" style="color:#ffe478;">魂 ${snap.soulCoins}</span>` : '') +
          (snap.squadBeasts.length > 0
            ? `<span class="hud-mini-chip" style="color:#7ef7d4;">灵兽×${snap.squadBeasts.length}</span>`
            : '') +
          snap.ownedRelics
            .map((rel) => `<span class="hud-mini-chip" style="color:${rel.color};">${rel.name}</span>`)
            .join('');
        r.statusChips.innerHTML = buffHtml + synHtml + metaChips;
      }
    }

    const top3 = snap.leaderboard.slice(0, 3);
    const playerIdx = snap.leaderboard.findIndex((e) => e.isPlayer);
    const playerRowExtra =
      playerIdx >= 3
        ? `<div class="rank-row-sep"></div>
           <div class="rank-row me">
             <span>${playerIdx + 1}.${snap.leaderboard[playerIdx].name.slice(0, 4)}</span>
             <span>${snap.leaderboard[playerIdx].power}</span>
           </div>`
        : '';

    r.rankBox.innerHTML =
      top3
        .map(
          (entry, idx) => `
          <div class="rank-row ${entry.isPlayer ? 'me' : ''}">
            <span>${idx + 1}.${entry.name.slice(0, 4)}</span>
            <span>${entry.power}</span>
          </div>
        `
        )
        .join('') +
      playerRowExtra +
      `<div class="hud-rank-footer">总榜 ▸</div>`;

    if (snap.activeEventBanner) {
      r.eventBanner.style.display = 'block';
      r.eventBanner.style.borderColor = snap.activeEventBanner.color;
      r.eventBanner.innerHTML = `
        <div style="font-size:12px; font-weight:800; color:${snap.activeEventBanner.color};">${snap.activeEventBanner.title}</div>
        ${
          snap.activeEventBanner.subtitle
            ? `<div style="font-size:10px; color:var(--text-light-sub); margin-top:1px;">${snap.activeEventBanner.subtitle}</div>`
            : ''
        }
      `;
    } else {
      r.eventBanner.style.display = 'none';
    }

    if (r.bossBar && r.bossName && r.bossFill && r.bossHpText) {
      if (snap.activeBoss) {
        const pct = Math.max(0, Math.min(100, Math.round((snap.activeBoss.hp / Math.max(1, snap.activeBoss.maxHp)) * 100)));
        r.bossBar.style.display = 'block';
        r.bossBar.classList.toggle('vulnerable', snap.activeBoss.vulnerable);
        r.bossName.textContent = snap.activeBoss.vulnerable
          ? `👹 ${snap.activeBoss.name} · [破绽 易伤+35%]`
          : `👹 ${snap.activeBoss.name}`;
        r.bossFill.style.width = `${pct}%`;
        r.bossHpText.textContent = `${snap.activeBoss.hp}/${snap.activeBoss.maxHp}`;
      } else {
        r.bossBar.style.display = 'none';
      }
    }

    this.prevDashCooling = this.patchCooldown(r.dashBtn, r.dashCd, snap.dashCdRatio, snap.dashCdSec, this.prevDashCooling);
    this.prevBurstCooling = this.patchCooldown(r.burstBtn, r.burstCd, snap.burstCdRatio, snap.burstCdSec, this.prevBurstCooling);
    this.prevShieldCooling = this.patchCooldown(r.shieldBtn, r.shieldCd, snap.shieldCdRatio, snap.shieldCdSec, this.prevShieldCooling);

    r.burstBtn.classList.toggle('active-glow', snap.burstActive);
    r.shieldBtn.classList.toggle('active-glow', snap.shieldActive);
    if (r.burstAct) {
      r.burstAct.style.display = snap.burstActive ? 'inline-block' : 'none';
      if (snap.burstActive) r.burstAct.textContent = `${snap.burstRemainSec.toFixed(1)}s`;
    }
    if (r.shieldAct) {
      r.shieldAct.style.display = snap.shieldActive ? 'inline-block' : 'none';
      if (snap.shieldActive) r.shieldAct.textContent = `${snap.shieldRemainSec.toFixed(1)}s`;
    }
    r.stanceBtn.classList.toggle('compact-on', snap.compactMode);
    r.stanceGlyph.textContent = snap.compactMode ? '散' : '聚';
    r.stanceLabel.textContent = snap.compactMode ? '放剑·扫' : '收剑·防';

    if (r.minimapCanvas) {
      this.drawMinimap(r.minimapCanvas, snap);
    }
  }

  private drawMinimap(canvas: HTMLCanvasElement, snap: HudSnapshot): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const mm = snap.minimap;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const drawR = w * 0.45;
    const scale = drawR / Math.max(1, mm.mapRadius);

    ctx.clearRect(0, 0, w, h);
    ctx.save();

    // Circular clip
    ctx.beginPath();
    ctx.arc(cx, cy, drawR + 3, 0, Math.PI * 2);
    ctx.clip();

    // Subtle 4-quadrant biome tint washes (NW Peach, NE Bamboo, SW Stone Crag, SE Maple)
    const biomeWashes: Array<{ a0: number; a1: number; fill: string }> = [
      { a0: Math.PI, a1: Math.PI * 1.5, fill: 'rgba(247, 178, 196, 0.14)' },
      { a0: Math.PI * 1.5, a1: Math.PI * 2, fill: 'rgba(66, 214, 152, 0.12)' },
      { a0: Math.PI * 0.5, a1: Math.PI, fill: 'rgba(148, 178, 186, 0.14)' },
      { a0: 0, a1: Math.PI * 0.5, fill: 'rgba(235, 148, 66, 0.14)' },
    ];
    for (const bw of biomeWashes) {
      ctx.fillStyle = bw.fill;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, drawR + 2, bw.a0, bw.a1);
      ctx.closePath();
      ctx.fill();
    }

    // Subtle compass rings & central martial arts plaza (glows gold when Spirit-Gathering is active!)
    ctx.strokeStyle = 'rgba(245, 206, 107, 0.2)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, drawR * 0.65, 0, Math.PI * 2);
    ctx.stroke();

    const plazaR = Math.max(9, 250 * scale);
    ctx.fillStyle = mm.plazaActive ? 'rgba(255, 224, 102, 0.42)' : 'rgba(235, 224, 194, 0.22)';
    ctx.beginPath();
    ctx.arc(cx, cy, plazaR, 0, Math.PI * 2);
    ctx.fill();
    if (mm.plazaActive) {
      ctx.strokeStyle = '#ffe47a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, plazaR + 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4 Healing Springs (jade water rings)
    for (let i = 0; i < mm.springs.length; i++) {
      const sp = mm.springs[i];
      const sx = cx + sp.x * scale;
      const sy = cy + sp.y * scale;
      ctx.fillStyle = 'rgba(66, 232, 188, 0.38)';
      ctx.strokeStyle = 'rgba(130, 255, 220, 0.85)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 6 Wind Boost Arrays (crisp cyan diamonds when ready, faint dots while cooling)
    for (let i = 0; i < mm.windPads.length; i++) {
      const wp = mm.windPads[i];
      const wx = cx + wp.x * scale;
      const wy = cy + wp.y * scale;
      if (wp.ready) {
        ctx.fillStyle = '#8efcf0';
        ctx.beginPath();
        ctx.moveTo(wx, wy - 3.6);
        ctx.lineTo(wx + 3.6, wy);
        ctx.lineTo(wx, wy + 3.6);
        ctx.lineTo(wx - 3.6, wy);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(142, 252, 240, 0.28)';
        ctx.beginPath();
        ctx.arc(wx, wy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Subtle N/S/E/W compass ticks
    ctx.strokeStyle = 'rgba(245, 206, 107, 0.32)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (drawR - 8), cy + Math.sin(a) * (drawR - 8));
      ctx.lineTo(cx + Math.cos(a) * drawR, cy + Math.sin(a) * drawR);
      ctx.stroke();
    }

    // Shrinking safe zone overlay (Battle Royale mode)
    if (mm.hasShrinkZone) {
      const zx = cx + mm.safeZoneX * scale;
      const zy = cy + mm.safeZoneY * scale;
      const zr = Math.max(4, mm.safeZoneRadius * scale);

      // Tint danger area outside safe zone in translucent crimson
      ctx.save();
      ctx.fillStyle = 'rgba(220, 38, 68, 0.24)';
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.arc(zx, zy, zr, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
      ctx.restore();

      // Current safe zone ring
      ctx.strokeStyle = 'rgba(255, 90, 118, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(zx, zy, zr, 0, Math.PI * 2);
      ctx.stroke();

      // Next target safe zone preview ring when shrinking
      if (mm.targetZoneRadius < mm.safeZoneRadius - 10) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(255, 232, 160, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(zx, zy, Math.max(3, mm.targetZoneRadius * scale), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Rare Tier 4+ dropped weapons on the ground
    for (let i = 0; i < mm.rareSwords.length; i++) {
      const rs = mm.rareSwords[i];
      ctx.fillStyle = rs.color;
      ctx.beginPath();
      ctx.arc(cx + rs.x * scale, cy + rs.y * scale, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Landmarks: Eight-Wastelands Relic (blazing gold-red star), Spirit Chest (golden diamond) & Sword Tomb (cyan ring)
    for (let i = 0; i < mm.landmarks.length; i++) {
      const lm = mm.landmarks[i];
      const lx = cx + lm.x * scale;
      const ly = cy + lm.y * scale;
      if (lm.kind === 'relic') {
        ctx.fillStyle = 'rgba(255, 224, 92, 0.36)';
        ctx.beginPath();
        ctx.arc(lx, ly, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe86b';
        ctx.strokeStyle = '#c81d25';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lx, ly - 6.5);
        ctx.lineTo(lx + 6.5, ly);
        ctx.lineTo(lx, ly + 6.5);
        ctx.lineTo(lx - 6.5, ly);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (lm.kind === 'merchant') {
        ctx.fillStyle = '#ff9d3b';
        ctx.strokeStyle = '#fff0b3';
        ctx.lineWidth = 1.6;
        ctx.fillRect(lx - 4.5, ly - 4.5, 9, 9);
        ctx.strokeRect(lx - 4.5, ly - 4.5, 9, 9);
      } else if (lm.kind === 'chest') {
        ctx.fillStyle = '#ffd84d';
        ctx.strokeStyle = '#6e3a00';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(lx, ly - 5.5);
        ctx.lineTo(lx + 5.5, ly);
        ctx.lineTo(lx, ly + 5.5);
        ctx.lineTo(lx - 5.5, ly);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#5ee8dc';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(lx, ly, 5.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#d4fffa';
        ctx.beginPath();
        ctx.arc(lx, ly, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Active Relic Holder full-map manhunt beacon!
    if (mm.relicHolder) {
      const rx = cx + mm.relicHolder.x * scale;
      const ry = cy + mm.relicHolder.y * scale;
      ctx.strokeStyle = '#ffe86b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(rx, ry, 8.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Wild Spirit Beasts roaming the arena (bright glowing cyan/gold dots!)
    if (mm.wildBeasts) {
      for (let i = 0; i < mm.wildBeasts.length; i++) {
        const wb = mm.wildBeasts[i];
        const bx = cx + wb.x * scale;
        const by = cy + wb.y * scale;
        ctx.fillStyle = wb.color;
        ctx.strokeStyle = wb.shiny ? '#ffffff' : '#0b2b1e';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(bx, by, wb.shiny ? 4.4 : 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Enemies color-coded by relative threat
    for (let i = 0; i < mm.enemies.length; i++) {
      const e = mm.enemies[i];
      const ex = cx + e.x * scale;
      const ey = cy + e.y * scale;
      if (e.threat === 'boss') {
        ctx.fillStyle = '#ff335c';
        ctx.strokeStyle = '#ffd84d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex, ey, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (e.threat === 'strong') {
        ctx.fillStyle = 'rgba(255, 56, 92, 0.34)';
        ctx.beginPath();
        ctx.arc(ex, ey, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff385c';
        ctx.beginPath();
        ctx.arc(ex, ey, 4.0, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.threat === 'even') {
        ctx.fillStyle = '#ff7b3b';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#ffcf5c';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player directional marker (bright white-gold chevron)
    const px = cx + mm.playerX * scale;
    const py = cy + mm.playerY * scale;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(mm.playerAngle);
    ctx.fillStyle = '#62f5c8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(7.5, 0);
    ctx.lineTo(-5.2, -5.0);
    ctx.lineTo(-2.6, 0);
    ctx.lineTo(-5.2, 5.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private patchCooldown(
    btnEl: HTMLButtonElement,
    maskEl: HTMLElement,
    ratio: number,
    remainSec: number,
    wasCooling: boolean
  ): boolean {
    const isCooling = ratio > 0.01 && remainSec > 0.05;
    if (isCooling) {
      maskEl.style.display = 'flex';
      maskEl.style.setProperty('--cd-deg', `${Math.round(Math.min(1, ratio) * 360)}deg`);
      maskEl.textContent = remainSec >= 1 ? `${Math.ceil(remainSec)}` : remainSec.toFixed(1);
    } else {
      maskEl.style.display = 'none';
      if (wasCooling) {
        btnEl.classList.remove('ready-flash');
        void btnEl.offsetWidth;
        btnEl.classList.add('ready-flash');
      }
    }
    return isCooling;
  }

  private renderToasts(): void {
    const stack = this.hudRefs?.toastStack;
    if (!stack) return;
    stack.innerHTML = this.toasts
      .map(
        (t) => `
        <div class="toast-item" style="border-color:${t.payload.accent ?? '#f4cf73'}; color:${t.payload.accent ?? '#fff5d6'};">
          ${escapeHtml(t.payload.text)}${t.payload.subtext ? ` <span style="color:#eef7f9;font-weight:500;">· ${escapeHtml(t.payload.subtext)}</span>` : ''}
        </div>
      `
      )
      .join('');
  }

  private renderKillFeed(): void {
    const slot = this.hudRefs?.killFeedSlot;
    if (!slot) return;
    slot.innerHTML = this.killFeed
      .map((item) => {
        const p = item.payload;
        const cls = p.victimIsBoss ? 'boss' : p.killerIsPlayer ? 'me' : '';
        const icon = p.victimIsBoss ? '👹' : p.isRelicTransfer ? '★' : '⚔';
        return `<div class="killfeed-item ${cls}"><span>${icon}</span><b>${escapeHtml(p.killer.slice(0, 4))}</b> 斩 <span>${escapeHtml(p.victim.slice(0, 4))}</span></div>`;
      })
      .join('');
  }
}
