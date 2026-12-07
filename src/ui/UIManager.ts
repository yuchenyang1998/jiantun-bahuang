import { soundEngine } from '../audio/SoundEngine';
import { CHARACTERS, getCharacterById } from '../config/characters';
import { ACHIEVEMENTS, GAME_MODES, getMetaUpgradeCost, META_UPGRADES } from '../config/meta';
import { QUALITIES } from '../config/qualities';
import { SWORD_TYPE_LIST } from '../config/swordTypes';
import { gameBridge, type BreakthroughEventPayload, type ToastEventPayload } from '../game/GameBridge';
import { saveManager } from '../storage/SaveManager';
import type { GameModeId, GraphicsQuality, HudSnapshot, MatchSummary } from '../types';
import { ICONS, renderSwordMiniatureSvg, renderTalentSealSvg } from './icons';

type ScreenState = 'home' | 'battle' | 'result';
type ModalState = 'none' | 'characters' | 'upgrades' | 'codex' | 'settings' | 'pause' | 'breakthrough';

export class UIManager {
  private readonly root: HTMLElement;
  private screen: ScreenState = 'home';
  private modal: ModalState = 'none';
  private codexTab: 'swords' | 'records' = 'swords';

  private latestHud: HudSnapshot | null = null;
  private latestBreakthrough: BreakthroughEventPayload | null = null;
  private latestSummary: MatchSummary | null = null;
  private toasts: Array<{ id: number; payload: ToastEventPayload }> = [];
  private nextToastId = 1;

  // Cached battle HUD DOM elements for 60fps-friendly incremental updates
  private hudRefs: {
    realmTag: HTMLElement;
    powerVal: HTMLElement;
    hpFill: HTMLElement;
    realmFill: HTMLElement;
    swordCount: HTMLElement;
    hpText: HTMLElement;
    centerCapsule: HTMLElement;
    aliveText: HTMLElement;
    timerText: HTMLElement;
    rankBox: HTMLElement;
    eventBanner: HTMLElement;
    dangerOverlay: HTMLElement;
    toastStack: HTMLElement;
    dashBtn: HTMLButtonElement;
    burstBtn: HTMLButtonElement;
    shieldBtn: HTMLButtonElement;
    dashCd: HTMLElement;
    burstCd: HTMLElement;
    shieldCd: HTMLElement;
  } | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.bindBridge();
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

    gameBridge.on('pausedChanged', (paused) => {
      if (this.screen === 'battle' && this.modal !== 'breakthrough') {
        this.modal = paused ? 'pause' : 'none';
        this.render();
      }
    });

