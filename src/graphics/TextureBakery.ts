import Phaser from 'phaser';
import { CHARACTERS } from '../config/characters';
import { QUALITIES } from '../config/qualities';
import { SWORD_TYPE_LIST } from '../config/swordTypes';
import type { QualityTier, SwordElement } from '../types';

export function getSwordTextureKey(quality: QualityTier, element: SwordElement): string {
  return `sword_q${quality}_${element}`;
}

export function getCultivatorTextureKey(id: string): string {
  return `cultivator_${id}`;
}

export class TextureBakery {
  public static bakeAll(scene: Phaser.Scene): void {
    if (scene.textures.exists('arena_tile')) return;
    this.bakeArenaTile(scene);
    this.bakeWulinPlaza(scene);
    this.bakeSceneryProps(scene);
    this.bakeSwords(scene);
    this.bakeCultivators(scene);
    this.bakeFormationRings(scene);
    this.bakeLandmarks(scene);
    this.bakeParticles(scene);
  }

  private static createCanvas(
    scene: Phaser.Scene,
    key: string,
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  ): void {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, w, h);
    if (!tex) return;
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, w, h);
    draw(ctx, w, h);
    tex.refresh();
  }

  /**
   * Lush sunlit emerald Wulin meadow tile (青翠武林草坪 + 斑驳阳光 + 草簇 + 碎花 + 青苔石板)
   */
  private static bakeArenaTile(scene: Phaser.Scene): void {
    this.createCanvas(scene, 'arena_tile', 512, 512, (ctx, w, h) => {
      // Rich sunlit Wulin jade-emerald base
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#5aa45b');
      grad.addColorStop(0.5, '#529b55');
      grad.addColorStop(1, '#5ca75d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Soft dappled sunlight & lush grass shade patches (seamless wrap)
      const patches = [
        { x: 96, y: 88, r: 95, c: 'rgba(138, 210, 110, 0.22)' },
        { x: 356, y: 150, r: 112, c: 'rgba(54, 118, 66, 0.16)' },
        { x: 210, y: 340, r: 120, c: 'rgba(148, 218, 118, 0.2)' },
        { x: 430, y: 410, r: 90, c: 'rgba(48, 112, 62, 0.15)' },
        { x: 64, y: 430, r: 85, c: 'rgba(130, 204, 108, 0.18)' },
      ];
      for (const p of patches) {
        const g = ctx.createRadialGradient(p.x, p.y, 6, p.x, p.y, p.r);
        g.addColorStop(0, p.c);
        g.addColorStop(1, 'rgba(82, 155, 85, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Scattered mossy stepping stones (青石古径碎石)
      const stones = [
        { x: 120, y: 220, rx: 22, ry: 14, rot: 0.2 },
        { x: 155, y: 244, rx: 14, ry: 10, rot: -0.3 },
        { x: 380, y: 320, rx: 24, ry: 15, rot: -0.15 },
        { x: 416, y: 300, rx: 12, ry: 9, rot: 0.4 },
      ];
      for (const st of stones) {
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.rotate(st.rot);
        ctx.fillStyle = 'rgba(34, 72, 42, 0.16)';
        ctx.beginPath();
        ctx.ellipse(2, 3, st.rx, st.ry, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#9bb09d';
        ctx.strokeStyle = 'rgba(54, 82, 62, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, st.rx, st.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(232, 242, 224, 0.38)';
        ctx.beginPath();
        ctx.ellipse(-st.rx * 0.25, -st.ry * 0.25, st.rx * 0.45, st.ry * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Stylized painterly Wulin grass tufts
      ctx.lineCap = 'round';
      for (let i = 0; i < 68; i++) {
        const gx = ((i * 73 + 29) % 484) + 14;
        const gy = ((i * 137 + 41) % 484) + 14;
        const isLight = i % 3 === 0;
        ctx.strokeStyle = isLight ? 'rgba(155, 224, 126, 0.55)' : 'rgba(42, 102, 54, 0.42)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx - 4, gy - 8, gx - 7, gy - 11);
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + 1, gy - 9, gx + 1, gy - 13);
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + 5, gy - 7, gx + 7, gy - 10);
        ctx.stroke();
      }

      // Tiny wild meadow blossoms (零星野花/落樱)
      for (let i = 0; i < 18; i++) {
        const fx = ((i * 113 + 57) % 480) + 16;
        const fy = ((i * 179 + 23) % 480) + 16;
        const color = i % 3 === 0 ? '#ffd2dc' : i % 3 === 1 ? '#fff7c2' : '#ffffff';
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.arc(fx, fy, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f2b84b';
        ctx.beginPath();
        ctx.arc(fx, fy, 1.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    });
  }

  /**
   * Central Wulin Stone Martial-Arts Plaza (青石太极演武台)
   */
  private static bakeWulinPlaza(scene: Phaser.Scene): void {
    this.createCanvas(scene, 'wulin_plaza', 512, 512, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.save();
      ctx.translate(cx, cy);

      // Soft grassy border shadow
      const shadow = ctx.createRadialGradient(0, 0, 170, 0, 0, 248);
      shadow.addColorStop(0, 'rgba(26, 62, 34, 0.35)');
      shadow.addColorStop(1, 'rgba(26, 62, 34, 0)');
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.arc(0, 0, 248, 0, Math.PI * 2);
      ctx.fill();

      // Carved stone octagon platform
      const stoneGrad = ctx.createRadialGradient(-30, -30, 15, 0, 0, 224);
      stoneGrad.addColorStop(0, '#e5e0cf');
      stoneGrad.addColorStop(0.65, '#c7c4b0');
      stoneGrad.addColorStop(1, '#98a38f');
      ctx.fillStyle = stoneGrad;
      ctx.strokeStyle = '#6f7c6b';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 218, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Radial stone tile joints
      ctx.strokeStyle = 'rgba(78, 94, 78, 0.25)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 92, Math.sin(a) * 92);
        ctx.lineTo(Math.cos(a) * 215, Math.sin(a) * 215);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 156, 0, Math.PI * 2);
      ctx.stroke();

      // Inner bronze-gold carved ring
      ctx.strokeStyle = 'rgba(182, 138, 56, 0.65)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 102, 0, Math.PI * 2);
      ctx.stroke();

      // Classic subtle Taiji Yin-Yang engraving at center
      const r = 84;
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#f2ede0';
      ctx.beginPath();
      ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
      ctx.arc(0, r / 2, r / 2, Math.PI / 2, -Math.PI / 2, true);
      ctx.arc(0, -r / 2, r / 2, Math.PI / 2, -Math.PI / 2, false);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#6c7e70';
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI / 2, -Math.PI / 2);
      ctx.arc(0, -r / 2, r / 2, -Math.PI / 2, Math.PI / 2, true);
      ctx.arc(0, r / 2, r / 2, -Math.PI / 2, Math.PI / 2, false);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#6c7e70';
      ctx.beginPath();
      ctx.arc(0, -r / 2, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f2ede0';
      ctx.beginPath();
      ctx.arc(0, r / 2, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
    });
  }

  /**
   * Lush Wulin Bamboo Clusters, Peach Blossom Trees & Ancient Sword Stele
   */
  private static bakeSceneryProps(scene: Phaser.Scene): void {
    // 1. Bamboo Grove Cluster (翠竹丛)
    this.createCanvas(scene, 'prop_bamboo', 148, 148, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      // Ground shadow
      ctx.fillStyle = 'rgba(20, 58, 30, 0.28)';
      ctx.beginPath();
      ctx.ellipse(cx + 8, cy + 12, 48, 38, 0, 0, Math.PI * 2);
      ctx.fill();

      const fronds = [
        { x: -18, y: -12, r: 30, c: '#2f7d46' },
        { x: 18, y: -8, r: 28, c: '#388e4e' },
        { x: -8, y: 16, r: 26, c: '#2b7341' },
        { x: 14, y: 14, r: 25, c: '#48a658' },
        { x: 0, y: -2, r: 24, c: '#65bf64' },
      ];
      for (const f of fronds) {
        ctx.save();
        ctx.translate(cx + f.x, cy + f.y);
        for (let i = 0; i < 7; i++) {
          ctx.rotate((Math.PI * 2) / 7);
          ctx.fillStyle = f.c;
          ctx.strokeStyle = '#1b4a29';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(f.r * 0.55, 0, f.r * 0.55, 6.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // Bamboo culm top node
        ctx.fillStyle = '#9ee07a';
        ctx.strokeStyle = '#1f542d';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    });

    // 2. Peach Blossom Tree (武林桃花树)
    this.createCanvas(scene, 'prop_peach', 164, 164, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.fillStyle = 'rgba(24, 62, 34, 0.28)';
      ctx.beginPath();
      ctx.ellipse(cx + 10, cy + 14, 56, 46, 0, 0, Math.PI * 2);
      ctx.fill();

      const puffs = [
        { x: -24, y: -14, r: 30, c: '#e87ca0' },
        { x: 24, y: -12, r: 28, c: '#f28eb0' },
        { x: -16, y: 20, r: 27, c: '#df6f94' },
        { x: 20, y: 18, r: 29, c: '#f59ab9' },
        { x: 0, y: -24, r: 26, c: '#ffaec9' },
        { x: 0, y: 2, r: 31, c: '#ffb8d0' },
      ];
      for (const p of puffs) {
        ctx.fillStyle = p.c;
        ctx.strokeStyle = '#9c3d5e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx + p.x, cy + p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Sunlit highlight
        ctx.fillStyle = 'rgba(255, 240, 246, 0.45)';
        ctx.beginPath();
        ctx.arc(cx + p.x - p.r * 0.28, cy + p.y - p.r * 0.28, p.r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }

      // Scattered bright blossom dots
      ctx.fillStyle = '#fff5f8';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = 14 + (i % 3) * 14;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 3. Ancient Sword Stele (古武林石碑)
    this.createCanvas(scene, 'prop_stele', 96, 96, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.fillStyle = 'rgba(20, 54, 28, 0.3)';
      ctx.beginPath();
      ctx.ellipse(cx + 5, cy + 10, 28, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#b4beb0';
      ctx.strokeStyle = '#3d4f43';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(cx - 22, cy - 12, 44, 24, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#d4dcd0';
      ctx.beginPath();
      ctx.roundRect(cx - 14, cy - 26, 28, 32, 5);
      ctx.fill();
      ctx.stroke();

      // Engraved crimson-gold sword glyph
      ctx.strokeStyle = '#b84239';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 20);
      ctx.lineTo(cx, cy - 1);
      ctx.moveTo(cx - 6, cy - 7);
      ctx.lineTo(cx + 6, cy - 7);
      ctx.stroke();
    });
  }

  /**
   * 7-Tier Progressive Guofeng Sword Bakery:
   * Tier 0 (凡品): Short simple plain iron sword, pale muted gray, flat bar guard, no aura
   * Tier 1 (灵品): Sleek jade willow-leaf blade, twin-prong guard, subtle emerald tint
   * Tier 2 (玄品): Faceted diamond blue blade, upturned crescent guard, blue shimmer
   * Tier 3 (地品): Broad notched violet blade, swept eagle-wing guard, gem & twin tassels
   * Tier 4 (天品): Double-barbed solar broadblade, horned gold sun-wings, fiery glow
   * Tier 5 (仙品): Twin-fanged phoenix celestial blade, crimson-gold wings & spirit halo
   * Tier 6 (神品): Imperial Xuanyuan divine sword with floating golden sun-wheel halo & dragon wings!
   */
  private static bakeSwords(scene: Phaser.Scene): void {
    for (const q of QUALITIES) {
      for (const el of SWORD_TYPE_LIST) {
        const key = getSwordTextureKey(q.tier, el.id);
        this.createCanvas(scene, key, 68, 124, (ctx, w, h) => {
          const cx = w / 2;
          const cy = h / 2 + 4;
          ctx.save();
          ctx.translate(cx, cy);

          const tier = q.tier;
          const isHeavy = el.id === 'heavy';
          const tipY = [-36, -42, -46, -50, -53, -56, -59][tier];
          const guardY = [15, 16, 17, 18, 18, 19, 19][tier];
          const baseHalfW = [4.0, 4.9, 5.7, 6.6, 7.5, 8.2, 9.0][tier];
          const halfW = isHeavy ? baseHalfW * 1.28 : el.id === 'vampire' ? baseHalfW * 1.1 : baseHalfW;

          // 1. Progressive aura halo (none for tier 0; rich blazing aura for tiers 3-6)
          if (tier >= 2) {
            const auraRx = 10 + tier * 2.8;
            const auraRy = 32 + tier * 4.5;
            const auraGrad = ctx.createRadialGradient(0, -12, 2, 0, -12, auraRy);
            auraGrad.addColorStop(0, q.glowHex + (tier >= 5 ? 'dd' : tier >= 3 ? 'aa' : '66'));
            auraGrad.addColorStop(0.55, q.glowHex + (tier >= 4 ? '55' : '22'));
            auraGrad.addColorStop(1, q.glowHex + '00');
            ctx.fillStyle = auraGrad;
            ctx.beginPath();
            ctx.ellipse(0, -12, auraRx, auraRy, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // 2. Floating sacred halo ring behind crossguard for Immortal (5) & Divine (6)
          if (tier >= 5) {
            ctx.save();
            ctx.strokeStyle = tier === 6 ? '#ffe47a' : '#ff8aa3';
            ctx.lineWidth = tier === 6 ? 2.6 : 2.0;
            ctx.globalAlpha = 0.9;
            ctx.beginPath();
            ctx.arc(0, guardY - 4, tier === 6 ? 19 : 15, 0, Math.PI * 2);
            ctx.stroke();
            if (tier === 6) {
              ctx.setLineDash([4, 4]);
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.arc(0, guardY - 4, 24, 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);
            }
            ctx.restore();
          }

          // 3. Flowing silk tassel (none on tier 0, simple on tier 1-2, twin ribbons on tier 3+)
          if (tier >= 1) {
            ctx.strokeStyle = el.id === 'standard' ? q.colorHex : el.accentHex;
            ctx.lineWidth = tier >= 4 ? 2.6 : 1.9;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(0, guardY + 18);
            ctx.quadraticCurveTo(-4 - tier * 0.7, guardY + 25, -2 - tier * 0.5, guardY + 31 + tier);
            if (tier >= 3) {
              ctx.moveTo(0, guardY + 18);
              ctx.quadraticCurveTo(4 + tier * 0.7, guardY + 24, 2 + tier * 0.5, guardY + 30 + tier);
            }
            ctx.stroke();
          }

          // 4. Distinct Blade Silhouette by Quality Tier + Elemental Signature
          const traceFullBlade = () => {
            ctx.beginPath();
            ctx.moveTo(0, tipY);
            if (el.id === 'fire') {
              ctx.bezierCurveTo(halfW + 1.8, tipY * 0.65, halfW - 1.8, tipY * 0.3, halfW + 2.0, -2);
              ctx.bezierCurveTo(halfW - 1, 7, halfW + 1.4, 13, halfW * 0.9, guardY);
              ctx.lineTo(-halfW * 0.9, guardY);
              ctx.bezierCurveTo(-halfW - 1.4, 13, -halfW + 1, 7, -halfW - 2.0, -2);
              ctx.bezierCurveTo(-halfW + 1.8, tipY * 0.3, -halfW - 1.8, tipY * 0.65, 0, tipY);
            } else if (el.id === 'thunder') {
              ctx.lineTo(halfW + 1.8, tipY * 0.65);
              ctx.lineTo(halfW - 1.4, tipY * 0.45);
              ctx.lineTo(halfW + 2.2, tipY * 0.2);
              ctx.lineTo(halfW - 1.2, 2);
              ctx.lineTo(halfW * 0.94, guardY);
              ctx.lineTo(-halfW * 0.94, guardY);
              ctx.lineTo(-halfW + 1.2, 2);
              ctx.lineTo(-halfW - 2.2, tipY * 0.2);
              ctx.lineTo(-halfW + 1.4, tipY * 0.45);
              ctx.lineTo(-halfW - 1.8, tipY * 0.65);
            } else if (el.id === 'vampire') {
              ctx.quadraticCurveTo(halfW + 2.6, tipY * 0.52, halfW * 0.7, -3);
              ctx.lineTo(halfW + 2.4, 8);
              ctx.lineTo(halfW * 0.82, guardY);
              ctx.lineTo(-halfW * 0.82, guardY);
              ctx.lineTo(-halfW - 2.4, 8);
              ctx.lineTo(-halfW * 0.7, -3);
              ctx.quadraticCurveTo(-halfW - 2.6, tipY * 0.52, 0, tipY);
            } else if (isHeavy) {
              ctx.lineTo(halfW, tipY + 12);
              ctx.lineTo(halfW * 1.05, guardY);
              ctx.lineTo(-halfW * 1.05, guardY);
              ctx.lineTo(-halfW, tipY + 12);
            } else if (tier === 0) {
              // Humble thin straight iron short-sword
              ctx.lineTo(halfW, tipY + 9);
              ctx.lineTo(halfW * 0.92, guardY);
              ctx.lineTo(-halfW * 0.92, guardY);
              ctx.lineTo(-halfW, tipY + 9);
            } else if (tier === 1) {
              // Graceful willow-leaf jade blade
              ctx.quadraticCurveTo(halfW * 1.2, tipY * 0.45, halfW * 0.82, guardY);
              ctx.lineTo(-halfW * 0.82, guardY);
              ctx.quadraticCurveTo(-halfW * 1.2, tipY * 0.45, 0, tipY);
            } else if (tier === 2) {
              // Sharp diamond-angled steel-blue blade
              ctx.lineTo(halfW * 1.12, tipY * 0.55);
              ctx.lineTo(halfW * 0.86, guardY);
              ctx.lineTo(-halfW * 0.86, guardY);
              ctx.lineTo(-halfW * 1.12, tipY * 0.55);
            } else if (tier === 3) {
              // Notched ceremonial violet broadblade
              ctx.lineTo(halfW * 0.92, tipY + 14);
              ctx.lineTo(halfW * 1.18, -8);
              ctx.lineTo(halfW * 0.82, 2);
              ctx.lineTo(halfW * 0.95, guardY);
              ctx.lineTo(-halfW * 0.95, guardY);
              ctx.lineTo(-halfW * 0.82, 2);
              ctx.lineTo(-halfW * 1.18, -8);
              ctx.lineTo(-halfW * 0.92, tipY + 14);
            } else if (tier === 4) {
              // Twin-barbed solar flame broadblade
              ctx.lineTo(halfW * 1.0, tipY + 15);
              ctx.lineTo(halfW * 1.32, -16);
              ctx.lineTo(halfW * 0.88, -6);
              ctx.lineTo(halfW * 1.18, 6);
              ctx.lineTo(halfW * 0.95, guardY);
              ctx.lineTo(-halfW * 0.95, guardY);
              ctx.lineTo(-halfW * 1.18, 6);
              ctx.lineTo(-halfW * 0.88, -6);
              ctx.lineTo(-halfW * 1.32, -16);
              ctx.lineTo(-halfW * 1.0, tipY + 15);
            } else {
              // Immortal (5) & Divine (6): Majestic wide barbed emperor/phoenix sword!
              ctx.lineTo(halfW * 0.95, tipY + 14);
              ctx.lineTo(halfW * 1.35, -22);
              ctx.lineTo(halfW * 0.92, -10);
              ctx.lineTo(halfW * 1.42, 4);
              ctx.lineTo(halfW * 1.0, guardY);
              ctx.lineTo(-halfW * 1.0, guardY);
              ctx.lineTo(-halfW * 1.42, 4);
              ctx.lineTo(-halfW * 0.92, -10);
              ctx.lineTo(-halfW * 1.35, -22);
              ctx.lineTo(-halfW * 0.95, tipY + 14);
            }
            ctx.closePath();
          };

          // Crisp dark ink outline so every sword pops on emerald grass
          traceFullBlade();
          ctx.lineJoin = 'round';
          ctx.strokeStyle = '#14261d';
          ctx.lineWidth = tier === 0 ? 2.8 : 3.6;
          ctx.stroke();

          // Blade metallic fill gradient (muted steel for tier 0 -> vivid radiant jewels for high tiers)
          const bladeGrad = ctx.createLinearGradient(-halfW, tipY, halfW, guardY);
          if (tier === 0) {
            bladeGrad.addColorStop(0, '#eef3f5');
            bladeGrad.addColorStop(0.55, '#c7d2d9');
            bladeGrad.addColorStop(1, '#8fa0ab');
          } else {
            bladeGrad.addColorStop(0, '#ffffff');
            bladeGrad.addColorStop(0.28, q.coreHex);
            bladeGrad.addColorStop(0.72, q.colorHex);
            bladeGrad.addColorStop(1, el.id === 'standard' ? q.glowHex : el.accentHex);
          }
          ctx.fillStyle = bladeGrad;
          ctx.fill();

          // Center specular ridge & carved runes on higher tiers
          ctx.strokeStyle = tier === 0 ? 'rgba(255,255,255,0.65)' : '#ffffff';
          ctx.lineWidth = tier >= 5 ? 2.4 : tier >= 3 ? 1.8 : 1.2;
          ctx.beginPath();
          ctx.moveTo(0, tipY + 5);
          ctx.lineTo(0, guardY - 2);
          ctx.stroke();

          if (tier >= 3 || el.id !== 'standard') {
            ctx.strokeStyle = el.id === 'standard' ? '#fff7d6' : el.accentHex;
            ctx.lineWidth = 1.7;
            ctx.beginPath();
            for (let y = tipY + 18; y <= guardY - 8; y += 11) {
              ctx.moveTo(-halfW * 0.42, y);
              ctx.lineTo(0, y - 3.5);
              ctx.lineTo(halfW * 0.42, y);
            }
            ctx.stroke();
          }

          // 5. Tier-Progressive Crossguard (Plain bar -> Crescent -> Eagle Wing -> Phoenix/Dragon Wings!)
          const guardW = [9, 11.5, 14, 17.5, 20.5, 24, 27][tier] * (isHeavy ? 1.1 : 1);
          const guardGrad = ctx.createLinearGradient(-guardW, guardY, guardW, guardY);
          if (tier === 0) {
            guardGrad.addColorStop(0, '#788891');
            guardGrad.addColorStop(0.5, '#b6c4cc');
            guardGrad.addColorStop(1, '#586770');
          } else if (tier <= 2) {
            guardGrad.addColorStop(0, '#c29948');
            guardGrad.addColorStop(0.5, '#fff0ba');
            guardGrad.addColorStop(1, '#8c621d');
          } else {
            guardGrad.addColorStop(0, '#ffdc70');
            guardGrad.addColorStop(0.5, '#fffbe0');
            guardGrad.addColorStop(1, '#c97b12');
          }

          ctx.fillStyle = guardGrad;
          ctx.strokeStyle = '#18241d';
          ctx.lineWidth = 2;
          ctx.beginPath();
          if (tier === 0) {
            // Simple rectangular iron crossbar
            ctx.roundRect(-guardW, guardY - 2, guardW * 2, 5, 2);
          } else if (tier === 1) {
            // Subtle twin-leaf guard
            ctx.moveTo(-guardW, guardY + 1);
            ctx.quadraticCurveTo(0, guardY - 5, guardW, guardY + 1);
            ctx.quadraticCurveTo(0, guardY + 5, -guardW, guardY + 1);
            ctx.closePath();
          } else if (tier === 2) {
            // Upturned crescent moon guard
            ctx.moveTo(-guardW, guardY - 4);
            ctx.quadraticCurveTo(0, guardY + 7, guardW, guardY - 4);
            ctx.quadraticCurveTo(0, guardY + 1, -guardW, guardY - 4);
            ctx.closePath();
          } else if (tier <= 4) {
            // Swept eagle / sun-wing crossguard
            ctx.moveTo(-guardW, guardY - 7);
            ctx.quadraticCurveTo(-guardW * 0.45, guardY - 2, 0, guardY - 5);
            ctx.quadraticCurveTo(guardW * 0.45, guardY - 2, guardW, guardY - 7);
            ctx.lineTo(guardW * 0.72, guardY + 4);
            ctx.quadraticCurveTo(0, guardY + 7, -guardW * 0.72, guardY + 4);
            ctx.closePath();
          } else {
            // Majestic multi-feathered Phoenix / Imperial Dragon Wings!
            ctx.moveTo(-guardW, guardY - 12);
            ctx.quadraticCurveTo(-guardW * 0.55, guardY - 2, 0, guardY - 7);
            ctx.quadraticCurveTo(guardW * 0.55, guardY - 2, guardW, guardY - 12);
            ctx.lineTo(guardW * 0.85, guardY - 1);
            ctx.lineTo(guardW * 0.96, guardY + 5);
            ctx.quadraticCurveTo(0, guardY + 9, -guardW * 0.96, guardY + 5);
            ctx.lineTo(-guardW * 0.85, guardY - 1);
            ctx.closePath();
          }
          ctx.fill();
          ctx.stroke();

          // Center jewel on tier 2+
          if (tier >= 2) {
            ctx.fillStyle = el.id === 'standard' ? q.colorHex : el.accentHex;
            ctx.beginPath();
            ctx.arc(0, guardY + 1, tier >= 5 ? 4.0 : 3.0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(-1, guardY, 1.1, 0, Math.PI * 2);
            ctx.fill();
          }

          // 6. Hilt & Pommel
          const hiltLen = tier === 0 ? 10 : 12 + Math.floor(tier * 0.7);
          ctx.fillStyle = tier === 0 ? '#3a464d' : '#21362c';
          ctx.strokeStyle = '#14211a';
          ctx.lineWidth = 1.5;
          ctx.fillRect(-2.6, guardY + 4, 5.2, hiltLen);
          ctx.strokeRect(-2.6, guardY + 4, 5.2, hiltLen);

          ctx.fillStyle = tier === 0 ? '#9aa9b3' : tier >= 4 ? '#ffd84d' : '#ddb458';
          ctx.beginPath();
          ctx.arc(0, guardY + 5 + hiltLen, tier >= 5 ? 4.4 : 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.restore();
        });
      }
    }
  }

  /**
   * Heroic Wulin Swordsman top-down sprite with crisp ink outline, ground shadow & bamboo hat / crown!
   */
  private static drawCultivatorSprite(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    primaryHex: string,
    accentHex: string,
    robeHex: string,
    isBoss = false,
    wearBambooHat = false
  ): void {
    const cx = w / 2;
    const cy = h / 2;
    ctx.save();
    ctx.translate(cx, cy);

    // Crisp grounded meadow drop shadow
    ctx.fillStyle = 'rgba(18, 50, 26, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 12, isBoss ? 30 : 24, isBoss ? 19 : 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flowing martial-arts silk sash (侠客飘带)
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = isBoss ? 4.4 : 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, 4);
    ctx.bezierCurveTo(-30, 14, -26, 28, -11, 30);
    ctx.moveTo(14, 4);
    ctx.bezierCurveTo(30, 14, 26, 28, 11, 30);
    ctx.stroke();

    // Wide Wulin robe shoulders with crisp ink outline
    const robeGrad = ctx.createRadialGradient(0, -6, 4, 0, 6, 28);
    robeGrad.addColorStop(0, primaryHex);
    robeGrad.addColorStop(0.65, robeHex);
    robeGrad.addColorStop(1, '#14241e');
    ctx.fillStyle = robeGrad;
    ctx.strokeStyle = '#18241d';
    ctx.lineWidth = 2.6;

    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.bezierCurveTo(20, -15, 29, -2, 23, 16);
    ctx.quadraticCurveTo(10, 24, 0, 22);
    ctx.quadraticCurveTo(-10, 24, -23, 16);
    ctx.bezierCurveTo(-29, -2, -20, -15, 0, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crossed lapel gold-ivory collar trim
    ctx.strokeStyle = '#fff6dc';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.lineTo(5, 9);
    ctx.moveTo(8, -8);
    ctx.lineTo(-2, 4);
    ctx.stroke();

    if (wearBambooHat) {
      // Iconic Wulin woven bamboo sword hat (侠客斗笠!)
      const hatGrad = ctx.createRadialGradient(-4, -5, 2, 0, -2, 20);
      hatGrad.addColorStop(0, '#f5dea0');
      hatGrad.addColorStop(0.65, '#cfa454');
      hatGrad.addColorStop(1, '#8c6326');
      ctx.fillStyle = hatGrad;
      ctx.strokeStyle = '#2c2012';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -2, 18.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Woven concentric bamboo hat rings
      ctx.strokeStyle = 'rgba(92, 62, 22, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, -2, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -2, 6, 0, Math.PI * 2);
      ctx.stroke();

      // Top hat tassel finial
      ctx.fillStyle = primaryHex;
      ctx.beginPath();
      ctx.arc(0, -2, 3.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Hair crown & jade/gold hairpin
      ctx.fillStyle = '#1b1d24';
      ctx.strokeStyle = '#0e1015';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, -2, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f1218';
      ctx.beginPath();
      ctx.arc(0, -3, 6.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-11, -3);
      ctx.lineTo(11, -3);
      ctx.stroke();

      ctx.fillStyle = isBoss ? '#ffd859' : primaryHex;
      ctx.beginPath();
      ctx.arc(0, -3, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isBoss) {
      ctx.strokeStyle = '#ffd859';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 31, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private static bakeCultivators(scene: Phaser.Scene): void {
    CHARACTERS.forEach((ch, idx) => {
      this.createCanvas(scene, getCultivatorTextureKey(ch.id), 96, 96, (ctx, w, h) => {
        // Give 林青玄 the iconic Wulin bamboo sword hat!
        this.drawCultivatorSprite(ctx, w, h, ch.primaryHex, ch.accentHex, ch.robeHex, false, idx === 0);
      });
    });

    const aiThemes = [
      { id: 'ai_0', primary: '#49c98f', accent: '#fff4cc', robe: '#1e5c45', hat: true },
      { id: 'ai_1', primary: '#4a98f5', accent: '#e3f1ff', robe: '#1f4178', hat: false },
      { id: 'ai_2', primary: '#b57cff', accent: '#f5e6ff', robe: '#472878', hat: false },
      { id: 'ai_3', primary: '#f58c42', accent: '#fff0d6', robe: '#7a3b1a', hat: true },
      { id: 'ai_4', primary: '#e85872', accent: '#ffe3e8', robe: '#6e1f34', hat: false },
      { id: 'ai_5', primary: '#e0c068', accent: '#fff9e0', robe: '#5e4b22', hat: true },
    ];
    for (const theme of aiThemes) {
      this.createCanvas(scene, getCultivatorTextureKey(theme.id), 96, 96, (ctx, w, h) => {
        this.drawCultivatorSprite(ctx, w, h, theme.primary, theme.accent, theme.robe, false, theme.hat);
      });
    }

    this.createCanvas(scene, getCultivatorTextureKey('boss'), 112, 112, (ctx, w, h) => {
      this.drawCultivatorSprite(ctx, w, h, '#ff4d6d', '#ffd859', '#6b1427', true, false);
    });
  }

  private static bakeFormationRings(scene: Phaser.Scene): void {
    this.createCanvas(scene, 'formation_bagua', 256, 256, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.save();
      ctx.translate(cx, cy);

      ctx.strokeStyle = 'rgba(255, 250, 224, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 116, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([12, 8]);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(255, 245, 200, 0.55)';
      ctx.beginPath();
      ctx.arc(0, 0, 104, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = 'rgba(255, 245, 200, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 68, 0, Math.PI * 2);
      ctx.stroke();

      const trigrams = [
        [1, 1, 1],
        [0, 1, 1],
        [1, 0, 1],
        [0, 0, 1],
        [1, 1, 0],
        [0, 1, 0],
        [1, 0, 0],
        [0, 0, 0],
      ];
      ctx.strokeStyle = 'rgba(255, 248, 214, 0.8)';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 4);
        const bars = trigrams[i];
        bars.forEach((solid, idx) => {
          const y = -80 - idx * 6.5;
          ctx.beginPath();
          if (solid) {
            ctx.moveTo(-11, y);
            ctx.lineTo(11, y);
          } else {
            ctx.moveTo(-11, y);
            ctx.lineTo(-2.5, y);
            ctx.moveTo(2.5, y);
            ctx.lineTo(11, y);
          }
          ctx.stroke();
        });
        ctx.restore();
      }

      ctx.restore();
    });
  }

  private static bakeLandmarks(scene: Phaser.Scene): void {
    // Ancient Sword Tomb (古剑冢)
    this.createCanvas(scene, 'landmark_tomb', 144, 144, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, 68);
      glow.addColorStop(0, 'rgba(255, 232, 130, 0.65)');
      glow.addColorStop(0.55, 'rgba(98, 234, 220, 0.28)');
      glow.addColorStop(1, 'rgba(98, 234, 220, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 68, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#d4d0be';
      ctx.strokeStyle = '#475749';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        const px = cx + Math.cos(a) * 34;
        const py = cy + Math.sin(a) * 34;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff9d6';
      ctx.strokeStyle = '#203025';
      ctx.lineWidth = 2;
      ctx.fillRect(cx - 3.5, cy - 28, 7, 38);
      ctx.strokeRect(cx - 3.5, cy - 28, 7, 38);
      ctx.fillStyle = '#f2b83a';
      ctx.fillRect(cx - 13, cy - 8, 26, 6);
      ctx.strokeRect(cx - 13, cy - 8, 26, 6);
    });

    // Spirit Treasure Chest (武林秘宝匣)
    this.createCanvas(scene, 'landmark_chest', 96, 96, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const glow = ctx.createRadialGradient(cx, cy, 6, cx, cy, 44);
      glow.addColorStop(0, 'rgba(255, 226, 112, 0.85)');
      glow.addColorStop(0.65, 'rgba(255, 168, 60, 0.25)');
      glow.addColorStop(1, 'rgba(255, 168, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 44, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#9e262b';
      ctx.strokeStyle = '#ffd859';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx - 22, cy - 16, 44, 32, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffd859';
      ctx.fillRect(cx - 22, cy - 2, 44, 4);
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  private static bakeParticles(scene: Phaser.Scene): void {
    this.createCanvas(scene, 'vfx_spark', 32, 32, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, 14);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.45, 'rgba(255,255,255,0.72)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
    });

    this.createCanvas(scene, 'vfx_slash', 64, 64, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.save();
      ctx.translate(cx, cy);
      const grad = ctx.createRadialGradient(0, 6, 8, 0, 0, 30);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.62, 'rgba(255,255,255,0.25)');
      grad.addColorStop(0.86, 'rgba(255,255,255,0.98)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 4, 29, Math.PI * 1.15, Math.PI * 1.85);
      ctx.arc(0, 14, 24, Math.PI * 1.85, Math.PI * 1.15, true);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    this.createCanvas(scene, 'vfx_ring', 128, 128, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 56, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, 52, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Drifting Bamboo Leaf (竹叶飘落)
    this.createCanvas(scene, 'vfx_leaf', 24, 12, (ctx) => {
      ctx.fillStyle = '#8ee67c';
      ctx.strokeStyle = '#2d6e39';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(2, 6);
      ctx.quadraticCurveTo(12, 0, 22, 6);
      ctx.quadraticCurveTo(12, 12, 2, 6);
      ctx.fill();
      ctx.stroke();
    });

    // Drifting Peach Petal (桃花花瓣)
    this.createCanvas(scene, 'vfx_petal', 18, 18, (ctx) => {
      ctx.fillStyle = '#ffb5cf';
      ctx.beginPath();
      ctx.ellipse(9, 9, 6.5, 4.2, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff0f6';
      ctx.beginPath();
      ctx.ellipse(7.5, 7.5, 2.5, 1.5, -0.4, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}
