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
   * Lush painterly comic-style emerald Wulin meadow (阳光青翠草坪 + 墨线草簇 + 野花 + 碎石)
   */
  private static bakeArenaTile(scene: Phaser.Scene): void {
    this.createCanvas(scene, 'arena_tile', 512, 512, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#5fb05c');
      grad.addColorStop(0.5, '#55a356');
      grad.addColorStop(1, '#61b35d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Warm cel-shaded sunlit & soft-shade lawn patches
      const patches = [
        { x: 96, y: 88, r: 105, c: 'rgba(154, 224, 118, 0.24)' },
        { x: 356, y: 150, r: 118, c: 'rgba(48, 116, 62, 0.16)' },
        { x: 210, y: 340, r: 126, c: 'rgba(162, 230, 122, 0.22)' },
        { x: 430, y: 410, r: 96, c: 'rgba(44, 108, 58, 0.16)' },
        { x: 64, y: 430, r: 90, c: 'rgba(146, 216, 112, 0.2)' },
      ];
      for (const p of patches) {
        const g = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, p.r);
        g.addColorStop(0, p.c);
        g.addColorStop(1, 'rgba(85, 163, 86, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Scattered mossy flagstone stepping stones
      const stones = [
        { x: 118, y: 218, rx: 22, ry: 13, rot: 0.18 },
        { x: 154, y: 242, rx: 14, ry: 9, rot: -0.25 },
        { x: 382, y: 318, rx: 24, ry: 14, rot: -0.14 },
        { x: 418, y: 298, rx: 12, ry: 8, rot: 0.36 },
      ];
      for (const st of stones) {
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.rotate(st.rot);
        ctx.fillStyle = 'rgba(28, 70, 38, 0.22)';
        ctx.beginPath();
        ctx.ellipse(2, 4, st.rx, st.ry, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#a9b8a4';
        ctx.strokeStyle = 'rgba(42, 74, 52, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, st.rx, st.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(240, 248, 232, 0.42)';
        ctx.beginPath();
        ctx.ellipse(-st.rx * 0.24, -st.ry * 0.24, st.rx * 0.45, st.ry * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Stylized ink-comic grass tufts
      ctx.lineCap = 'round';
      for (let i = 0; i < 64; i++) {
        const gx = ((i * 73 + 29) % 484) + 14;
        const gy = ((i * 137 + 41) % 484) + 14;
        const isLight = i % 3 === 0;
        ctx.strokeStyle = isLight ? 'rgba(170, 236, 134, 0.62)' : 'rgba(38, 98, 52, 0.44)';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx - 4, gy - 8, gx - 7, gy - 11);
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + 1, gy - 9, gx + 1, gy - 13);
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + 5, gy - 7, gx + 7, gy - 10);
        ctx.stroke();
      }

      // Tiny meadow flowers & fallen petals
      for (let i = 0; i < 20; i++) {
        const fx = ((i * 113 + 57) % 480) + 16;
        const fy = ((i * 179 + 23) % 480) + 16;
        ctx.fillStyle = i % 3 === 0 ? '#ffc8d9' : i % 3 === 1 ? '#fff6ba' : '#ffffff';
        ctx.beginPath();
        ctx.arc(fx, fy, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f2b035';
        ctx.beginPath();
        ctx.arc(fx, fy, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  /**
   * Central Carved Stone Wulin Taiji Martial-Arts Arena (青石太极演武台)
   */
  private static bakeWulinPlaza(scene: Phaser.Scene): void {
    this.createCanvas(scene, 'wulin_plaza', 512, 512, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.save();
      ctx.translate(cx, cy);

      // Soft grassy border shadow
      const shadow = ctx.createRadialGradient(0, 0, 175, 0, 0, 250);
      shadow.addColorStop(0, 'rgba(24, 62, 34, 0.4)');
      shadow.addColorStop(1, 'rgba(24, 62, 34, 0)');
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.arc(0, 0, 250, 0, Math.PI * 2);
      ctx.fill();

      // Warm carved sandstone-jade octagonal arena
      const stoneGrad = ctx.createRadialGradient(-30, -30, 15, 0, 0, 224);
      stoneGrad.addColorStop(0, '#efe8d5');
      stoneGrad.addColorStop(0.65, '#d4ceb8');
      stoneGrad.addColorStop(1, '#a3ae97');
      ctx.fillStyle = stoneGrad;
      ctx.strokeStyle = '#5d6b59';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, 218, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Stone slab rings & joints
      ctx.strokeStyle = 'rgba(72, 88, 70, 0.28)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 96, Math.sin(a) * 96);
        ctx.lineTo(Math.cos(a) * 214, Math.sin(a) * 214);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 156, 0, Math.PI * 2);
      ctx.stroke();

      // Crimson-gold inner ceremonial ring
      ctx.strokeStyle = 'rgba(186, 56, 42, 0.42)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 108, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(196, 146, 52, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 98, 0, Math.PI * 2);
      ctx.stroke();

      // Engraved Taiji symbol
      const r = 82;
      ctx.save();
      ctx.globalAlpha = 0.56;
      ctx.fillStyle = '#f8f3e4';
      ctx.beginPath();
      ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
      ctx.arc(0, r / 2, r / 2, Math.PI / 2, -Math.PI / 2, true);
      ctx.arc(0, -r / 2, r / 2, Math.PI / 2, -Math.PI / 2, false);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#5c7263';
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI / 2, -Math.PI / 2);
      ctx.arc(0, -r / 2, r / 2, -Math.PI / 2, Math.PI / 2, true);
      ctx.arc(0, r / 2, r / 2, -Math.PI / 2, Math.PI / 2, false);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#5c7263';
      ctx.beginPath();
      ctx.arc(0, -r / 2, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8f3e4';
      ctx.beginPath();
      ctx.arc(0, r / 2, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
    });
  }

  /**
   * 2.5D Comic-Ink Wulin Scenery: Upright Bamboo Grove, Peach Blossom Tree, Lotus Pond, Martial Banner, Stone Stele
   */
  private static bakeSceneryProps(scene: Phaser.Scene): void {
    // 1. 2.5D Upright Bamboo Clump (立面翠竹丛)
    this.createCanvas(scene, 'prop_bamboo', 132, 152, (ctx, w, h) => {
      const cx = w / 2;
      const baseY = h - 24;
      // Ground shadow
      ctx.fillStyle = 'rgba(20, 56, 30, 0.3)';
      ctx.beginPath();
      ctx.ellipse(cx + 4, baseY + 4, 42, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Bamboo stalks rising upright
      const stalks = [
        { x: -16, h: 86, lean: -6 },
        { x: 16, h: 80, lean: 7 },
        { x: 0, h: 102, lean: -2 },
      ];
      for (const s of stalks) {
        ctx.strokeStyle = '#1b4729';
        ctx.lineWidth = 9.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx + s.x, baseY);
        ctx.quadraticCurveTo(cx + s.x + s.lean * 0.4, baseY - s.h * 0.5, cx + s.x + s.lean, baseY - s.h);
        ctx.stroke();

        ctx.strokeStyle = '#52b35d';
        ctx.lineWidth = 5.6;
        ctx.stroke();

        // Bamboo joints
        ctx.strokeStyle = '#d2f5a6';
        ctx.lineWidth = 2;
        for (let k = 1; k <= 3; k++) {
          const t = k * 0.26;
          const jx = cx + s.x + s.lean * t;
          const jy = baseY - s.h * t;
          ctx.beginPath();
          ctx.moveTo(jx - 4.5, jy);
          ctx.lineTo(jx + 4.5, jy);
          ctx.stroke();
        }
      }

      // Lush cel-shaded bamboo leaf clusters at crown
      const drawLeaf = (x: number, y: number, ang: number, len: number, col: string) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.fillStyle = col;
        ctx.strokeStyle = '#194225';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(len * 0.5, -7, len, 0);
        ctx.quadraticCurveTo(len * 0.5, 7, 0, 0);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };
      const clusters = [
        { x: cx - 18, y: baseY - 76, col: '#2f8245' },
        { x: cx + 18, y: baseY - 70, col: '#3a944e' },
        { x: cx, y: baseY - 94, col: '#5dc263' },
      ];
      for (const cl of clusters) {
        for (let a = -2.4; a <= 0.6; a += 0.6) {
          drawLeaf(cl.x, cl.y, a, 28, cl.col);
        }
        drawLeaf(cl.x, cl.y - 4, -1.5, 26, '#8ae077');
      }
    });

    // 2. 2.5D Upright Peach Blossom Tree (立面武林桃花树)
    this.createCanvas(scene, 'prop_peach', 160, 172, (ctx, w, h) => {
      const cx = w / 2;
      const baseY = h - 22;
      ctx.fillStyle = 'rgba(20, 56, 30, 0.3)';
      ctx.beginPath();
      ctx.ellipse(cx + 4, baseY + 4, 48, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      // Gnarled brown wood trunk & branches
      ctx.fillStyle = '#6e452c';
      ctx.strokeStyle = '#2e1b10';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 12, baseY + 2);
      ctx.quadraticCurveTo(cx - 7, baseY - 26, cx - 18, baseY - 56);
      ctx.lineTo(cx - 8, baseY - 62);
      ctx.quadraticCurveTo(cx, baseY - 42, cx + 12, baseY - 60);
      ctx.lineTo(cx + 20, baseY - 52);
      ctx.quadraticCurveTo(cx + 8, baseY - 26, cx + 13, baseY + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Rich layered comic pink blossom puffs
      const puffs = [
        { x: -28, y: -74, r: 28, c: '#df6c94' },
        { x: 28, y: -72, r: 27, c: '#e8789e' },
        { x: -16, y: -98, r: 29, c: '#f28eb0' },
        { x: 18, y: -96, r: 28, c: '#f79ab9' },
        { x: 0, y: -82, r: 32, c: '#ffb3cd' },
        { x: 0, y: -108, r: 25, c: '#ffc4d9' },
      ];
      for (const p of puffs) {
        ctx.fillStyle = p.c;
        ctx.strokeStyle = '#8f3154';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx + p.x, baseY + p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 244, 248, 0.5)';
        ctx.beginPath();
        ctx.arc(cx + p.x - p.r * 0.26, baseY + p.y - p.r * 0.26, p.r * 0.38, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 3. Jade Lotus Pond (碧玉荷花池)
    this.createCanvas(scene, 'prop_pond', 220, 160, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      // Outer stone rim
      ctx.fillStyle = '#9aa896';
      ctx.strokeStyle = '#3c5242';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 98, 66, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Clear celadon water
      const waterGrad = ctx.createRadialGradient(cx - 18, cy - 12, 10, cx, cy, 92);
      waterGrad.addColorStop(0, '#62d9cf');
      waterGrad.addColorStop(0.65, '#33a69f');
      waterGrad.addColorStop(1, '#207573');
      ctx.fillStyle = waterGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 88, 56, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle water ripples
      ctx.strokeStyle = 'rgba(232, 255, 250, 0.35)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx - 16, cy - 8, 28, 14, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny orange koi fish silhouette
      ctx.fillStyle = '#ff7b3b';
      ctx.beginPath();
      ctx.ellipse(cx + 22, cy + 12, 10, 4.5, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Lily pads & pink lotus flowers
      const pads = [
        { x: cx - 36, y: cy + 12, r: 18, lotus: true },
        { x: cx + 38, y: cy - 16, r: 16, lotus: true },
        { x: cx - 10, y: cy + 28, r: 14, lotus: false },
        { x: cx + 14, y: cy - 26, r: 15, lotus: false },
      ];
      for (const pad of pads) {
        ctx.fillStyle = '#329954';
        ctx.strokeStyle = '#1b5730';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(pad.x, pad.y);
        ctx.arc(pad.x, pad.y, pad.r, 0.25, Math.PI * 2 - 0.25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (pad.lotus) {
          ctx.fillStyle = '#ff9ec2';
          ctx.strokeStyle = '#9e2e58';
          ctx.lineWidth = 1.2;
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            ctx.beginPath();
            ctx.ellipse(pad.x + Math.cos(a) * 5, pad.y + Math.sin(a) * 5, 5, 3, a, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.fillStyle = '#ffe066';
          ctx.beginPath();
          ctx.arc(pad.x, pad.y, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });

    // 4. Wulin Martial Arts Crimson Banner (武林大会红幡)
    this.createCanvas(scene, 'prop_banner', 84, 132, (ctx, w, h) => {
      const cx = w / 2 - 8;
      const baseY = h - 18;
      ctx.fillStyle = 'rgba(20, 56, 30, 0.3)';
      ctx.beginPath();
      ctx.ellipse(cx + 8, baseY + 4, 22, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Stone base
      ctx.fillStyle = '#b4beb0';
      ctx.strokeStyle = '#334538';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - 12, baseY - 8, 24, 12, 4);
      ctx.fill();
      ctx.stroke();

      // Wooden pole
      ctx.fillStyle = '#6e452c';
      ctx.fillRect(cx - 3, 14, 6, baseY - 20);
      ctx.strokeRect(cx - 3, 14, 6, baseY - 20);

      // Golden spear finial
      ctx.fillStyle = '#ffd45e';
      ctx.beginPath();
      ctx.arc(cx, 13, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Billowing crimson-gold martial banner
      ctx.fillStyle = '#cf2e2a';
      ctx.strokeStyle = '#5c1412';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx + 3, 22);
      ctx.quadraticCurveTo(cx + 26, 20, cx + 44, 28);
      ctx.quadraticCurveTo(cx + 34, 48, cx + 42, 70);
      ctx.quadraticCurveTo(cx + 22, 66, cx + 3, 72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Gold trim & bold ink emblem
      ctx.strokeStyle = '#ffd96e';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(cx + 8, 28, 26, 36);
      ctx.fillStyle = '#fff5cc';
      ctx.font = 'bold 20px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('武', cx + 21, 47);
    });

    // 5. Ancient Sword Stele (古武林剑碑)
    this.createCanvas(scene, 'prop_stele', 96, 110, (ctx, w, h) => {
      const cx = w / 2;
      const baseY = h - 18;
      ctx.fillStyle = 'rgba(20, 54, 28, 0.32)';
      ctx.beginPath();
      ctx.ellipse(cx + 4, baseY + 4, 28, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#b4beb0';
      ctx.strokeStyle = '#334538';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(cx - 24, baseY - 12, 48, 16, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#dce3d6';
      ctx.beginPath();
      ctx.roundRect(cx - 16, baseY - 64, 32, 54, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#b82e28';
      ctx.font = 'bold 22px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('剑', cx, baseY - 37);
    });
  }

  /**
   * 7-Tier × 7-Type Cel-Shaded Wulin Weapons Bakery (刀剑双绝!)
   * Sabers/Daos: saber (雁翎弯刀), heavy (九环重刀带金环), ice (玄冰月牙刀), fire (离火烈焰刀), vampire (幽冥血月刃)
   * Swords/Jians: standard (青锋宝剑), thunder (九霄雷剑)
   * All dramatically evolve across Tiers 0 -> 6 in size, silhouette complexity, crossguard wings & halo!
   */
  private static bakeSwords(scene: Phaser.Scene): void {
    const saberElements = new Set<SwordElement>(['saber', 'heavy', 'ice', 'fire', 'vampire']);

    for (const q of QUALITIES) {
      for (const el of SWORD_TYPE_LIST) {
        const key = getSwordTextureKey(q.tier, el.id);
        this.createCanvas(scene, key, 76, 128, (ctx, w, h) => {
          const cx = w / 2;
          const cy = h / 2 + 4;
          ctx.save();
          ctx.translate(cx, cy);

          const tier = q.tier;
          const isSaber = saberElements.has(el.id);
          const isHeavy = el.id === 'heavy';
          const tipY = [-36, -42, -46, -50, -54, -57, -60][tier];
          const guardY = [15, 16, 17, 18, 19, 20, 20][tier];
          const baseHalfW = [4.0, 4.9, 5.8, 6.7, 7.6, 8.4, 9.2][tier];

          // 1. Progressive aura halo (clean for tier 0-1, vivid cel-glow for tier 2-6)
          if (tier >= 2) {
            const auraRx = 11 + tier * 3.0;
            const auraRy = 34 + tier * 4.6;
            const auraGrad = ctx.createRadialGradient(0, -12, 2, 0, -12, auraRy);
            auraGrad.addColorStop(0, q.glowHex + (tier >= 5 ? 'e0' : tier >= 3 ? 'aa' : '66'));
            auraGrad.addColorStop(0.55, q.glowHex + (tier >= 4 ? '55' : '22'));
            auraGrad.addColorStop(1, q.glowHex + '00');
            ctx.fillStyle = auraGrad;
            ctx.beginPath();
            ctx.ellipse(0, -12, auraRx, auraRy, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // 2. Sacred golden/crimson halo ring for Immortal (5) & Divine (6)
          if (tier >= 5) {
            ctx.save();
            ctx.strokeStyle = tier === 6 ? '#ffe47a' : '#ff7b9a';
            ctx.lineWidth = tier === 6 ? 2.8 : 2.2;
            ctx.beginPath();
            ctx.arc(0, guardY - 4, tier === 6 ? 21 : 16, 0, Math.PI * 2);
            ctx.stroke();
            if (tier === 6) {
              ctx.setLineDash([4, 4]);
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.arc(0, guardY - 4, 26, 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);
            }
            ctx.restore();
          }

          // 3. Flowing martial silk sash / pommel cloth (刀彩 / 剑穗)
          if (tier >= 1 || isSaber) {
            ctx.strokeStyle = isSaber && tier <= 1 ? '#df3b35' : el.id === 'standard' ? q.colorHex : el.accentHex;
            ctx.lineWidth = isSaber ? 3.0 : tier >= 4 ? 2.6 : 1.9;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(0, guardY + 18);
            ctx.quadraticCurveTo(-5 - tier * 0.8, guardY + 25, -3 - tier * 0.6, guardY + 32 + tier);
            if (tier >= 3 || isHeavy) {
              ctx.moveTo(0, guardY + 18);
              ctx.quadraticCurveTo(5 + tier * 0.7, guardY + 24, 3 + tier * 0.5, guardY + 30 + tier);
            }
            ctx.stroke();
          }

          // 4. DISTINCT WEAPON SILHOUETTE: Curved Chinese Daos (刀) vs Double-Edged Jians (剑)!
          const traceBlade = () => {
            ctx.beginPath();
            if (isHeavy) {
              // 九环重刀 (Massive Wide-Bellied Wulin Cleaver Broadsword!)
              const bw = baseHalfW * 1.48;
              ctx.moveTo(-bw * 0.55, guardY);
              ctx.lineTo(-bw * 0.62, tipY + 14);
              ctx.quadraticCurveTo(-bw * 0.4, tipY - 2, bw * 0.35, tipY + 2);
              ctx.quadraticCurveTo(bw * 1.38, tipY + 18, bw * 1.15, -4);
              ctx.quadraticCurveTo(bw * 0.92, 10, bw * 0.62, guardY);
              ctx.closePath();
            } else if (el.id === 'saber') {
              // 雁翎弯刀 (Sleek Curved Single-Edged Wulin Saber!)
              const bw = baseHalfW * 1.18;
              ctx.moveTo(-bw * 0.48, guardY);
              ctx.quadraticCurveTo(-bw * 0.72, -6, -bw * 0.12, tipY + 6);
              ctx.lineTo(bw * 0.42, tipY);
              ctx.quadraticCurveTo(bw * 1.24, tipY * 0.35, bw * 0.92, 2);
              ctx.quadraticCurveTo(bw * 0.72, 12, bw * 0.48, guardY);
              ctx.closePath();
            } else if (el.id === 'ice') {
              // 玄冰月牙刀 (Crescent Frost Crystal Saber!)
              const bw = baseHalfW * 1.24;
              ctx.moveTo(-bw * 0.4, guardY);
              ctx.quadraticCurveTo(-bw * 0.92, -10, bw * 0.38, tipY);
              ctx.quadraticCurveTo(bw * 1.42, tipY * 0.35, bw * 0.85, 4);
              ctx.lineTo(bw * 0.5, guardY);
              ctx.closePath();
            } else if (el.id === 'fire') {
              // 离火烈焰刀 (Serrated Flame Ghost-Head Broad-Dao!)
              const bw = baseHalfW * 1.32;
              ctx.moveTo(-bw * 0.52, guardY);
              ctx.lineTo(-bw * 0.6, tipY + 12);
              ctx.lineTo(bw * 0.15, tipY);
              ctx.lineTo(bw * 1.25, tipY + 18);
              ctx.lineTo(bw * 0.85, tipY + 28);
              ctx.lineTo(bw * 1.32, -4);
              ctx.lineTo(bw * 0.85, 6);
              ctx.lineTo(bw * 0.6, guardY);
              ctx.closePath();
            } else if (el.id === 'vampire') {
              // 幽冥血月刃 (Hooked Crescent Demon Blade!)
              const bw = baseHalfW * 1.28;
              ctx.moveTo(-bw * 0.42, guardY);
              ctx.quadraticCurveTo(-bw * 0.85, -14, bw * 0.48, tipY);
              ctx.quadraticCurveTo(bw * 0.75, tipY + 18, bw * 1.32, -8);
              ctx.lineTo(bw * 0.65, 2);
              ctx.lineTo(bw * 0.98, 12);
              ctx.lineTo(bw * 0.45, guardY);
              ctx.closePath();
            } else if (el.id === 'thunder') {
              // 九霄雷剑 (Jagged Lightning Jian)
              const hw = baseHalfW * 1.05;
              ctx.moveTo(0, tipY);
              ctx.lineTo(hw + 2.0, tipY * 0.65);
              ctx.lineTo(hw - 1.4, tipY * 0.45);
              ctx.lineTo(hw + 2.4, tipY * 0.2);
              ctx.lineTo(hw - 1.2, 2);
              ctx.lineTo(hw * 0.92, guardY);
              ctx.lineTo(-hw * 0.92, guardY);
              ctx.lineTo(-hw + 1.2, 2);
              ctx.lineTo(-hw - 2.4, tipY * 0.2);
              ctx.lineTo(-hw + 1.4, tipY * 0.45);
              ctx.lineTo(-hw - 2.0, tipY * 0.65);
              ctx.closePath();
            } else {
              // 青锋宝剑 (7-Tier Evolving Symmetrical Jian)
              const hw = baseHalfW;
              ctx.moveTo(0, tipY);
              if (tier === 0) {
                ctx.lineTo(hw, tipY + 9);
                ctx.lineTo(hw * 0.9, guardY);
                ctx.lineTo(-hw * 0.9, guardY);
                ctx.lineTo(-hw, tipY + 9);
              } else if (tier <= 2) {
                ctx.quadraticCurveTo(hw * 1.18, tipY * 0.46, hw * 0.86, guardY);
                ctx.lineTo(-hw * 0.86, guardY);
                ctx.quadraticCurveTo(-hw * 1.18, tipY * 0.46, 0, tipY);
              } else if (tier <= 4) {
                ctx.lineTo(hw * 0.96, tipY + 14);
                ctx.lineTo(hw * 1.28, -10);
                ctx.lineTo(hw * 0.86, 2);
                ctx.lineTo(hw * 0.96, guardY);
                ctx.lineTo(-hw * 0.96, guardY);
                ctx.lineTo(-hw * 0.86, 2);
                ctx.lineTo(-hw * 1.28, -10);
                ctx.lineTo(-hw * 0.96, tipY + 14);
              } else {
                ctx.lineTo(hw * 0.96, tipY + 14);
                ctx.lineTo(hw * 1.38, -22);
                ctx.lineTo(hw * 0.92, -10);
                ctx.lineTo(hw * 1.46, 4);
                ctx.lineTo(hw, guardY);
                ctx.lineTo(-hw, guardY);
                ctx.lineTo(-hw * 1.46, 4);
                ctx.lineTo(-hw * 0.92, -10);
                ctx.lineTo(-hw * 1.38, -22);
                ctx.lineTo(-hw * 0.96, tipY + 14);
              }
              ctx.closePath();
            }
          };

          // Bold comic dark-ink outline
          traceBlade();
          ctx.lineJoin = 'round';
          ctx.strokeStyle = '#191410';
          ctx.lineWidth = tier === 0 ? 3.0 : 3.8;
          ctx.stroke();

          // Crisp cel-shaded two-tone fill
          const bladeGrad = ctx.createLinearGradient(-baseHalfW * 1.4, tipY, baseHalfW * 1.4, guardY);
          if (tier === 0) {
            bladeGrad.addColorStop(0, '#eef4f7');
            bladeGrad.addColorStop(0.55, '#c6d1d9');
            bladeGrad.addColorStop(1, '#8596a3');
          } else {
            bladeGrad.addColorStop(0, '#ffffff');
            bladeGrad.addColorStop(0.28, q.coreHex);
            bladeGrad.addColorStop(0.7, q.colorHex);
            bladeGrad.addColorStop(1, el.id === 'standard' || el.id === 'saber' ? q.glowHex : el.accentHex);
          }
          ctx.fillStyle = bladeGrad;
          ctx.fill();

          // Hard cel-shading razor edge highlight (gives genuine anime/comic blade sharpness!)
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = tier >= 4 ? 2.6 : 1.7;
          ctx.beginPath();
          if (isSaber) {
            ctx.moveTo(baseHalfW * 0.45, tipY + 5);
            ctx.quadraticCurveTo(baseHalfW * 1.15, -8, baseHalfW * 0.45, guardY - 3);
          } else {
            ctx.moveTo(0, tipY + 5);
            ctx.lineTo(0, guardY - 3);
          }
          ctx.stroke();

          // Iconic Golden Rings along the spine of 九环重刀 (heavy)!
          if (isHeavy) {
            const ringCount = tier >= 4 ? 4 : 3;
            for (let k = 0; k < ringCount; k++) {
              const ry = tipY + 20 + k * 14;
              const rx = -baseHalfW * 0.95 - 2;
              ctx.strokeStyle = '#191410';
              ctx.lineWidth = 4.2;
              ctx.beginPath();
              ctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
              ctx.stroke();
              ctx.strokeStyle = '#ffd859';
              ctx.lineWidth = 2.0;
              ctx.beginPath();
              ctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
              ctx.stroke();
            }
          }

          // 5. Crossguard (Round Disc 刀镡 for Sabers, Tier-Progressive Winged Guards for High Tiers!)
          const guardW = [9.5, 12, 14.5, 18, 21.5, 25, 28][tier] * (isHeavy ? 1.08 : 1);
          const guardGrad = ctx.createLinearGradient(-guardW, guardY, guardW, guardY);
          if (tier === 0) {
            guardGrad.addColorStop(0, '#78848c');
            guardGrad.addColorStop(0.5, '#bcc8cf');
            guardGrad.addColorStop(1, '#546069');
          } else {
            guardGrad.addColorStop(0, '#f7cf60');
            guardGrad.addColorStop(0.5, '#fff9db');
            guardGrad.addColorStop(1, '#b57114');
          }
          ctx.fillStyle = guardGrad;
          ctx.strokeStyle = '#191410';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          if (isSaber && tier <= 2) {
            // Classic Wulin disc saber guard (圆盘刀镡)
            ctx.ellipse(0, guardY + 1, guardW * 0.85, 4.2, 0, 0, Math.PI * 2);
          } else if (tier === 0) {
            ctx.roundRect(-guardW, guardY - 2, guardW * 2, 5, 2);
          } else if (tier <= 2) {
            ctx.moveTo(-guardW, guardY - 3);
            ctx.quadraticCurveTo(0, guardY + 6, guardW, guardY - 3);
            ctx.quadraticCurveTo(0, guardY + 1, -guardW, guardY - 3);
            ctx.closePath();
          } else if (tier <= 4) {
            ctx.moveTo(-guardW, guardY - 7);
            ctx.quadraticCurveTo(-guardW * 0.45, guardY - 2, 0, guardY - 5);
            ctx.quadraticCurveTo(guardW * 0.45, guardY - 2, guardW, guardY - 7);
            ctx.lineTo(guardW * 0.72, guardY + 4);
            ctx.quadraticCurveTo(0, guardY + 7, -guardW * 0.72, guardY + 4);
            ctx.closePath();
          } else {
            ctx.moveTo(-guardW, guardY - 12);
            ctx.quadraticCurveTo(-guardW * 0.55, guardY - 2, 0, guardY - 7);
            ctx.quadraticCurveTo(guardW * 0.55, guardY - 2, guardW, guardY - 12);
            ctx.lineTo(guardW * 0.86, guardY - 1);
            ctx.lineTo(guardW * 0.96, guardY + 6);
            ctx.quadraticCurveTo(0, guardY + 9, -guardW * 0.96, guardY + 6);
            ctx.lineTo(-guardW * 0.86, guardY - 1);
            ctx.closePath();
          }
          ctx.fill();
          ctx.stroke();

          if (tier >= 2) {
            ctx.fillStyle = el.id === 'standard' || el.id === 'saber' ? q.colorHex : el.accentHex;
            ctx.beginPath();
            ctx.arc(0, guardY + 1, tier >= 5 ? 4.2 : 3.0, 0, Math.PI * 2);
            ctx.fill();
          }

          // 6. Hilt & Ring Pommel (刀环 / 剑首)
          const hiltLen = tier === 0 ? 10 : 12 + Math.floor(tier * 0.6);
          ctx.fillStyle = isSaber ? '#7a1f1c' : '#24362e';
          ctx.strokeStyle = '#191410';
          ctx.lineWidth = 1.7;
          ctx.fillRect(-2.8, guardY + 4, 5.6, hiltLen);
          ctx.strokeRect(-2.8, guardY + 4, 5.6, hiltLen);

          if (isSaber) {
            // Iconic Saber Ring Pommel (环首刀环)
            ctx.strokeStyle = '#191410';
            ctx.lineWidth = 4.2;
            ctx.beginPath();
            ctx.arc(0, guardY + 6 + hiltLen, 4.6, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = tier === 0 ? '#b6c4cc' : '#ffd859';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.arc(0, guardY + 6 + hiltLen, 4.6, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.fillStyle = tier === 0 ? '#9aa9b3' : tier >= 4 ? '#ffd84d' : '#ddb458';
            ctx.beginPath();
            ctx.arc(0, guardY + 5 + hiltLen, tier >= 5 ? 4.4 : 3.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

          ctx.restore();
        });
      }
    }
  }

  /**
   * 2.5D Upright Comic-Ink Q-Version Wulin Heroes (正面微俯视国漫Q版大侠!)
   */
  private static drawCultivatorSprite(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    primaryHex: string,
    accentHex: string,
    robeHex: string,
    style: 'hat' | 'ribbon' | 'crown' | 'wild' | 'boss'
  ): void {
    const cx = w / 2;
    const footY = h - 18;
    const isBoss = style === 'boss';
    ctx.save();

    // 1. Crisp grounded meadow drop shadow under boots
    ctx.fillStyle = 'rgba(16, 48, 24, 0.38)';
    ctx.beginPath();
    ctx.ellipse(cx, footY + 3, isBoss ? 30 : 24, isBoss ? 12 : 9.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Fluttering back cape / ribbon behind hero
    ctx.fillStyle = style === 'boss' ? '#9e1929' : accentHex;
    ctx.strokeStyle = '#1b1612';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 14, footY - 34);
    ctx.quadraticCurveTo(cx - 32, footY - 14, cx - 22, footY - 2);
    ctx.lineTo(cx - 8, footY - 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + 14, footY - 34);
    ctx.quadraticCurveTo(cx + 32, footY - 14, cx + 22, footY - 2);
    ctx.lineTo(cx + 8, footY - 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3. Martial-arts boots
    ctx.fillStyle = '#241f1c';
    ctx.strokeStyle = '#14100d';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx - 8, footY - 2, 6.5, 4.5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 8, footY - 2, 6.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4. Layered cross-collar Wulin robe (交领汉服劲装)
    const robeGrad = ctx.createLinearGradient(cx, footY - 46, cx, footY - 4);
    robeGrad.addColorStop(0, primaryHex);
    robeGrad.addColorStop(1, robeHex);
    ctx.fillStyle = robeGrad;
    ctx.strokeStyle = '#1b1612';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 13, footY - 40);
    ctx.lineTo(cx + 13, footY - 40);
    ctx.quadraticCurveTo(cx + 22, footY - 22, cx + 19, footY - 6);
    ctx.quadraticCurveTo(cx, footY - 1, cx - 19, footY - 6);
    ctx.quadraticCurveTo(cx - 22, footY - 22, cx - 13, footY - 40);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp white-gold inner lapel V-trim & waist sash
    ctx.strokeStyle = '#fff6dc';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 9, footY - 40);
    ctx.lineTo(cx + 4, footY - 24);
    ctx.moveTo(cx + 9, footY - 40);
    ctx.lineTo(cx - 1, footY - 28);
    ctx.stroke();

    // Waist belt + jade/gold buckle
    ctx.fillStyle = '#241d19';
    ctx.fillRect(cx - 15, footY - 24, 30, 6);
    ctx.strokeStyle = '#1b1612';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(cx - 15, footY - 24, 30, 6);
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.roundRect(cx - 4.5, footY - 25, 9, 8, 2);
    ctx.fill();
    ctx.stroke();

    // 5. Heroic Chibi Head & Expressive Eyes
    const headY = footY - 56;
    ctx.fillStyle = '#ffe5ca';
    ctx.strokeStyle = '#1b1612';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, headY, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Warm cheek tint
    ctx.fillStyle = 'rgba(242, 126, 126, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx - 9.5, headY + 4, 3.6, 2.2, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 9.5, headY + 4, 3.6, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sharp determined comic eyes with catchlight!
    const drawEye = (ex: number) => {
      ctx.fillStyle = '#181414';
      ctx.beginPath();
      ctx.ellipse(ex, headY + 1, 2.6, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 0.8, headY - 0.4, 1.1, 0, Math.PI * 2);
      ctx.fill();
    };
    drawEye(cx - 6.2);
    drawEye(cx + 6.2);

    // Confident heroic eyebrows
    ctx.strokeStyle = '#1a1512';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 10, headY - 4.5);
    ctx.lineTo(cx - 3.5, headY - 3);
    ctx.moveTo(cx + 10, headY - 4.5);
    ctx.lineTo(cx + 3.5, headY - 3);
    ctx.stroke();

    // Hair bangs framing face
    ctx.fillStyle = style === 'wild' ? '#241418' : '#1b1f26';
    ctx.strokeStyle = '#121010';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, headY - 2, 17.5, Math.PI * 1.05, Math.PI * 1.95);
    ctx.lineTo(cx + 14, headY - 3);
    ctx.lineTo(cx + 8, headY - 8);
    ctx.lineTo(cx + 2, headY - 2);
    ctx.lineTo(cx - 5, headY - 8);
    ctx.lineTo(cx - 13, headY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 6. Iconic Headgear per Wulin Hero Archetype!
    if (style === 'hat') {
      // Wide tilted Wulin Woven Bamboo Hat (侠客竹斗笠!)
      const hatGrad = ctx.createLinearGradient(cx, headY - 28, cx, headY - 4);
      hatGrad.addColorStop(0, '#fae6aa');
      hatGrad.addColorStop(0.65, '#cfa04c');
      hatGrad.addColorStop(1, '#8c5e1f');
      ctx.fillStyle = hatGrad;
      ctx.strokeStyle = '#24180d';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx, headY - 27);
      ctx.quadraticCurveTo(cx + 20, headY - 14, cx + 31, headY - 5);
      ctx.quadraticCurveTo(cx, headY + 2, cx - 31, headY - 5);
      ctx.quadraticCurveTo(cx - 20, headY - 14, cx, headY - 27);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Hat weave rim stripe
      ctx.strokeStyle = '#6e4516';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 21, headY - 9);
      ctx.quadraticCurveTo(cx, headY - 4, cx + 21, headY - 9);
      ctx.stroke();
    } else if (style === 'ribbon') {
      // Twin cloud hair buns + jade hairpins (仙侠双髻发簪)
      ctx.fillStyle = '#1b1f26';
      ctx.beginPath();
      ctx.arc(cx - 13, headY - 15, 7, 0, Math.PI * 2);
      ctx.arc(cx + 13, headY - 15, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 22, headY - 15);
      ctx.lineTo(cx + 22, headY - 15);
      ctx.stroke();
    } else if (style === 'crown' || style === 'boss') {
      // High topknot + ornate Golden/Purple Crown (宗师玉冠 / 剑尊帝冠)
      ctx.fillStyle = '#1b1f26';
      ctx.beginPath();
      ctx.arc(cx, headY - 19, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = style === 'boss' ? '#ffd84d' : accentHex;
      ctx.strokeStyle = '#1b1612';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 10, headY - 14);
      ctx.lineTo(cx - 13, headY - 26);
      ctx.lineTo(cx - 5, headY - 20);
      ctx.lineTo(cx, headY - 30);
      ctx.lineTo(cx + 5, headY - 20);
      ctx.lineTo(cx + 13, headY - 26);
      ctx.lineTo(cx + 10, headY - 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Wild fiery martial headband + spiky ponytail (狂侠抹额)
      ctx.fillStyle = '#d93632';
      ctx.strokeStyle = '#1b1612';
      ctx.lineWidth = 1.8;
      ctx.fillRect(cx - 16, headY - 12, 32, 5);
      ctx.strokeRect(cx - 16, headY - 12, 32, 5);
      ctx.fillStyle = '#ffd859';
      ctx.beginPath();
      ctx.arc(cx, headY - 9.5, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private static bakeCultivators(scene: Phaser.Scene): void {
    const heroStyles: Array<'hat' | 'ribbon' | 'crown' | 'wild'> = ['hat', 'ribbon', 'crown', 'wild'];
    CHARACTERS.forEach((ch, idx) => {
      this.createCanvas(scene, getCultivatorTextureKey(ch.id), 112, 118, (ctx, w, h) => {
        this.drawCultivatorSprite(ctx, w, h, ch.primaryHex, ch.accentHex, ch.robeHex, heroStyles[idx] ?? 'hat');
      });
    });

    const aiThemes: Array<{
      id: string;
      primary: string;
      accent: string;
      robe: string;
      style: 'hat' | 'ribbon' | 'crown' | 'wild';
    }> = [
      { id: 'ai_0', primary: '#44c287', accent: '#ffe699', robe: '#1c543e', style: 'hat' },
      { id: 'ai_1', primary: '#4998f5', accent: '#dff0ff', robe: '#1e3f73', style: 'crown' },
      { id: 'ai_2', primary: '#b275ff', accent: '#f5e3ff', robe: '#442670', style: 'ribbon' },
      { id: 'ai_3', primary: '#f5883b', accent: '#ffedd1', robe: '#753717', style: 'wild' },
      { id: 'ai_4', primary: '#e85872', accent: '#ffe0e8', robe: '#6b1d32', style: 'ribbon' },
      { id: 'ai_5', primary: '#e3bf59', accent: '#fff7db', robe: '#59461d', style: 'hat' },
    ];
    for (const theme of aiThemes) {
      this.createCanvas(scene, getCultivatorTextureKey(theme.id), 112, 118, (ctx, w, h) => {
        this.drawCultivatorSprite(ctx, w, h, theme.primary, theme.accent, theme.robe, theme.style);
      });
    }

    this.createCanvas(scene, getCultivatorTextureKey('boss'), 128, 134, (ctx, w, h) => {
      this.drawCultivatorSprite(ctx, w, h, '#e83b55', '#ffd84d', '#5c1021', 'boss');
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

    // Dynamic anime-comic spinning blade-wind vortex ring (旋转刀气剑罡旋风!)
    this.createCanvas(scene, 'vfx_vortex', 256, 256, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < 6; i++) {
        const startA = (i / 6) * Math.PI * 2;
        const span = 0.72;
        const r = 104 + (i % 2) * 10;
        const grad = ctx.createLinearGradient(
          Math.cos(startA) * r,
          Math.sin(startA) * r,
          Math.cos(startA + span) * r,
          Math.sin(startA + span) * r
        );
        grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        grad.addColorStop(0.55, 'rgba(255, 252, 230, 0.55)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = i % 2 === 0 ? 5.5 : 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r, startA, startA + span);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  private static bakeLandmarks(scene: Phaser.Scene): void {
    this.createCanvas(scene, 'landmark_tomb', 144, 144, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, 68);
      glow.addColorStop(0, 'rgba(255, 232, 130, 0.72)');
      glow.addColorStop(0.55, 'rgba(98, 234, 220, 0.28)');
      glow.addColorStop(1, 'rgba(98, 234, 220, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 68, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#dad4c0';
      ctx.strokeStyle = '#3d4f40';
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
      ctx.strokeStyle = '#1b1612';
      ctx.lineWidth = 2;
      ctx.fillRect(cx - 3.5, cy - 28, 7, 38);
      ctx.strokeRect(cx - 3.5, cy - 28, 7, 38);
      ctx.fillStyle = '#f2b83a';
      ctx.fillRect(cx - 13, cy - 8, 26, 6);
      ctx.strokeRect(cx - 13, cy - 8, 26, 6);
    });

    this.createCanvas(scene, 'landmark_chest', 96, 96, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const glow = ctx.createRadialGradient(cx, cy, 6, cx, cy, 44);
      glow.addColorStop(0, 'rgba(255, 226, 112, 0.88)');
      glow.addColorStop(0.65, 'rgba(255, 168, 60, 0.28)');
      glow.addColorStop(1, 'rgba(255, 168, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 44, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#a82328';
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
      g.addColorStop(0.45, 'rgba(255,255,255,0.75)');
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
      grad.addColorStop(0.62, 'rgba(255,255,255,0.28)');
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