    gameBridge.on('matchEnd', (summary) => {
      this.latestSummary = summary;
      this.screen = 'result';
      this.modal = 'none';
      this.render();
    });
  }

  public startBattle(): void {
    soundEngine.unlock();
    soundEngine.playUiClick();
    const save = saveManager.get();
    this.screen = 'battle';
    this.modal = 'none';
    this.latestHud = null;
    this.toasts = [];
    this.render();
    gameBridge.emit('startMatch', {
      mode: save.selectedModeId,
      characterId: save.selectedCharacterId,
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
    this.renderToasts();
  }

  private buildHomeHtml(): string {
    const save = saveManager.get();
    const char = getCharacterById(save.selectedCharacterId);
    const survRec = save.records.survival;
    const endRec = save.records.endless;

    return `
      <div class="home-screen">
        <div>
          <div class="home-top">
            <div class="top-left-pills">
              <div class="stone-pill">
                <span class="svg-ico">${ICONS.spiritStone}</span>
                <span>${save.spiritStones}</span>
              </div>
              <button class="char-chip" data-action="open-characters">
                <span class="char-chip-dot" style="background:radial-gradient(circle,${char.primaryHex},${char.robeHex});">${char.name[0]}</span>
                <span>${char.name}</span>
              </button>
            </div>
            <button class="icon-btn" data-action="open-settings" aria-label="设置">
              <span class="svg-ico">${ICONS.settings}</span>
            </button>
          </div>

          <div class="home-title-area">
            <div class="title-lockup">
              <h1 class="hero-title">剑吞八荒</h1>
              <span class="seal-stamp">御剑</span>
            </div>
            <div class="title-ornament">
              <span class="ornament-line"></span>
              <span class="hero-sub">万剑成阵 · 吞噬破境</span>
              <span class="ornament-line"></span>
            </div>
          </div>
        </div>

        <div class="home-stage-spacer">
          <div class="stage-char-caption">
            <strong style="color:${char.primaryHex};">${char.epithet}</strong>
            <span>·</span>
            <span>${char.passiveTitle}</span>
          </div>
        </div>

        <div class="home-bottom-deck">
          <div class="mode-switcher">
            ${(['survival', 'endless'] as GameModeId[])
              .map((modeId) => {
                const cfg = GAME_MODES[modeId];
                const active = save.selectedModeId === modeId ? 'active' : '';
                const rec = modeId === 'survival' ? survRec : endRec;
                const badge = modeId === 'survival' ? '缩圈生存' : '无尽挑战';
                const desc =
                  modeId === 'survival'
                    ? `夺冠 ${rec.wins} · 最高 ${rec.bestPower}`
                    : `最高战力 ${rec.bestPower} · 斩 ${rec.bestKills}`;
                return `
                  <button class="mode-tab ${active}" data-action="select-mode" data-mode="${modeId}">
                    <div class="mode-tab-head">
                      <span class="mode-tab-title">${cfg.name}</span>
                      <span class="mode-tab-badge">${badge}</span>
                    </div>
                    <div class="mode-tab-desc">${desc}</div>
                  </button>
                `;
              })
              .join('')}
          </div>

          <button class="primary-cta" data-action="start-battle">御剑启程</button>

          <div class="home-dock">
            <button class="dock-btn" data-action="open-characters">
              <span class="svg-ico">${ICONS.cultivator}</span>
              <span>剑修</span>
            </button>
            <button class="dock-btn" data-action="open-upgrades">
              <span class="svg-ico">${ICONS.furnace}</span>
              <span>洞府</span>
            </button>
            <button class="dock-btn" data-action="open-codex-swords">
              <span class="svg-ico">${ICONS.codex}</span>
              <span>图鉴</span>
            </button>
            <button class="dock-btn" data-action="open-codex-records">
              <span class="svg-ico">${ICONS.trophy}</span>
              <span>战绩</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private buildBattleHudHtml(): string {
    return `
      <div class="battle-hud">
        <div id="hud-danger" class="hud-danger-flash" style="display:none;"></div>

        <div class="hud-top">
          <div class="hud-status-pill">
            <div class="hud-status-head">
              <span id="hud-realm" class="hud-realm-tag">炼气期</span>
              <span id="hud-power" class="hud-power-val">0</span>
            </div>
            <div class="hud-bar-track">
              <div id="hud-hp-fill" class="hud-bar-fill" style="width:100%; background: linear-gradient(90deg, #33d18d, #79f7be);"></div>
            </div>
            <div class="hud-bar-track thin">
              <div id="hud-realm-fill" class="hud-bar-fill" style="width:0%; background: linear-gradient(90deg, #5ee8dc, #f4cf73);"></div>
            </div>
            <div class="hud-sub-stats">
              <span id="hud-swords">0剑 · 0斩</span>
              <span id="hud-hp-text">100/100</span>
            </div>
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
            <div id="hud-rank" class="hud-rank-box"></div>
          </div>
        </div>

        <div id="hud-event-banner" class="hud-event-banner" style="display:none;"></div>
        <div id="hud-toasts" class="toast-stack"></div>

        <div class="skill-arc">
          <button id="btn-shield" class="skill-orb shield" data-action="skill-shield" aria-label="剑阵护体">
            <span class="skill-orb-ico">${ICONS.skillShield}</span>
            <span class="skill-orb-label">护体</span>
            <div id="cd-shield" class="skill-cd-sweep" style="display:none;"></div>
          </button>
          <button id="btn-burst" class="skill-orb burst" data-action="skill-burst" aria-label="万剑爆发">
            <span class="skill-orb-ico">${ICONS.skillBurst}</span>
            <span class="skill-orb-label">万剑</span>
            <div id="cd-burst" class="skill-cd-sweep" style="display:none;"></div>
          </button>
          <button id="btn-dash" class="skill-orb dash" data-action="skill-dash" aria-label="御剑冲刺">
            <span class="skill-orb-ico">${ICONS.skillDash}</span>
            <span class="skill-orb-label">冲刺</span>
            <div id="cd-dash" class="skill-cd-sweep" style="display:none;"></div>
          </button>
        </div>
      </div>
    `;
  }

  private buildResultHtml(): string {
    const r = this.latestSummary;
    if (!r) return '';
    const title = r.victory ? '独步八荒 · 问道称尊' : '剑阵崩碎 · 再踏仙途';
    const subtitle = r.victory
      ? `${r.characterName} 傲视群雄，夺得本场第一`
      : r.killerName
        ? `败于「${r.killerName}」剑下 · 第 ${r.rank} 名`
        : `止步第 ${r.rank} 名`;

    return `
      <div class="modal-backdrop">
        <div class="modal-card" style="text-align:center;">
          <div class="result-emblem">
            ${r.victory ? ICONS.crown : ICONS.crossedSwords}
          </div>
          <h2 class="panel-title" style="color:${r.victory ? '#f4cf73' : '#ff7a90'};">${title}</h2>
          <p style="margin:6px 0 12px; font-size:12px; color:var(--text-secondary);">${subtitle}</p>

          <div class="stat-grid-2">
            <div class="stat-box">
              <div class="label">巅峰战力</div>
              <div class="val">${r.peakPower}</div>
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

          <div class="panel-item" style="margin-bottom:14px; border-color:var(--border-gold);">
            <div class="row-between">
              <span style="font-size:13px; color:var(--text-secondary);">本局收获灵石</span>
              <span class="panel-balance" style="font-size:17px; color:var(--gold);">
                <span class="svg-ico">${ICONS.spiritStone}</span> +${r.earnedStones}
              </span>
            </div>
            ${
              r.newAchievements.length > 0
                ? `<div style="margin-top:8px; text-align:left; font-size:11px; color:var(--jade); line-height:1.5;">
                    新达成成就：${r.newAchievements.map((a) => `【${a.name}】+${a.rewardStones}`).join('、')}
                   </div>`
                : ''
            }
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            <button class="mini-btn secondary" style="padding:12px;" data-action="return-home">返回仙府</button>
            <button class="mini-btn" style="padding:12px; font-size:14px;" data-action="start-battle">再战一局</button>
          </div>
        </div>
      </div>
    `;
  }

  private buildModalHtml(): string {
    if (this.modal === 'breakthrough' && this.latestBreakthrough) {
      const bt = this.latestBreakthrough;
      const rarityMeta: Record<string, { label: string; color: string }> = {
        common: { label: '凡阶秘法', color: '#8bd8cf' },
        rare: { label: '玄阶剑诀', color: '#48b8ff' },
        epic: { label: '地阶神通', color: '#c07bff' },
        legendary: { label: '仙阶至宝', color: '#ffd859' },
      };
      return `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div style="text-align:center; margin-bottom:14px;">
              <div style="font-size:11px; letter-spacing:3px; color:var(--jade);">境界突破 · 择一领悟</div>
              <h2 class="panel-title" style="color:${bt.realmColor}; font-size:26px; margin-top:4px;">${bt.realmName}</h2>
              <div style="font-size:12px; color:var(--text-secondary); margin-top:3px;">${bt.realmTitle} · 气血上限与剑阵威压提升</div>
            </div>
            <div class="talent-list">
              ${bt.choices
                .map((t) => {
                  const rm = rarityMeta[t.rarity] ?? rarityMeta.common;
                  return `
                  <button class="talent-card rarity-${t.rarity}" data-action="pick-talent" data-id="${t.id}">
                    ${renderTalentSealSvg(t.applyKey, rm.color)}
                    <div style="flex:1; min-width:0;">
                      <div class="row-between">
                        <span style="font-size:15px; font-weight:800; color:var(--text-main);">${t.name}</span>
                        <span style="font-size:10px; font-weight:700; color:${rm.color};">${rm.label}</span>
                      </div>
                      <div style="font-size:12px; color:var(--text-secondary); margin-top:4px; line-height:1.42;">${t.desc}</div>
                    </div>
                  </button>
                `;
                })
                .join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'characters') {
      const save = saveManager.get();
      return `
        <div class="sheet-backdrop" data-action="close-modal">
          <div class="sheet-panel" data-stop-prop="1">
            <div class="sheet-handle"></div>
            <div class="panel-header">
              <div class="panel-title-group">
                <h2 class="panel-title">剑修角色</h2>
                <span class="panel-balance"><span class="svg-ico" style="width:15px;height:15px;">${ICONS.spiritStone}</span>${save.spiritStones}</span>
              </div>
              <button class="close-btn" data-action="close-modal" aria-label="关闭"><span class="svg-ico" style="width:16px;height:16px;">${ICONS.close}</span></button>
            </div>
            <div class="sheet-scroll">
              <div class="item-list">
                ${CHARACTERS.map((ch) => {
                  const unlocked = save.unlockedCharacters.includes(ch.id);
                  const selected = save.selectedCharacterId === ch.id;
                  return `
                    <div class="panel-item ${selected ? 'selected' : ''}">
                      <div class="row-between">
                        <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                          <div class="char-chip-dot" style="width:40px;height:40px;font-size:17px;flex-shrink:0;background:radial-gradient(circle,${ch.primaryHex},${ch.robeHex});">
                            ${ch.name[0]}
                          </div>
                          <div style="min-width:0;">
                            <div style="font-weight:800; font-size:15px;">${ch.name} <span style="font-size:11px; color:${ch.primaryHex}; font-weight:600;">${ch.epithet}</span></div>
                            <div style="font-size:11px; color:var(--jade); margin-top:2px;">${ch.passiveTitle} · ${ch.passiveDesc}</div>
                          </div>
                        </div>
                        ${
                          selected
                            ? `<span style="font-size:12px; color:var(--gold); font-weight:800; white-space:nowrap;">已出战</span>`
                            : unlocked
                              ? `<button class="mini-btn secondary" data-action="select-char" data-id="${ch.id}">出战</button>`
                              : `<button class="mini-btn" data-action="unlock-char" data-id="${ch.id}" ${save.spiritStones < ch.cost ? 'disabled' : ''}>${ch.cost} 解锁</button>`
                        }
                      </div>
                      <div class="char-stat-row">
                        <span>气血 <strong>${ch.baseHp}</strong></span>
                        <span>身法 <strong>${ch.baseSpeed}</strong></span>
                        <span>剑速 <strong>${ch.baseOrbitSpeed.toFixed(2)}</strong></span>
                      </div>
                    </div>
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
      return `
        <div class="sheet-backdrop" data-action="close-modal">
          <div class="sheet-panel" data-stop-prop="1">
            <div class="sheet-handle"></div>
            <div class="panel-header">
              <div class="panel-title-group">
                <h2 class="panel-title">洞府修炼</h2>
                <span class="panel-balance"><span class="svg-ico" style="width:15px;height:15px;">${ICONS.spiritStone}</span>${save.spiritStones}</span>
              </div>
              <button class="close-btn" data-action="close-modal" aria-label="关闭"><span class="svg-ico" style="width:16px;height:16px;">${ICONS.close}</span></button>
            </div>
            <div class="sheet-scroll">
              <div class="item-list">
                ${META_UPGRADES.map((up) => {
                  const lv = save.metaUpgrades[up.id] ?? 0;
                  const maxed = lv >= up.maxLevel;
                  const cost = getMetaUpgradeCost(up, lv);
                  const pips = Array.from({ length: up.maxLevel }, (_, idx) =>
                    `<span class="level-pip ${idx < lv ? 'filled' : ''}"></span>`
                  ).join('');
                  return `
                    <div class="panel-item">
                      <div class="row-between">
                        <div style="min-width:0;">
                          <div style="font-weight:800; font-size:14px;">${up.name} <span style="font-size:11px; color:var(--jade); font-weight:600;">Lv.${lv}/${up.maxLevel}</span></div>
                          <div style="font-size:11px; color:var(--text-secondary); margin-top:3px;">${up.desc}（${up.perLevelLabel}）</div>
                          <div class="level-pips">${pips}</div>
                        </div>
                        ${
                          maxed
                            ? `<span style="font-size:12px; color:var(--gold); font-weight:800; white-space:nowrap;">已圆满</span>`
                            : `<button class="mini-btn" data-action="buy-upgrade" data-id="${up.id}" ${save.spiritStones < cost ? 'disabled' : ''}>${cost} 灵石</button>`
                        }
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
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
            <div class="tab-bar">
              <button class="tab-btn ${this.codexTab === 'swords' ? 'active' : ''}" data-action="codex-tab" data-tab="swords">飞剑图鉴</button>
              <button class="tab-btn ${this.codexTab === 'records' ? 'active' : ''}" data-action="codex-tab" data-tab="records">战绩成就</button>
            </div>
            <div class="sheet-scroll">
              ${
                this.codexTab === 'swords'
                  ? `
                  <div class="section-heading">七品剑阶（同阶 4 剑自动凝练升阶）</div>
                  <div class="item-list" style="margin-bottom:14px;">
                    ${QUALITIES.map((q) => {
                      const found = save.discoveredQualities.includes(q.tier);
                      return `
                        <div class="codex-sword-card" style="border-color:${found ? q.colorHex + '55' : 'var(--border-subtle)'}; opacity:${found ? 1 : 0.5};">
                          <div class="sword-preview-badge" style="border-color:${found ? q.colorHex + '77' : 'rgba(255,255,255,0.12)'};">
                            ${renderSwordMiniatureSvg(q.tier, 'standard')}
                          </div>
                          <div style="flex:1; min-width:0;">
                            <div class="row-between">
                              <span style="font-weight:800; font-size:13px; color:${q.colorHex};">${q.name}飞剑</span>
                              <span style="font-size:11px; color:var(--text-muted);">战力 ${q.powerValue}</span>
                            </div>
                            <div style="font-size:11px; color:var(--text-secondary); margin-top:3px; line-height:1.38;">${found ? q.lore : '战斗中拾取或凝练后点亮图鉴。'}</div>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                  <div class="section-heading" style="color:var(--jade);">六大灵剑种</div>
                  <div class="item-list">
                    ${SWORD_TYPE_LIST.map((el) => {
                      const found = save.discoveredElements.includes(el.id);
                      return `
                        <div class="codex-sword-card" style="border-color:${found ? el.accentHex + '55' : 'var(--border-subtle)'}; opacity:${found ? 1 : 0.55};">
                          <div class="sword-preview-badge" style="border-color:${el.accentHex + '77'};">
                            ${renderSwordMiniatureSvg(3, el.id)}
                          </div>
                          <div style="flex:1; min-width:0;">
                            <div class="row-between">
                              <span style="font-weight:800; font-size:13px; color:${el.accentHex};">${el.name}</span>
                              <span style="font-size:11px; color:var(--gold);">${el.traitTitle}</span>
                            </div>
                            <div style="font-size:11px; color:var(--text-secondary); margin-top:3px; line-height:1.38;">${el.traitDesc}</div>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                `
                  : `
                  <div class="stat-grid-2" style="margin-top:2px;">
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
                        <div class="panel-item" style="border-color:${done ? 'var(--border-gold)' : 'var(--border-subtle)'}; opacity:${done ? 1 : 0.62};">
                          <div class="row-between">
                            <span style="display:inline-flex; align-items:center; gap:6px; font-weight:800; font-size:13px; color:${done ? 'var(--gold)' : 'var(--text-main)'};">
                              <span class="svg-ico" style="width:15px;height:15px;color:${done ? 'var(--gold)' : 'var(--text-muted)'};">${done ? ICONS.check : ICONS.lock}</span>
                              ${a.name}
                            </span>
                            <span style="font-size:11px; color:var(--jade); font-weight:700;">+${a.rewardStones} 灵石</span>
                          </div>
                          <div style="font-size:11px; color:var(--text-secondary); margin-top:4px;">${a.desc}</div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                `
              }
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'settings' || this.modal === 'pause') {
      const s = saveManager.get().settings;
      const isPause = this.modal === 'pause';
      const gfxLabels: Record<GraphicsQuality, string> = {
        auto: '自动适配',
        high: '极致',
        medium: '流畅',
        low: '省电',
      };
      const inner = `
        <div class="panel-header">
          <h2 class="panel-title">${isPause ? '战局暂停' : '仙府设置'}</h2>
          <button class="close-btn" data-action="${isPause ? 'resume-battle' : 'close-modal'}" aria-label="关闭"><span class="svg-ico" style="width:16px;height:16px;">${ICONS.close}</span></button>
        </div>

        <div class="setting-row">
          <span>国风音效</span>
          <button class="toggle-chip ${s.soundEnabled ? 'on' : ''}" data-action="toggle-sound">${s.soundEnabled ? '开启' : '静音'}</button>
        </div>
        <div class="setting-row">
          <span>触觉震动反馈</span>
          <button class="toggle-chip ${s.vibration ? 'on' : ''}" data-action="toggle-vibration">${s.vibration ? '开启' : '关闭'}</button>
        </div>
        <div class="setting-row">
          <span>画质与同屏飞剑上限</span>
          <button class="toggle-chip on" data-action="cycle-graphics">${gfxLabels[s.graphics]}</button>
        </div>
        <div class="setting-row">
          <span>虚拟摇杆模式</span>
          <button class="toggle-chip on" data-action="toggle-joystick">${s.joystickMode === 'floating' ? '浮动跟随' : '固定左下'}</button>
        </div>
        <div class="setting-row" style="border-bottom:none;">
          <span>显示伤害飘字</span>
          <button class="toggle-chip ${s.showDamageNumbers ? 'on' : ''}" data-action="toggle-dmg">${s.showDamageNumbers ? '显示' : '隐藏'}</button>
        </div>

        ${
          isPause
            ? `
            <div style="display:flex; flex-direction:column; gap:10px; margin-top:14px;">
              <button class="primary-cta" style="height:46px; font-size:17px;" data-action="resume-battle">继续御剑</button>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                <button class="mini-btn secondary" style="padding:11px;" data-action="start-battle">重新开局</button>
                <button class="mini-btn danger" style="padding:11px;" data-action="quit-to-home">退出本局</button>
              </div>
            </div>
          `
            : `
            <div style="margin-top:12px; padding:10px 12px; border-radius:10px; background:rgba(6,15,24,0.6); font-size:11px; color:var(--text-secondary); line-height:1.55;">
              操作指引：单手任意滑动控向，右下角触发「冲刺 / 万剑 / 护体」；电脑端支持 WASD + Space / E / Q。
            </div>
          `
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
          case 'open-characters':
            soundEngine.playUiClick();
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
            this.modal = 'settings';
            this.render();
            break;
          case 'close-modal':
            soundEngine.playUiClick();
            this.modal = 'none';
            this.render();
            break;
          case 'codex-tab':
            soundEngine.playUiClick();
            this.codexTab = el.dataset.tab === 'records' ? 'records' : 'swords';
            this.render();
            break;
          case 'select-char':
            soundEngine.playUiClick();
            if (el.dataset.id) {
              saveManager.selectCharacter(el.dataset.id);
              gameBridge.emit('previewCharacter', el.dataset.id);
            }
            this.render();
            break;
          case 'unlock-char': {
            const ch = CHARACTERS.find((c) => c.id === el.dataset.id);
            if (ch && saveManager.unlockCharacter(ch.id, ch.cost)) {
              soundEngine.playBreakthrough();
              gameBridge.emit('previewCharacter', ch.id);
              this.render();
            }
            break;
          }
          case 'buy-upgrade': {
            const id = el.dataset.id as Parameters<typeof saveManager.buyMetaUpgrade>[0];
            if (id && saveManager.buyMetaUpgrade(id)) {
              soundEngine.playSynthesis();
              this.render();
            }
            break;
          }
          case 'pause-battle':
            soundEngine.playUiClick();
            gameBridge.emit('setPaused', true);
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
            gameBridge.emit('quitMatch');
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
          case 'toggle-sound': {
            const s = saveManager.get().settings;
            saveManager.updateSettings({ soundEnabled: !s.soundEnabled });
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
          realmTag,
          powerVal: q('hud-power')!,
          hpFill: q('hud-hp-fill')!,
          realmFill: q('hud-realm-fill')!,
          swordCount: q('hud-swords')!,
          hpText: q('hud-hp-text')!,
          centerCapsule: q('hud-center-capsule')!,
          aliveText: q('hud-alive')!,
          timerText: q('hud-timer')!,
          rankBox: q('hud-rank')!,
          eventBanner: q('hud-event-banner')!,
          dangerOverlay: q('hud-danger')!,
          toastStack: q('hud-toasts')!,
          dashBtn: q<HTMLButtonElement>('btn-dash')!,
          burstBtn: q<HTMLButtonElement>('btn-burst')!,
          shieldBtn: q<HTMLButtonElement>('btn-shield')!,
          dashCd: q('cd-dash')!,
          burstCd: q('cd-burst')!,
          shieldCd: q('cd-shield')!,
        };
      }
    }
  }

  private patchBattleHud(snap: HudSnapshot): void {
    const r = this.hudRefs;
    if (!r) return;

    r.realmTag.textContent = snap.realmName;
    r.realmTag.style.color = snap.realmColor;
    r.powerVal.textContent = `${snap.power}`;
    r.hpFill.style.width = `${Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100))}%`;
    r.realmFill.style.width = `${Math.round(snap.nextRealmProgress * 100)}%`;
    r.swordCount.textContent = `${snap.swordCount}剑 · ${snap.kills}斩`;
    r.hpText.textContent = `${snap.hp}/${snap.maxHp}`;

    r.aliveText.textContent =
      snap.mode === 'survival' ? `存 ${snap.aliveCount}/${snap.totalCount}` : `第${snap.rank}名`;
    r.timerText.textContent = this.formatTime(snap.elapsedSec);
    r.centerCapsule.classList.toggle('shrinking', snap.safeZoneShrinking);

    r.dangerOverlay.style.display = snap.inDangerZone ? 'block' : 'none';

    r.rankBox.innerHTML = snap.leaderboard
      .slice(0, 3)
      .map(
        (entry, idx) => `
          <div class="rank-row ${entry.isPlayer ? 'me' : ''}">
            <span>${idx + 1}.${entry.name.slice(0, 4)}</span>
            <span>${entry.power}</span>
          </div>
        `
      )
      .join('');

    if (snap.activeEventBanner) {
      r.eventBanner.style.display = 'block';
      r.eventBanner.style.borderColor = snap.activeEventBanner.color;
      r.eventBanner.innerHTML = `
        <div style="font-size:12px; font-weight:800; color:${snap.activeEventBanner.color};">${snap.activeEventBanner.title}</div>
        <div style="font-size:10px; color:var(--text-secondary); margin-top:1px;">${snap.activeEventBanner.subtitle}</div>
      `;
    } else {
      r.eventBanner.style.display = 'none';
    }

    this.patchCooldown(r.dashCd, snap.dashCdRatio, 4.2);
    this.patchCooldown(r.burstCd, snap.burstCdRatio, 11.0);
    this.patchCooldown(r.shieldCd, snap.shieldCdRatio, 13.0);

    r.burstBtn.classList.toggle('active-glow', snap.burstActive);
    r.shieldBtn.classList.toggle('active-glow', snap.shieldActive);
  }

  private patchCooldown(maskEl: HTMLElement, ratio: number, refSec: number): void {
    if (ratio > 0.01) {
      maskEl.style.display = 'flex';
      maskEl.style.setProperty('--cd-deg', `${Math.round(Math.min(1, ratio) * 360)}deg`);
      maskEl.textContent = `${Math.ceil(ratio * refSec)}`;
    } else {
      maskEl.style.display = 'none';
    }
  }

  private renderToasts(): void {
    const stack = this.hudRefs?.toastStack;
    if (!stack) return;
    stack.innerHTML = this.toasts
      .map(
        (t) => `
        <div class="toast-item" style="border-color:${t.payload.accent ?? '#f4cf73'}; color:${t.payload.accent ?? '#fff5d6'};">
          ${t.payload.text}${t.payload.subtext ? ` <span style="color:#eef7f9;font-weight:500;">· ${t.payload.subtext}</span>` : ''}
        </div>
      `
      )
      .join('');
  }
}
