import type { GraphicsQuality } from '../types';

export type ResolvedQuality = 'high' | 'medium' | 'low';

export class PerfMonitor {
  private fpsSamples: number[] = [];
  private resolved: ResolvedQuality = 'high';
  private adjustCooldown = 3.0;
  private mode: GraphicsQuality = 'auto';

  public setMode(mode: GraphicsQuality): void {
    this.mode = mode;
    if (mode !== 'auto') {
      this.resolved = mode;
    }
  }

  public update(dt: number): void {
    if (dt <= 0.0001) return;
    const instantFps = Math.min(120, 1 / dt);
    this.fpsSamples.push(instantFps);
    if (this.fpsSamples.length > 30) {
      this.fpsSamples.shift();
    }

    if (this.mode !== 'auto') {
      this.resolved = this.mode;
      return;
    }

    this.adjustCooldown -= dt;
    if (this.adjustCooldown <= 0 && this.fpsSamples.length >= 20) {
      const avg = this.getAverageFps();
      if (avg < 40) {
        if (this.resolved === 'high') this.resolved = 'medium';
        else if (this.resolved === 'medium') this.resolved = 'low';
        this.adjustCooldown = 3.5;
      } else if (avg > 55) {
        if (this.resolved === 'low') this.resolved = 'medium';
        else if (this.resolved === 'medium') this.resolved = 'high';
        this.adjustCooldown = 5.0;
      } else {
        this.adjustCooldown = 2.0;
      }
    }
  }

  public getAverageFps(): number {
    if (this.fpsSamples.length === 0) return 60;
    let sum = 0;
    for (let i = 0; i < this.fpsSamples.length; i++) sum += this.fpsSamples[i];
    return Math.round(sum / this.fpsSamples.length);
  }

  public getQuality(): ResolvedQuality {
    return this.resolved;
  }

  public getMaxVisualSwords(isPlayer: boolean): number {
    if (this.resolved === 'high') return isPlayer ? 190 : 95;
    if (this.resolved === 'medium') return isPlayer ? 130 : 68;
    return isPlayer ? 85 : 46;
  }

  public getParticleScale(): number {
    if (this.resolved === 'high') return 1.0;
    if (this.resolved === 'medium') return 0.6;
    return 0.32;
  }
}
