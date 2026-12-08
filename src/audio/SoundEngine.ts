import { saveManager } from '../storage/SaveManager';
import type { SwordElement } from '../types';

export type BgmTrack = 'none' | 'lobby' | 'battle';

export type VoiceId =
  | 'start_survival'
  | 'start_endless'
  | 'kill_1'
  | 'kill_2'
  | 'kill_3'
  | 'kill_5'
  | 'kill_boss'
  | 'synth_high'
  | 'breakthrough'
  | 'event_chest'
  | 'event_tomb'
  | 'event_divine'
  | 'event_boss'
  | 'zone_shrink'
  | 'victory'
  | 'defeat'
  | 'skill_dash_m'
  | 'skill_burst_m'
  | 'skill_shield_m'
  | 'skill_dash_f'
  | 'skill_burst_f'
  | 'skill_shield_f'
  | 'char_lin_qingxuan'
  | 'char_su_hanyue'
  | 'char_lei_zhenzi'
  | 'char_chi_yuan';

// Chinese pentatonic scale frequencies (C5, D5, E5, G5, A5, C6, D6, E6, G6)
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];

// Note frequencies for D Pentatonic / Wulin scales
const N = {
  D3: 146.83,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  Fs4: 369.99,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  Fs5: 739.99,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
} as const;

// 32-step Lobby Track: Bamboo Grove Serene Wulin (D Major Pentatonic)
const LOBBY_GUZHENG: Array<number | null> = [
  N.D4, N.A4, N.D5, N.E5, N.Fs5, N.E5, N.D5, N.A4,
  N.B4, N.Fs4, N.B4, N.D5, N.E5, N.D5, N.B4, N.A4,
  N.G4, N.D4, N.G4, N.B4, N.D5, N.B4, N.A4, N.Fs4,
  N.E4, N.A4, N.B4, N.D5, N.E5, N.A4, N.D5, null,
];
const LOBBY_FLUTE: Array<{ f: number; dur: number } | null> = [
  { f: N.Fs5, dur: 0.85 }, null, null, { f: N.E5, dur: 0.45 },
  { f: N.D5, dur: 0.9 }, null, null, null,
  { f: N.B4, dur: 0.6 }, null, { f: N.D5, dur: 0.55 }, null,
  { f: N.E5, dur: 1.05 }, null, null, null,
  { f: N.A5, dur: 0.75 }, null, { f: N.Fs5, dur: 0.55 }, null,
  { f: N.E5, dur: 0.7 }, null, { f: N.D5, dur: 0.55 }, null,
  { f: N.B4, dur: 0.55 }, null, { f: N.A4, dur: 0.55 }, null,
  { f: N.D5, dur: 1.25 }, null, null, null,
];

// 32-step Battle Track: Heroic Wulin Clash (D Minor Pentatonic — Pipa + Dizi + War Drums)
const BATTLE_PIPA: Array<number | null> = [
  N.D4, N.D4, N.A4, N.D4, N.F4, N.G4, N.A4, N.G4,
  N.F4, N.D4, N.C4, N.D4, N.F4, N.A4, N.G4, N.F4,
  N.G4, N.G4, N.D5, N.C5, N.A4, N.G4, N.F4, N.G4,
  N.A4, N.A4, N.C5, N.A4, N.G4, N.F4, N.E4, N.A4,
];
const BATTLE_FLUTE: Array<{ f: number; dur: number } | null> = [
  { f: N.A5, dur: 0.42 }, null, { f: N.G5, dur: 0.28 }, { f: N.F5, dur: 0.3 },
  { f: N.D5, dur: 0.58 }, null, { f: N.F5, dur: 0.36 }, null,
  { f: N.G5, dur: 0.46 }, null, { f: N.A5, dur: 0.34 }, null,
  { f: N.C5 * 2, dur: 0.55 }, null, { f: N.A5, dur: 0.36 }, null,
  { f: N.G5, dur: 0.42 }, null, { f: N.F5, dur: 0.28 }, { f: N.G5, dur: 0.3 },
  { f: N.A5, dur: 0.58 }, null, { f: N.F5, dur: 0.34 }, null,
  { f: N.D5, dur: 0.38 }, null, { f: N.F5, dur: 0.32 }, null,
  { f: N.A5, dur: 0.72 }, null, null, null,
];
const BATTLE_BASS: Array<number | null> = [
  N.D3, null, null, null, N.D3, null, N.A3, null,
  N.F3, null, null, null, N.C4 * 0.5, null, N.F3, null,
  N.G3, null, null, null, N.G3, null, N.D3, null,
  N.A3, null, null, null, N.A3, null, N.G3, null,
];

