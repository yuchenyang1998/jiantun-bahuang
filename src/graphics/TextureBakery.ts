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

  private static bakeArenaTile(scene: Phaser.Scene): void {
    this.createCanvas(scene, 'arena_tile', 512, 512, (ctx, w, h) => {
      // Deep ink-jade night celestial stone base
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0a1621');
      grad.addColorStop(0.5, '#0d1d2a');
      grad.addColorStop(1, '#09141e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle tiled slate stone seams
      ctx.strokeStyle = 'rgba(105, 190, 198, 0.055)';
      ctx.lineWidth = 1.5;
      const step = 128;
      for (let x = 0; x <= w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Traditional Chinese auspicious cloud wisps (祥云暗纹)
      ctx.save();
      ctx.strokeStyle = 'rgba(92, 206, 200, 0.065)';
      ctx.lineWidth = 2;
      const drawCloud = (cx: number, cy: number, s: number) => {
        ctx.beginPath();
        ctx.arc(cx - 20 * s, cy, 14 * s, Math.PI * 0.7, Math.PI * 2.1);
        ctx.arc(cx, cy - 8 * s, 18 * s, Math.PI * 1.0, Math.PI * 2.15);
        ctx.arc(cx + 22 * s, cy, 13 * s, Math.PI * 1.1, Math.PI * 0.35);
        ctx.stroke();
      };
      drawCloud(110, 110, 1.15);
      drawCloud(370, 220, 1.3);
      drawCloud(210, 405, 1.1);
      drawCloud(440, 440, 0.9);
      ctx.restore();

      // Delicate spirit dust specks
      for (let i = 0; i < 42; i++) {
        const px = ((i * 97) % 496) + 8;
        const py = ((i * 151) % 496) + 8;
        const r = i % 5 === 0 ? 1.8 : 1.0;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(245, 208, 111, 0.09)' : 'rgba(96, 232, 222, 0.09)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle corner lotus diamond intersection accents
      ctx.strokeStyle = 'rgba(245, 208, 111, 0.06)';
      ctx.lineWidth = 1;
      for (let x = 64; x < w; x += 256) {
        for (let y = 64; y < h; y += 256) {
          ctx.beginPath();
          ctx.moveTo(x, y - 10);
          ctx.lineTo(x + 10, y);
          ctx.lineTo(x, y + 10);
          ctx.lineTo(x - 10, y);
          ctx.closePath();
          ctx.stroke();
        }
      }
    });
  }

  private static bakeSwords(scene: Phaser.Scene): void {
    for (const q of QUALITIES) {
      for (const el of SWORD_TYPE_LIST) {
        const key = getSwordTextureKey(q.tier, el.id);
        this.createCanvas(scene, key, 48, 108, (ctx, w, h) => {
          const cx = w / 2;
          const cy = h / 2;
          ctx.save();
          ctx.translate(cx, cy);

          // Ethereal aura behind higher quality swords
          if (q.tier >= 1) {
            const auraGrad = ctx.createRadialGradient(0, -10, 2, 0, -10, 20 + q.tier * 2.2);
            auraGrad.addColorStop(0, q.glowHex + (q.tier >= 4 ? '99' : '55'));
            auraGrad.addColorStop(1, q.glowHex + '00');
            ctx.fillStyle = auraGrad;
            ctx.beginPath();
            ctx.ellipse(0, -8, 13 + q.tier * 1.4, 38 + q.tier * 1.8, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Flowing silk tassel at pommel (剑穗)
          ctx.strokeStyle = el.id === 'standard' ? q.colorHex : el.accentHex;
          ctx.lineWidth = 2;
          ctx.globalAlpha = 0.82;
          ctx.beginPath();
          ctx.moveTo(0, 38);
          ctx.quadraticCurveTo(-5, 45, -2, 51);
          ctx.moveTo(0, 38);
          ctx.quadraticCurveTo(5, 44, 3, 49);
          ctx.stroke();
          ctx.globalAlpha = 1;

          // Blade silhouette tailored to sword element
          const isHeavy = el.id === 'heavy';
          const halfW = isHeavy ? 8.2 : el.id === 'vampire' ? 6.2 : 5.4;
          const tipY = -48;
          const guardY = 18;

          // Outer glow for blade
          if (q.tier >= 2) {
            ctx.shadowColor = el.id === 'standard' ? q.glowHex : el.accentHex;
            ctx.shadowBlur = 4 + q.tier * 2;
          }

          // Left half of blade (bright specular edge)
          const bladeGradL = ctx.createLinearGradient(0, tipY, 0, guardY);
          bladeGradL.addColorStop(0, '#ffffff');
          bladeGradL.addColorStop(0.32, q.coreHex);
          bladeGradL.addColorStop(0.75, q.colorHex);
          bladeGradL.addColorStop(1, el.id === 'standard' ? q.glowHex : el.accentHex);

          const bladeGradR = ctx.createLinearGradient(0, tipY, 0, guardY);
          bladeGradR.addColorStop(0, q.coreHex);
          bladeGradR.addColorStop(0.45, q.colorHex);
          bladeGradR.addColorStop(1, '#1d3345');

          const traceBladeHalf = (side: -1 | 1) => {
            ctx.beginPath();
            ctx.moveTo(0, tipY);
            if (el.id === 'fire') {
              ctx.bezierCurveTo(side * (halfW + 1.5), -32, side * (halfW - 1.5), -18, side * (halfW + 1.6), -4);
              ctx.bezierCurveTo(side * (halfW - 1), 6, side * (halfW + 1), 12, side * (halfW * 0.85), guardY);
            } else if (el.id === 'thunder') {
              ctx.lineTo(side * (halfW + 1.4), -31);
              ctx.lineTo(side * (halfW - 1.2), -23);
              ctx.lineTo(side * (halfW + 1.8), -10);
              ctx.lineTo(side * (halfW - 1.0), 1);
              ctx.lineTo(side * (halfW * 0.92), guardY);
            } else if (el.id === 'vampire') {
              ctx.quadraticCurveTo(side * (halfW + 2.2), -26, side * (halfW * 0.72), -2);
              ctx.lineTo(side * (halfW + 1.5), 9);
              ctx.lineTo(side * (halfW * 0.8), guardY);
            } else if (isHeavy) {
              ctx.lineTo(side * (halfW * 0.92), -36);
              ctx.lineTo(side * halfW, guardY);
            } else {
              ctx.lineTo(side * (halfW * 0.78), -33);
              ctx.lineTo(side * halfW, 4);
              ctx.lineTo(side * (halfW * 0.84), guardY);
            }
            ctx.lineTo(0, guardY);
            ctx.closePath();
          };

          ctx.fillStyle = bladeGradL;
          traceBladeHalf(-1);
          ctx.fill();

          ctx.fillStyle = bladeGradR;
          traceBladeHalf(1);
          ctx.fill();

          ctx.shadowBlur = 0;

          // Center fuller ridge (剑脊流光)
          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = 0.88;
          ctx.lineWidth = isHeavy ? 2.0 : 1.3;
          ctx.beginPath();
          ctx.moveTo(0, tipY + 4);
          ctx.lineTo(0, guardY - 2);
          ctx.stroke();
          ctx.globalAlpha = 1;

          // Elemental rune accent along blade center
          if (el.id !== 'standard') {
            ctx.strokeStyle = el.accentHex;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            for (let y = -28; y <= 8; y += 12) {
              ctx.moveTo(-2.5, y);
              ctx.lineTo(0, y - 3);
              ctx.lineTo(2.5, y);
            }
            ctx.stroke();
          }

          // Ornate cloud-scroll crossguard (云纹剑格)
          const guardW = isHeavy ? 15 : 12.5;
          const guardGrad = ctx.createLinearGradient(-guardW, guardY, guardW, guardY);
          guardGrad.addColorStop(0, q.tier >= 4 ? '#ffd977' : '#8da9b8');
          guardGrad.addColorStop(0.5, q.tier >= 3 ? '#fff3c4' : '#e6f1f5');
          guardGrad.addColorStop(1, q.tier >= 4 ? '#c58222' : '#5b7688');
          ctx.fillStyle = guardGrad;
          ctx.beginPath();
          ctx.moveTo(-guardW, guardY + 1);
          ctx.quadraticCurveTo(-guardW * 0.55, guardY - 6, 0, guardY - 2);
          ctx.quadraticCurveTo(guardW * 0.55, guardY - 6, guardW, guardY + 1);
          ctx.quadraticCurveTo(guardW * 0.65, guardY + 6, 0, guardY + 4);
          ctx.quadraticCurveTo(-guardW * 0.65, guardY + 6, -guardW, guardY + 1);
          ctx.closePath();
          ctx.fill();

          // Center spirit jewel at guard
          ctx.fillStyle = el.id === 'standard' ? q.colorHex : el.accentHex;
          ctx.beginPath();
          ctx.arc(0, guardY + 1, 2.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(-0.8, guardY + 0.2, 0.9, 0, Math.PI * 2);
          ctx.fill();

          // Wrapped hilt (剑柄)
          ctx.fillStyle = '#1b2b38';
          ctx.fillRect(-2.6, guardY + 4, 5.2, 13);
          ctx.strokeStyle = q.tier >= 4 ? '#f3c65d' : '#8fb3c4';
          ctx.lineWidth = 1;
          for (let y = guardY + 6; y <= guardY + 15; y += 3) {
            ctx.beginPath();
            ctx.moveTo(-2.6, y);
            ctx.lineTo(2.6, y + 1.5);
            ctx.stroke();
          }

          // Pommel (剑首)
          ctx.fillStyle = q.tier >= 4 ? '#ffd859' : q.colorHex;
          ctx.beginPath();
          ctx.arc(0, guardY + 19, 3.6, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        });
      }
    }
  }

  private static drawCultivatorSprite(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    primaryHex: string,
    accentHex: string,
    robeHex: string,
    isBoss = false
  ): void {
    const cx = w / 2;
    const cy = h / 2;
    ctx.save();
    ctx.translate(cx, cy);

    // Subtle grounding halo
    const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 44);
    halo.addColorStop(0, primaryHex + '55');
    halo.addColorStop(0.6, primaryHex + '1a');
    halo.addColorStop(1, primaryHex + '00');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();

    // Flowing immortal silk ribbon (仙带)
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = isBoss ? 4.2 : 3;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(-14, 4);
    ctx.bezierCurveTo(-30, 14, -26, 28, -12, 30);
    ctx.moveTo(14, 4);
    ctx.bezierCurveTo(30, 14, 26, 28, 12, 30);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Wide Daoist robe sleeves / shoulders (top-down silhouette)
    const robeGrad = ctx.createRadialGradient(0, -4, 4, 0, 4, 28);
    robeGrad.addColorStop(0, primaryHex);
    robeGrad.addColorStop(0.55, robeHex);
    robeGrad.addColorStop(1, '#09111a');
    ctx.fillStyle = robeGrad;
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.bezierCurveTo(19, -15, 28, -2, 22, 16);
    ctx.quadraticCurveTo(10, 24, 0, 22);
    ctx.quadraticCurveTo(-10, 24, -22, 16);
    ctx.bezierCurveTo(-28, -2, -19, -15, 0, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crossed lapel trim (交领云纹)
    ctx.strokeStyle = '#fff5d6';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.lineTo(5, 9);
    ctx.moveTo(8, -8);
    ctx.lineTo(-2, 4);
    ctx.stroke();

    // Head & dark hair crown
    ctx.fillStyle = '#141a24';
    ctx.beginPath();
    ctx.arc(0, -2, 11.5, 0, Math.PI * 2);
    ctx.fill();

    // Hair bun & jade/gold hairpin (道冠玉簪)
    ctx.fillStyle = '#0c1018';
    ctx.beginPath();
    ctx.arc(0, -3, 6.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-10, -3);
    ctx.lineTo(10, -3);
    ctx.stroke();

    ctx.fillStyle = isBoss ? '#ffd859' : primaryHex;
    ctx.beginPath();
    ctx.arc(0, -3, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Boss crown spikes
    if (isBoss) {
      ctx.strokeStyle = '#ffd859';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private static bakeCultivators(scene: Phaser.Scene): void {
    for (const ch of CHARACTERS) {
      this.createCanvas(scene, getCultivatorTextureKey(ch.id), 96, 96, (ctx, w, h) => {
        this.drawCultivatorSprite(ctx, w, h, ch.primaryHex, ch.accentHex, ch.robeHex, false);
      });
    }

    const aiThemes = [
      { id: 'ai_0', primary: '#57c9a6', accent: '#d6f5e3', robe: '#163c37' },
      { id: 'ai_1', primary: '#5698f5', accent: '#d8eaff', robe: '#192b52' },
      { id: 'ai_2', primary: '#b57cff', accent: '#f0dbff', robe: '#331c54' },
      { id: 'ai_3', primary: '#f58c42', accent: '#ffe6c7', robe: '#4f2414' },
      { id: 'ai_4', primary: '#e85d75', accent: '#ffd9e0', robe: '#4a1728' },
      { id: 'ai_5', primary: '#83b8c9', accent: '#e3f4fa', robe: '#1f3542' },
    ];
    for (const theme of aiThemes) {
      this.createCanvas(scene, getCultivatorTextureKey(theme.id), 96, 96, (ctx, w, h) => {
        this.drawCultivatorSprite(ctx, w, h, theme.primary, theme.accent, theme.robe, false);
      });
    }

    this.createCanvas(scene, getCultivatorTextureKey('boss'), 112, 112, (ctx, w, h) => {
      this.drawCultivatorSprite(ctx, w, h, '#ff4d6d', '#ffd859', '#4a0f1f', true);
    });
  }

  private static bakeFormationRings(scene: Phaser.Scene): void {
    this.createCanvas(scene, 'formation_bagua', 256, 256, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.save();
      ctx.translate(cx, cy);

      // Outer rune ring
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 116, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([12, 8]);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, 104, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Inner ring
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 68, 0, Math.PI * 2);
      ctx.stroke();

      // 8 Bagua trigram glyphs around perimeter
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
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 2.2;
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

      // 8-petal lotus star lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 32, Math.sin(a) * 32);
        ctx.lineTo(Math.cos(a) * 68, Math.sin(a) * 68);
        ctx.stroke();
      }

      ctx.restore();
    });
  }

  private static bakeLandmarks(scene: Phaser.Scene): void {
    // Ancient Sword Tomb (古剑冢)
    this.createCanvas(scene, 'landmark_tomb', 140, 140, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 66);
      glow.addColorStop(0, 'rgba(94, 240, 228, 0.55)');
      glow.addColorStop(0.55, 'rgba(245, 200, 96, 0.2)');
      glow.addColorStop(1, 'rgba(94, 240, 228, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 66, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffd86b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 38, 0, Math.PI * 2);
      ctx.stroke();

      // Stone altar octagon
      ctx.fillStyle = '#182b3a';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        const px = cx + Math.cos(a) * 30;
        const py = cy + Math.sin(a) * 30;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Central spirit sword silhouette planted in stone
      ctx.fillStyle = '#fff5cc';
      ctx.fillRect(cx - 2.5, cy - 26, 5, 36);
      ctx.fillStyle = '#f5c65c';
      ctx.fillRect(cx - 12, cy - 8, 24, 5);
    });

    // Spirit Treasure Chest (秘境神匣)
    this.createCanvas(scene, 'landmark_chest', 96, 96, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const glow = ctx.createRadialGradient(cx, cy, 6, cx, cy, 44);
      glow.addColorStop(0, 'rgba(255, 216, 89, 0.72)');
      glow.addColorStop(0.6, 'rgba(255, 158, 61, 0.22)');
      glow.addColorStop(1, 'rgba(255, 158, 61, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 44, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#5a1e24';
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
    // Soft luminous spark
    this.createCanvas(scene, 'vfx_spark', 32, 32, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, 14);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.4, 'rgba(255,255,255,0.65)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
    });

    // Sword-qi crescent slash wave
    this.createCanvas(scene, 'vfx_slash', 64, 64, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.save();
      ctx.translate(cx, cy);
      const grad = ctx.createRadialGradient(0, 6, 8, 0, 0, 30);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.62, 'rgba(255,255,255,0.2)');
      grad.addColorStop(0.86, 'rgba(255,255,255,0.95)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 4, 29, Math.PI * 1.15, Math.PI * 1.85);
      ctx.arc(0, 14, 24, Math.PI * 1.85, Math.PI * 1.15, true);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // Expanding shockwave / breakthrough ring
    this.createCanvas(scene, 'vfx_ring', 128, 128, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 56, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, 52, 0, Math.PI * 2);
      ctx.stroke();
    });
  }
}
