import { saveManager } from '../storage/SaveManager';

// Chinese pentatonic scale frequencies (C5, D5, E5, G5, A5, C6, D6, E6, G6)
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];

class SoundEngineImpl {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastPlayTimes = new Map<string, number>();
  private pickupCombo = 0;
  private lastPickupTime = 0;
  private mutedByVisibility = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setVisibilityMuted(muted: boolean): void {
    this.mutedByVisibility = muted;
  }

  private getVolume(): number {
    if (this.mutedByVisibility) return 0;
    const s = saveManager.get().settings;
    if (!s.soundEnabled) return 0;
    return Math.max(0, Math.min(1, s.volume));
  }

  private canPlay(key: string, minIntervalMs: number): boolean {
    const now = performance.now();
    const prev = this.lastPlayTimes.get(key) ?? 0;
    if (now - prev < minIntervalMs) return false;
    this.lastPlayTimes.set(key, now);
    return true;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    return buf;
  }

  public playPickup(qualityTier = 0): void {
    const vol = this.getVolume();
    if (!vol || !this.ctx || !this.canPlay('pickup', 42)) return;

    const now = this.ctx.currentTime;
    const msNow = performance.now();
    if (msNow - this.lastPickupTime < 550) {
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
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.11);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11 * vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playClash(intensity = 1): void {
    const vol = this.getVolume();
    if (!vol || !this.ctx || !this.canPlay('clash', 55)) return;

    const now = this.ctx.currentTime;
    // Metallic ping
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 1650 + Math.random() * 750;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.62, now + 0.075);

    const amp = Math.min(0.14, 0.065 * intensity) * vol;
    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);

    // Subtle metallic scrape noise
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(3200, now);
      filter.Q.setValueAtTime(2.5, now);

      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.055 * vol, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

      src.connect(filter).connect(ng).connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.065);
    }
  }

  public playShatter(): void {
    const vol = this.getVolume();
    if (!vol || !this.ctx || !this.canPlay('shatter', 70)) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.12);

    gain.gain.setValueAtTime(0.08 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playKillDevour(): void {
    const vol = this.getVolume();
    if (!vol || !this.ctx || !this.canPlay('kill', 160)) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.048;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14 * vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playSynthesis(): void {
    const vol = this.getVolume();
    if (!vol || !this.ctx || !this.canPlay('synth', 140)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.22);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.13 * vol, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playBreakthrough(): void {
    const vol = this.getVolume();
    if (!vol || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Deep resonant gong + ascending pentatonic shimmer
    const gong = this.ctx.createOscillator();
    const gongGain = this.ctx.createGain();
    gong.type = 'sine';
    gong.frequency.setValueAtTime(196, now);
    gong.frequency.exponentialRampToValueAtTime(130.81, now + 0.9);
    gongGain.gain.setValueAtTime(0.2 * vol, now);
    gongGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    gong.connect(gongGain).connect(this.ctx.destination);
    gong.start(now);
    gong.stop(now + 0.98);

    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    chord.forEach((f, i) => {
      if (!this.ctx) return;
      const t = now + 0.06 + i * 0.065;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.12 * vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(g).connect(this.ctx.destination);
      o.start(t);
      o.stop(t + 0.58);
    });
  }

  public playDash(): void {
    const vol = this.getVolume();
    if (!vol || !this.ctx || !this.canPlay('dash', 120)) return;
    const now = this.ctx.currentTime;

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(2600, now + 0.14);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.14 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      src.connect(filter).connect(gain).connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.19);
    }
  }

  public playSkillBurst(): void {
    const vol = this.getVolume();
    if (!vol || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [392, 587.33, 880, 1174.66];
    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.03;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, t);
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.18, t + 0.3);
      g.gain.setValueAtTime(0.07 * vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(filter).connect(g).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playUiClick(): void {
    const vol = this.getVolume();
    if (!vol || !this.ctx || !this.canPlay('ui', 40)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(780, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.045);
    g.gain.setValueAtTime(0.07 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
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