class SoundEngineImpl {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private lastPlayTimes = new Map<string, number>();
  private pickupCombo = 0;
  private lastPickupTime = 0;
  private mutedByVisibility = false;

  // BGM sequencer state
  private currentTrack: BgmTrack = 'none';
  private desiredTrack: BgmTrack = 'lobby';
  private bgmTimerId: number | null = null;
  private bgmStep = 0;
  private bgmNextNoteTime = 0;

  // Voiceover buffer cache & active source
  private voiceBuffers = new Map<VoiceId, AudioBuffer>();
  private voiceLoading = new Map<VoiceId, Promise<AudioBuffer | null>>();
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private activeVoicePriority = 0;
  private lastVoiceTime = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.setupAudioGraph(this.ctx);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      // Warm-preload the most frequent battle voices in background
      this.preloadVoices(['start_survival', 'skill_dash_m', 'skill_burst_m', 'breakthrough', 'kill_1']);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.syncMixerGains();
    if (this.desiredTrack !== 'none' && this.currentTrack !== this.desiredTrack) {
      this.startBgmLoop(this.desiredTrack);
    }
  }

  private setupAudioGraph(ctx: AudioContext): void {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    compressor.knee.setValueAtTime(16, ctx.currentTime);
    compressor.ratio.setValueAtTime(4, ctx.currentTime);

    this.masterGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.bgmGain = ctx.createGain();
    this.voiceGain = ctx.createGain();

    // Subtle mountain-valley stereo delay reverb for authentic Xianxia space
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.setValueAtTime(0.22, ctx.currentTime);
    const delay = ctx.createDelay(0.45);
    delay.delayTime.setValueAtTime(0.19, ctx.currentTime);
    const feedback = ctx.createGain();
    feedback.gain.setValueAtTime(0.32, ctx.currentTime);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, ctx.currentTime);

    this.reverbSend.connect(delay);
    delay.connect(lp);
    lp.connect(feedback);
    feedback.connect(delay);
    lp.connect(this.masterGain);

    this.sfxGain.connect(this.masterGain);
    this.bgmGain.connect(this.masterGain);
    this.bgmGain.connect(this.reverbSend);
    this.voiceGain.connect(this.masterGain);

    this.masterGain.connect(compressor);
    compressor.connect(ctx.destination);
    this.syncMixerGains();
  }

  public syncMixerGains(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.bgmGain || !this.voiceGain) return;
    const s = saveManager.get().settings;
    const now = this.ctx.currentTime;
    const master = this.mutedByVisibility ? 0 : Math.max(0, Math.min(1, s.volume));

    this.masterGain.gain.setTargetAtTime(master, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(s.soundEnabled ? 1.0 : 0, now, 0.04);
    this.bgmGain.gain.setTargetAtTime(s.musicEnabled ? 0.56 : 0, now, 0.08);
    this.voiceGain.gain.setTargetAtTime(s.voiceEnabled ? 1.05 : 0, now, 0.04);
  }

  public setVisibilityMuted(muted: boolean): void {
    this.mutedByVisibility = muted;
    this.syncMixerGains();
  }

  public setBgm(track: BgmTrack): void {
    this.desiredTrack = track;
    if (track === 'none') {
      this.stopBgmLoop();
      return;
    }
    if (!this.ctx) return; // Will auto-start immediately on first user unlock()
    if (this.currentTrack !== track) {
      this.startBgmLoop(track);
    }
  }

  private stopBgmLoop(): void {
    if (this.bgmTimerId !== null) {
      window.clearInterval(this.bgmTimerId);
      this.bgmTimerId = null;
    }
    this.currentTrack = 'none';
  }

  private startBgmLoop(track: Exclude<BgmTrack, 'none'>): void {
    this.stopBgmLoop();
    if (!this.ctx) return;
    this.currentTrack = track;
    this.bgmStep = 0;
    this.bgmNextNoteTime = this.ctx.currentTime + 0.08;

    this.bgmTimerId = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      if (this.mutedByVisibility || !saveManager.get().settings.musicEnabled) {
        this.bgmNextNoteTime = this.ctx.currentTime + 0.12;
        return;
      }

      const stepDur = this.currentTrack === 'battle' ? 0.215 : 0.31; // ~139 BPM battle, ~96 BPM lobby
      while (this.bgmNextNoteTime < this.ctx.currentTime + 0.22) {
        if (this.currentTrack === 'lobby') {
          this.scheduleLobbyStep(this.bgmStep, this.bgmNextNoteTime);
        } else if (this.currentTrack === 'battle') {
          this.scheduleBattleStep(this.bgmStep, this.bgmNextNoteTime);
        }
        this.bgmStep = (this.bgmStep + 1) % 32;
        this.bgmNextNoteTime += stepDur;
      }
    }, 80);
  }

  private scheduleLobbyStep(step: number, t: number): void {
    const gFreq = LOBBY_GUZHENG[step];
    if (gFreq) {
      this.playGuzhengNote(gFreq, t, 0.22, 0.65);
    }
    const fNote = LOBBY_FLUTE[step];
    if (fNote) {
      this.playDiziNote(fNote.f, t, fNote.dur, 0.18);
    }
    if (step === 0 || step === 16) {
      this.playWarDrum(t, 0.14, 92);
      this.playTempleBell(N.D5 * 2, t, 0.07);
    } else if (step % 8 === 4) {
      this.playWoodblock(t, 0.06);
    }
  }

  private scheduleBattleStep(step: number, t: number): void {
    const pFreq = BATTLE_PIPA[step];
    if (pFreq) {
      this.playGuzhengNote(pFreq, t, 0.2, 0.36);
    }
    const fNote = BATTLE_FLUTE[step];
    if (fNote) {
      this.playDiziNote(fNote.f, t, fNote.dur, 0.21);
    }
    const bass = BATTLE_BASS[step];
    if (bass) {
      this.playBassNote(bass, t, 0.55, 0.18);
    }

    // Driving Wulin Taiko war drum groove (咚-哒-咚咚-哒!)
    const beat = step % 8;
    if (beat === 0 || beat === 3 || beat === 4) {
      this.playWarDrum(t, beat === 0 ? 0.32 : 0.22, beat === 0 ? 115 : 95);
    }
    if (beat === 2 || beat === 6 || beat === 7) {
      this.playWoodblock(t, beat === 6 ? 0.13 : 0.08);
    }
    if (step === 0 || step === 16) {
      this.playTempleBell(N.A4, t, 0.11);
    }
  }

  // ---- Traditional Chinese Instrument Synthesizers ----

  private playGuzhengNote(freq: number, t: number, amp: number, decay: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    // Delicate plucked string pitch inflection
    osc1.frequency.setValueAtTime(freq * 1.006, t);
    osc1.frequency.exponentialRampToValueAtTime(freq, t + 0.035);
    osc2.frequency.setValueAtTime(freq * 2, t);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(5200, freq * 7), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.4), t + decay);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.24, t);

    osc1.connect(filter);
    osc2.connect(g2).connect(filter);
    filter.connect(gain).connect(this.bgmGain);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + decay + 0.02);
    osc2.stop(t + decay + 0.02);
  }

  private playDiziNote(freq: number, t: number, dur: number, amp: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const vib = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.985, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.05);

    // Expressive bamboo flute vibrato
    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.6, t);
    vibGain.gain.setValueAtTime(freq * 0.012, t);
    vib.connect(vibGain).connect(osc.frequency);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq * 1.4, t);
    filter.Q.setValueAtTime(1.2, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.06);
    gain.gain.setValueAtTime(amp * 0.88, t + Math.max(0.08, dur - 0.12));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(filter).connect(gain).connect(this.bgmGain);
    osc.start(t);
    vib.start(t);
    osc.stop(t + dur + 0.02);
    vib.stop(t + dur + 0.02);
  }

  private playBassNote(freq: number, t: number, dur: number, amp: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.bgmGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playWarDrum(t: number, amp: number, startHz: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.19);
    gain.gain.setValueAtTime(amp, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    osc.connect(gain).connect(this.bgmGain);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  private playWoodblock(t: number, amp: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.04);
    gain.gain.setValueAtTime(amp, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    osc.connect(gain).connect(this.bgmGain);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  private playTempleBell(freq: number, t: number, amp: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const ratios = [1, 1.52, 2.38];
    ratios.forEach((r, idx) => {
      if (!this.ctx || !this.bgmGain) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq * r, t);
      g.gain.setValueAtTime(amp / (idx + 1), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85 / (idx + 1));
      o.connect(g).connect(this.bgmGain);
      o.start(t);
      o.stop(t + 0.9);
    });
  }

  // ---- Chinese Voiceover System (Static MP3 + Smart BGM Ducking) ----

  public preloadVoices(ids: VoiceId[]): void {
    for (const id of ids) {
      void this.loadVoiceBuffer(id);
    }
  }

  private async loadVoiceBuffer(id: VoiceId): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    const cached = this.voiceBuffers.get(id);
    if (cached) return cached;

    const inflight = this.voiceLoading.get(id);
    if (inflight) return inflight;

    const promise = fetch(`./audio/voice/${id}.mp3`)
      .then((res) => {
        if (!res.ok) throw new Error('voice load failed');
        return res.arrayBuffer();
      })
      .then((buf) => (this.ctx ? this.ctx.decodeAudioData(buf) : null))
      .then((decoded) => {
        if (decoded) this.voiceBuffers.set(id, decoded);
        this.voiceLoading.delete(id);
        return decoded;
      })
      .catch(() => {
        this.voiceLoading.delete(id);
        return null;
      });

    this.voiceLoading.set(id, promise);
    return promise;
  }

  public playVoice(id: VoiceId, priority = 2, minGapMs = 1500): void {
    const s = saveManager.get().settings;
    if (!s.voiceEnabled || this.mutedByVisibility || !this.ctx || !this.voiceGain) return;

    const nowMs = performance.now();
    // Respect cooldown for normal-priority battle barks so audio stays crisp and heroic
    if (priority < 4 && nowMs - this.lastVoiceTime < minGapMs) return;
    if (this.activeVoiceSource && priority < this.activeVoicePriority) return;

    this.lastVoiceTime = nowMs;

    void this.loadVoiceBuffer(id).then((buffer) => {
      if (!buffer || !this.ctx || !this.voiceGain || this.mutedByVisibility) return;
      if (!saveManager.get().settings.voiceEnabled) return;

      if (this.activeVoiceSource) {
        try {
          this.activeVoiceSource.stop();
        } catch {
          // Already ended
        }
        this.activeVoiceSource = null;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.voiceGain);
      this.activeVoiceSource = src;
      this.activeVoicePriority = priority;

      // Smoothly duck BGM while voice speaks, then restore gracefully
      if (this.bgmGain && saveManager.get().settings.musicEnabled) {
        const now = this.ctx.currentTime;
        this.bgmGain.gain.cancelScheduledValues(now);
        this.bgmGain.gain.setTargetAtTime(0.24, now, 0.06);
      }

      src.onended = () => {
        if (this.activeVoiceSource === src) {
          this.activeVoiceSource = null;
          this.activeVoicePriority = 0;
          if (this.ctx && this.bgmGain && saveManager.get().settings.musicEnabled && !this.mutedByVisibility) {
            this.bgmGain.gain.setTargetAtTime(0.56, this.ctx.currentTime, 0.22);
          }
        }
      };

      src.start();
    });
  }

  // ---- Rich Combat & Elemental SFX ----

  private canPlay(key: string, minIntervalMs: number): boolean {
    const now = performance.now();
    const prev = this.lastPlayTimes.get(key) ?? 0;
    if (now - prev < minIntervalMs) return false;
    this.lastPlayTimes.set(key, now);
    return true;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.3);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    return buf;
  }

  private sfxReady(): boolean {
    return Boolean(this.ctx && this.sfxGain && !this.mutedByVisibility && saveManager.get().settings.soundEnabled);
  }

  public playPickup(qualityTier = 0): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain || !this.canPlay('pickup', 40)) return;

    const now = this.ctx.currentTime;
    const msNow = performance.now();
    if (msNow - this.lastPickupTime < 580) {
      this.pickupCombo = Math.min(PENTATONIC.length - 1, this.pickupCombo + 1);
    } else {
      this.pickupCombo = Math.min(3, qualityTier);
    }
    this.lastPickupTime = msNow;

    const freq = PENTATONIC[Math.min(PENTATONIC.length - 1, this.pickupCombo + Math.floor(qualityTier / 2))];
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = qualityTier >= 4 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.14, now + 0.11);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);

    // Extra shimmering harmonic sparkle for high-tier weapons
    if (qualityTier >= 4) {
      const hi = this.ctx.createOscillator();
      const hg = this.ctx.createGain();
      hi.type = 'sine';
      hi.frequency.setValueAtTime(freq * 2, now + 0.03);
      hg.gain.setValueAtTime(0.08, now + 0.03);
      hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      hi.connect(hg).connect(this.sfxGain);
      hi.start(now + 0.03);
      hi.stop(now + 0.26);
    }
  }

  public playClash(intensity = 1, element?: SwordElement): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain || !this.canPlay('clash', 52)) return;

    const now = this.ctx.currentTime;
    const isHeavyOrSaber = element === 'heavy' || element === 'saber';

    // Crisp steel sword/saber clang
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isHeavyOrSaber ? 'sawtooth' : 'triangle';
    const baseFreq = isHeavyOrSaber ? 1120 + Math.random() * 480 : 1720 + Math.random() * 760;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.56, now + 0.085);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isHeavyOrSaber ? 1800 : 2900, now);
    filter.Q.setValueAtTime(2.0, now);

    const amp = Math.min(0.18, 0.085 * intensity);
    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(filter).connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.095);

    // Metallic scrape noise
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const nf = this.ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.setValueAtTime(element === 'fire' ? 1400 : 3400, now);
      nf.Q.setValueAtTime(2.2, now);

      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.075, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

      src.connect(nf).connect(ng).connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.07);
    }

    // Elemental accent SFX
    if (element === 'thunder' && this.canPlay('el_thunder', 110)) {
      const zap = this.ctx.createOscillator();
      const zg = this.ctx.createGain();
      zap.type = 'sawtooth';
      zap.frequency.setValueAtTime(2800, now);
      zap.frequency.exponentialRampToValueAtTime(520, now + 0.09);
      zg.gain.setValueAtTime(0.09, now);
      zg.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      zap.connect(zg).connect(this.sfxGain);
      zap.start(now);
      zap.stop(now + 0.11);
    } else if (element === 'ice' && this.canPlay('el_ice', 120)) {
      const ice = this.ctx.createOscillator();
      const ig = this.ctx.createGain();
      ice.type = 'sine';
      ice.frequency.setValueAtTime(3135, now);
      ice.frequency.exponentialRampToValueAtTime(2349, now + 0.12);
      ig.gain.setValueAtTime(0.08, now);
      ig.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      ice.connect(ig).connect(this.sfxGain);
      ice.start(now);
      ice.stop(now + 0.15);
    } else if (element === 'heavy' && this.canPlay('el_heavy', 120)) {
      const thud = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(160, now);
      thud.frequency.exponentialRampToValueAtTime(52, now + 0.14);
      tg.gain.setValueAtTime(0.18, now);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      thud.connect(tg).connect(this.sfxGain);
      thud.start(now);
      thud.stop(now + 0.17);
    }
  }

  public playShatter(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain || !this.canPlay('shatter', 65)) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1050, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.13);

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playKillDevour(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain || !this.canPlay('kill', 150)) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];

    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.045;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playSynthesis(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain || !this.canPlay('synth', 140)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(1318.51, now + 0.24);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playBreakthrough(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Resonant ceremonial temple gong + ascending golden pentatonic chord
    const gong = this.ctx.createOscillator();
    const gongGain = this.ctx.createGain();
    gong.type = 'sine';
    gong.frequency.setValueAtTime(210, now);
    gong.frequency.exponentialRampToValueAtTime(125, now + 1.0);
    gongGain.gain.setValueAtTime(0.26, now);
    gongGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
    gong.connect(gongGain).connect(this.sfxGain);
    gong.start(now);
    gong.stop(now + 1.08);

    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    chord.forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + 0.05 + i * 0.06;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g).connect(this.sfxGain);
      o.start(t);
      o.stop(t + 0.62);
    });
  }

  public playDash(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain || !this.canPlay('dash', 120)) return;
    const now = this.ctx.currentTime;

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(850, now);
      filter.frequency.exponentialRampToValueAtTime(2900, now + 0.16);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      src.connect(filter).connect(gain).connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.22);
    }
  }

  public playSkillBurst(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const freqs = [392, 587.33, 880, 1174.66];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.03;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2600, t);
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.22, t + 0.32);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      osc.connect(filter).connect(g).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  public playShield(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [523.25, 783.99, 1046.5].forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, now + i * 0.03);
      g.gain.setValueAtTime(0.11, now + i * 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      o.connect(g).connect(this.sfxGain);
      o.start(now + i * 0.03);
      o.stop(now + 0.48);
    });
  }

  public playChestOpen(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [587.33, 739.99, 880, 1174.66, 1479.98].forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.055;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(this.sfxGain);
      o.start(t);
      o.stop(t + 0.38);
    });
  }

  public playEventHorn(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain || !this.canPlay('horn', 800)) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(220, now);
    o.frequency.exponentialRampToValueAtTime(293.66, now + 0.25);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(950, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.15, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    o.connect(f).connect(g).connect(this.sfxGain);
    o.start(now);
    o.stop(now + 0.75);
  }

  public playVictory(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const fanfare = [N.D5, N.E5, N.Fs5, N.A5, N.B5, N.D5 * 2];
    fanfare.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.09;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
      o.connect(g).connect(this.sfxGain);
      o.start(t);
      o.stop(t + 0.68);
    });
  }

  public playDefeat(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [N.A4, N.G4, N.F4, N.D4];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.14;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.13, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      o.connect(g).connect(this.sfxGain);
      o.start(t);
      o.stop(t + 0.48);
    });
  }

  public playUiClick(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain || !this.canPlay('ui', 40)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1020, now + 0.045);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Crisp high-harmonic jade-sword shimmer for Perfect Dodge! */
  public playPerfectDodge(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain || !this.canPlay('pdodge', 120)) return;
    const now = this.ctx.currentTime;
    const freqs = [1174.66, 1760, 2349.32];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.035;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * 0.92, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.06, t + 0.14);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14 - idx * 0.025, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(g).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  /** Metallic ringing critical blade strike accent! */
  public playCritHit(): void {
    if (!this.sfxReady() || !this.ctx || !this.sfxGain || !this.canPlay('crit', 95)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    overtone.type = 'sine';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.11);
    overtone.frequency.setValueAtTime(2960, now);
    overtone.frequency.exponentialRampToValueAtTime(2200, now + 0.09);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(g).connect(this.sfxGain);
    overtone.connect(g);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.14);
    overtone.stop(now + 0.14);
  }

  public vibrate(pattern: number | number[]): void {
    if (!saveManager.get().settings.vibration) return;
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(pattern);
      }
    } catch {
      // Unsupported on iOS Safari — silently ignore
    }
  }
}

export const soundEngine = new SoundEngineImpl();
