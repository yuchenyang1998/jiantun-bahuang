import Phaser from 'phaser';
import { BEAST_LIST, BEASTS } from '../config/beasts';
import { CHARACTERS } from '../config/characters';
import { QUALITIES } from '../config/qualities';
import { SWORD_TYPE_LIST } from '../config/swordTypes';
import type { BeastId, QualityTier, SwordElement } from '../types';

export function getSwordTextureKey(quality: QualityTier, element: SwordElement): string {
  return `sword_q${quality}_${element}`;
}

export function getCultivatorTextureKey(id: string): string {
  return `cultivator_${id}`;
}

export function getBeastTextureKey(id: BeastId): string {
  return `beast_${id}`;
}

const HERO_STYLE_BY_ID: Record<string, 'hat' | 'ribbon' | 'crown' | 'wild'> = {
  lin_qingxuan: 'hat',
  su_hanyue: 'ribbon',
  lei_zhenzi: 'crown',
  chi_yuan: 'wild',
  bai_wuxia: 'ribbon',
  mo_yuan: 'crown',
};

const portraitUrlCache = new Map<string, string>();
const beastPortraitCache = new Map<string, string>();
const PAINTED_HERO_SPRITE_IDS = new Set([
  'lin_qingxuan',
  'su_hanyue',
  'lei_zhenzi',
  'chi_yuan',
  'bai_wuxia',
  'mo_yuan',
]);

const PAINTED_BEAST_SPRITE_IDS = new Set<BeastId>([
  'frost_fox',
  'thunder_bird',
  'flame_qilin',
  'jade_turtle',
  'blood_bat',
  'jade_deer',
  'iron_tiger',
  'celestial_dragon',
]);

export function getBeastPortraitUrl(beastId: BeastId): string {
  if (PAINTED_BEAST_SPRITE_IDS.has(beastId)) {
    return `./assets/sprites/beast_${beastId}.webp`;
  }
  const cached = beastPortraitCache.get(beastId);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  TextureBakery.drawBeastArt(ctx, 128, 128, beastId, false);
  const url = canvas.toDataURL('image/png');
  beastPortraitCache.set(beastId, url);
  return url;
}

export function getCharacterPortraitUrl(characterId: string): string {
  if (PAINTED_HERO_SPRITE_IDS.has(characterId)) {
    return `./assets/sprites/char_${characterId}.webp`;
  }
  const cached = portraitUrlCache.get(characterId);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const ch = CHARACTERS.find((c) => c.id === characterId) ?? CHARACTERS[0];
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  TextureBakery.drawCultivatorArt(
    ctx,
    160,
    180,
    ch.primaryHex,
    ch.accentHex,
    ch.robeHex,
    HERO_STYLE_BY_ID[ch.id] ?? 'hat',
    false
  );
  const url = canvas.toDataURL('image/png');
  portraitUrlCache.set(characterId, url);
  return url;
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
    this.bakeMashupAssets(scene);
    this.bakeParticles(scene);
  }

  private static getRawImage(scene: Phaser.Scene, key: string): CanvasImageSource | null {
    if (!scene.textures.exists(key)) return null;
    const src = scene.textures.get(key).getSourceImage() as
      | (HTMLImageElement & { naturalWidth?: number })
      | HTMLCanvasElement
      | null;
    if (!src) return null;
    if ('naturalWidth' in src && src.naturalWidth === 0) return null;
    return src;
  }

  private static drawContain(
    ctx: CanvasRenderingContext2D,
    img: CanvasImageSource,
    dx: number,
    dy: number,
    dw: number,
    dh: number
  ): void {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, dx, dy, dw, dh);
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
   * Central Carved Stone Wulin Taiji Martial-Arts Arena (青石太极演武台 — 2.5D 浮雕石阶)
   */
  private static bakeWulinPlaza(scene: Phaser.Scene): void {
    const rawPlaza = this.getRawImage(scene, 'raw_prop_plaza');
    this.createCanvas(scene, 'wulin_plaza', 512, 512, (ctx, w, h) => {
      if (rawPlaza) {
        this.drawContain(ctx, rawPlaza, 0, 0, w, h);
        return;
      }
      const cx = w / 2;
      const cy = h / 2;
      ctx.save();
      ctx.translate(cx, cy);

      // Soft ambient meadow shadow
      const shadow = ctx.createRadialGradient(0, 8, 178, 0, 8, 252);
      shadow.addColorStop(0, 'rgba(18, 52, 28, 0.46)');
      shadow.addColorStop(0.78, 'rgba(18, 52, 28, 0.24)');
      shadow.addColorStop(1, 'rgba(18, 52, 28, 0)');
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.arc(0, 8, 252, 0, Math.PI * 2);
      ctx.fill();

      // 2.5D stepped stone plinth thickness (bottom bevel rim)
      ctx.fillStyle = '#5e6d5d';
      ctx.strokeStyle = '#253328';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 9, 224, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Outer carved bluestone ring
      const outerStone = ctx.createLinearGradient(-160, -180, 160, 180);
      outerStone.addColorStop(0, '#eef0e1');
      outerStone.addColorStop(0.5, '#d5d5c1');
      outerStone.addColorStop(1, '#9ca894');
      ctx.fillStyle = outerStone;
      ctx.strokeStyle = '#334237';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 220, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner recessed warm sandstone court
      const innerStone = ctx.createRadialGradient(-36, -42, 16, 0, 0, 194);
      innerStone.addColorStop(0, '#f7f1de');
      innerStone.addColorStop(0.62, '#dfd7be');
      innerStone.addColorStop(1, '#b5bdab');
      ctx.fillStyle = innerStone;
      ctx.strokeStyle = 'rgba(54, 72, 58, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 192, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Radial carved stone slab joints + subtle sunlit edge bevel
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        ctx.strokeStyle = 'rgba(62, 78, 64, 0.32)';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 102, Math.sin(a) * 102);
        ctx.lineTo(Math.cos(a) * 217, Math.sin(a) * 217);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 252, 238, 0.35)';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a + 0.015) * 104, Math.sin(a + 0.015) * 104);
        ctx.lineTo(Math.cos(a + 0.015) * 214, Math.sin(a + 0.015) * 214);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(62, 78, 64, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, 154, 0, Math.PI * 2);
      ctx.stroke();

      // Engraved golden Bagua trigrams around mid-ring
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
      ctx.strokeStyle = 'rgba(176, 126, 36, 0.55)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 4);
        const bars = trigrams[i];
        bars.forEach((solid, idx) => {
          const y = -124 - idx * 8.5;
          ctx.beginPath();
          if (solid) {
            ctx.moveTo(-14, y);
            ctx.lineTo(14, y);
          } else {
            ctx.moveTo(-14, y);
            ctx.lineTo(-3.5, y);
            ctx.moveTo(3.5, y);
            ctx.lineTo(14, y);
          }
          ctx.stroke();
        });
        ctx.restore();
      }

      // Crimson-gold ceremonial seal rings
      ctx.strokeStyle = 'rgba(182, 46, 38, 0.52)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 108, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(218, 166, 56, 0.85)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, 98, 0, Math.PI * 2);
      ctx.stroke();

      // Embossed jade-ivory Taiji centerpiece
      const r = 84;
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = '#faf5e6';
      ctx.beginPath();
      ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
      ctx.arc(0, r / 2, r / 2, Math.PI / 2, -Math.PI / 2, true);
      ctx.arc(0, -r / 2, r / 2, Math.PI / 2, -Math.PI / 2, false);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#476359';
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI / 2, -Math.PI / 2);
      ctx.arc(0, -r / 2, r / 2, -Math.PI / 2, Math.PI / 2, true);
      ctx.arc(0, r / 2, r / 2, -Math.PI / 2, Math.PI / 2, false);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#476359';
      ctx.beginPath();
      ctx.arc(0, -r / 2, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#faf5e6';
      ctx.beginPath();
      ctx.arc(0, r / 2, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(208, 158, 52, 0.72)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Decorative corner bronze studs & tiny perimeter moss tufts for lived-in Wulin polish
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        const bx = Math.cos(a) * 204;
        const by = Math.sin(a) * 204;
        ctx.fillStyle = '#d4a23c';
        ctx.strokeStyle = '#3b2b12';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const a = i * 1.08 + 0.4;
        const mx = Math.cos(a) * 218;
        const my = Math.sin(a) * 218;
        ctx.fillStyle = 'rgba(72, 148, 76, 0.72)';
        ctx.beginPath();
        ctx.ellipse(mx, my, 12, 6, a + Math.PI / 2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    });
  }

  /**
   * 2.5D Comic-Ink Wulin Scenery: Upright Bamboo Grove, Peach Blossom Tree, Lotus Pond, Martial Banner, Stone Stele
   */
  private static bakeSceneryProps(scene: Phaser.Scene): void {
    // 1. 2.5D Upright Bamboo Clump (立面翠竹丛)
    const rawBamboo = this.getRawImage(scene, 'raw_prop_bamboo');
    this.createCanvas(scene, 'prop_bamboo', 132, 152, (ctx, w, h) => {
      const cx = w / 2;
      const baseY = h - 24;
      // Ground shadow
      ctx.fillStyle = 'rgba(20, 56, 30, 0.3)';
      ctx.beginPath();
      ctx.ellipse(cx + 4, baseY + 4, 42, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      if (rawBamboo) {
        this.drawContain(ctx, rawBamboo, 4, 2, w - 8, h - 12);
        return;
      }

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
    const rawPeach = this.getRawImage(scene, 'raw_prop_peach');
    this.createCanvas(scene, 'prop_peach', 160, 172, (ctx, w, h) => {
      const cx = w / 2;
      const baseY = h - 22;
      ctx.fillStyle = 'rgba(20, 56, 30, 0.3)';
      ctx.beginPath();
      ctx.ellipse(cx + 4, baseY + 4, 48, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      if (rawPeach) {
        this.drawContain(ctx, rawPeach, 4, 2, w - 8, h - 10);
        return;
      }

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
    const rawBanner = this.getRawImage(scene, 'raw_prop_banner');
    this.createCanvas(scene, 'prop_banner', 96, 132, (ctx, w, h) => {
      const cx = w / 2 - 8;
      const baseY = h - 18;
      ctx.fillStyle = 'rgba(20, 56, 30, 0.3)';
      ctx.beginPath();
      ctx.ellipse(cx + 8, baseY + 4, 22, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      if (rawBanner) {
        this.drawContain(ctx, rawBanner, 2, 2, w - 4, h - 8);
        return;
      }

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

    // 6. Crimson Maple Tree (赤枫古树 — SE Biome)
    const rawMaple = this.getRawImage(scene, 'raw_prop_maple');
    this.createCanvas(scene, 'prop_maple', 124, 138, (ctx, w, h) => {
      const cx = w / 2;
      const baseY = h - 18;

      ctx.fillStyle = 'rgba(28, 44, 24, 0.3)';
      ctx.beginPath();
      ctx.ellipse(cx + 4, baseY + 4, 38, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      if (rawMaple) {
        this.drawContain(ctx, rawMaple, 2, 2, w - 4, h - 10);
        return;
      }

      // Trunk
      ctx.fillStyle = '#633c26';
      ctx.strokeStyle = '#331c10';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - 8, baseY + 2);
      ctx.quadraticCurveTo(cx - 4, baseY - 22, cx - 10, baseY - 46);
      ctx.lineTo(cx + 8, baseY - 46);
      ctx.quadraticCurveTo(cx + 5, baseY - 20, cx + 10, baseY + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Layered autumn vermilion / amber maple foliage clouds
      const puffs = [
        { x: cx - 22, y: baseY - 56, r: 22, c: '#c93822' },
        { x: cx + 22, y: baseY - 54, r: 21, c: '#d94826' },
        { x: cx, y: baseY - 72, r: 27, c: '#e85a2b' },
        { x: cx - 10, y: baseY - 62, r: 19, c: '#f27c2e' },
        { x: cx + 13, y: baseY - 66, r: 18, c: '#f79b36' },
      ];
      for (const p of puffs) {
        ctx.fillStyle = p.c;
        ctx.strokeStyle = '#6e1e12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Bright maple highlight flecks
      ctx.fillStyle = '#ffd166';
      for (const [dx, dy] of [[-12, -74], [8, -78], [18, -58], [-22, -56], [2, -60]]) {
        ctx.beginPath();
        ctx.arc(cx + dx, baseY + dy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 7. Ancient Sword Crag Boulder (苍石剑崖 — SW Biome)
    const rawRock = this.getRawImage(scene, 'raw_prop_rock');
    this.createCanvas(scene, 'prop_rock', 112, 118, (ctx, w, h) => {
      const cx = w / 2;
      const baseY = h - 16;

      ctx.fillStyle = 'rgba(20, 44, 30, 0.34)';
      ctx.beginPath();
      ctx.ellipse(cx + 3, baseY + 4, 38, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      if (rawRock) {
        this.drawContain(ctx, rawRock, 2, 2, w - 4, h - 8);
        return;
      }

      // Layered jagged slate boulders
      ctx.fillStyle = '#7c8d84';
      ctx.strokeStyle = '#2d3b34';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - 34, baseY);
      ctx.lineTo(cx - 26, baseY - 34);
      ctx.lineTo(cx - 4, baseY - 50);
      ctx.lineTo(cx + 22, baseY - 38);
      ctx.lineTo(cx + 34, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lighter sunlit facet
      ctx.fillStyle = '#a3b5ab';
      ctx.beginPath();
      ctx.moveTo(cx - 24, baseY - 32);
      ctx.lineTo(cx - 4, baseY - 48);
      ctx.lineTo(cx + 6, baseY - 14);
      ctx.lineTo(cx - 18, baseY - 8);
      ctx.closePath();
      ctx.fill();

      // Moss patch
      ctx.fillStyle = '#539962';
      ctx.beginPath();
      ctx.ellipse(cx - 12, baseY - 8, 12, 5, -0.2, 0, Math.PI * 2);
      ctx.fill();

      // Ancient broken sword planted into the crag
      ctx.save();
      ctx.translate(cx + 6, baseY - 44);
      ctx.rotate(0.18);
      ctx.fillStyle = '#d4e2e8';
      ctx.strokeStyle = '#2d3b34';
      ctx.lineWidth = 1.8;
      ctx.fillRect(-2.5, -18, 5, 22);
      ctx.strokeRect(-2.5, -18, 5, 22);
      ctx.fillStyle = '#d9a441';
      ctx.fillRect(-9, -20, 18, 4.5);
      ctx.strokeRect(-9, -20, 18, 4.5);
      ctx.fillStyle = '#593320';
      ctx.fillRect(-2, -31, 4, 11);
      ctx.restore();
    });

    // 8. Wind Boost Array Rune (御风阵眼 — Tactical Speed Pad)
    this.createCanvas(scene, 'prop_wind_array', 124, 124, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;

      const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, 58);
      glow.addColorStop(0, 'rgba(110, 248, 224, 0.52)');
      glow.addColorStop(0.65, 'rgba(66, 214, 198, 0.22)');
      glow.addColorStop(1, 'rgba(66, 214, 198, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 58, 0, Math.PI * 2);
      ctx.fill();

      // Outer rune ring
      ctx.strokeStyle = 'rgba(140, 255, 236, 0.9)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 44, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = 'rgba(255, 232, 140, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 3 swirling wind gale arcs
      ctx.strokeStyle = '#e8fffb';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a0 = (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 26, a0, a0 + 1.15);
        ctx.stroke();
      }

      // Inner jade core medallion
      ctx.fillStyle = 'rgba(16, 62, 54, 0.78)';
      ctx.strokeStyle = '#7bf5e2';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e6fffb';
      ctx.font = 'bold 17px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('风', cx, cy + 1);
    });

    // 9. Healing Spring Aura Halo (灵泉疗伤光环)
    this.createCanvas(scene, 'prop_spring_aura', 230, 230, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const grad = ctx.createRadialGradient(cx, cy, 62, cx, cy, 110);
      grad.addColorStop(0, 'rgba(84, 240, 198, 0.02)');
      grad.addColorStop(0.68, 'rgba(84, 240, 198, 0.28)');
      grad.addColorStop(0.88, 'rgba(176, 255, 228, 0.45)');
      grad.addColorStop(1, 'rgba(84, 240, 198, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 110, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(142, 255, 224, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(cx, cy, 102, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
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
    const neutralElements = new Set<SwordElement>(['standard', 'saber', 'heavy']);
    const elemGlowHex: Record<SwordElement, string> = {
      standard: '#4ef0d4',
      saber: '#ffd054',
      heavy: '#f7a828',
      ice: '#4ff4ff',
      fire: '#ff5c24',
      thunder: '#a875ff',
      vampire: '#ff2f7a',
    };
    // 2x HiDPI 128x216 sword textures for razor-sharp Retina mobile rendering & vivid colored blade VFX!
    const tierHeights = [138, 152, 166, 176, 186, 196, 206];

    for (const q of QUALITIES) {
      for (const el of SWORD_TYPE_LIST) {
        const key = getSwordTextureKey(q.tier, el.id);
        const rawImg = this.getRawImage(scene, `raw_weapon_${el.id}`);

        if (rawImg) {
          this.createCanvas(scene, key, 128, 216, (ctx, w, h) => {
            const cx = w / 2;
            const cy = h / 2 + 4;
            const tier = q.tier;
            const isNeutral = neutralElements.has(el.id);
            const vividHex = isNeutral && tier >= 1 ? q.glowHex : elemGlowHex[el.id];
            const accentHex = tier >= 2 ? q.colorHex : vividHex;

            ctx.save();
            ctx.translate(cx, cy);

            // 1. Vivid Luminous Sword-Qi Aura (even Tier 0-1 gets a crisp colored elemental sheen!)
            const auraRx = 20 + tier * 5.6;
            const auraRy = 58 + tier * 7.2;
            const auraGrad = ctx.createRadialGradient(0, -14, 4, 0, -14, auraRy);
            auraGrad.addColorStop(0, vividHex + (tier >= 5 ? 'f0' : tier >= 3 ? 'cc' : tier >= 1 ? '92' : '56'));
            auraGrad.addColorStop(0.48, accentHex + (tier >= 4 ? '78' : tier >= 2 ? '46' : '22'));
            auraGrad.addColorStop(1, vividHex + '00');
            ctx.fillStyle = auraGrad;
            ctx.beginPath();
            ctx.ellipse(0, -14, auraRx, auraRy, 0, 0, Math.PI * 2);
            ctx.fill();

            // 2. Crisp vertical sword-qi energy core behind blade for unmistakable color read
            const beamGrad = ctx.createLinearGradient(0, -auraRy * 0.9, 0, 42);
            beamGrad.addColorStop(0, '#ffffff00');
            beamGrad.addColorStop(0.25, '#ffffff' + (tier >= 3 ? 'aa' : '55'));
            beamGrad.addColorStop(0.65, vividHex + (tier >= 2 ? 'aa' : '58'));
            beamGrad.addColorStop(1, vividHex + '00');
            ctx.fillStyle = beamGrad;
            ctx.beginPath();
            ctx.ellipse(0, -16, 7 + tier * 1.4, auraRy * 0.88, 0, 0, Math.PI * 2);
            ctx.fill();

            // 3. Sacred Halo Ring behind crossguard for 天品(4) / 仙品(5) / 神品(6)
            if (tier >= 4) {
              ctx.save();
              ctx.strokeStyle = tier === 6 ? '#ffe878' : tier === 5 ? '#ff6f9c' : q.colorHex;
              ctx.lineWidth = tier === 6 ? 4.4 : tier === 5 ? 3.4 : 2.4;
              ctx.globalAlpha = tier === 4 ? 0.65 : 0.92;
              ctx.beginPath();
              ctx.arc(0, 22, tier === 6 ? 38 : tier === 5 ? 30 : 24, 0, Math.PI * 2);
              ctx.stroke();
              if (tier === 6) {
                ctx.setLineDash([7, 6]);
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2.6;
                ctx.beginPath();
                ctx.arc(0, 22, 46, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);
              }
              ctx.restore();
            }

            // 4. Draw HiDPI painted weapon sprite with vivid colored glow rim & tier color glaze
            const drawH = tierHeights[tier];
            const drawW = drawH * 0.5;
            const dx = -drawW / 2;
            const dy = -drawH / 2;

            ctx.save();
            ctx.shadowColor = vividHex;
            ctx.shadowBlur = 7 + tier * 2.4;
            ctx.shadowOffsetY = 0;

            if (typeof document !== 'undefined' && (tier >= 1 || !isNeutral)) {
              const off = document.createElement('canvas');
              off.width = Math.ceil(drawW);
              off.height = Math.ceil(drawH);
              const octx = off.getContext('2d');
              if (octx) {
                octx.imageSmoothingEnabled = true;
                octx.imageSmoothingQuality = 'high';
                octx.drawImage(rawImg, 0, 0, off.width, off.height);
                // Color-infuse blade edge while preserving crisp hand-painted outline & shading!
                octx.globalCompositeOperation = 'source-atop';
                const glazeGrad = octx.createLinearGradient(0, 0, 0, off.height * 0.78);
                glazeGrad.addColorStop(0, '#ffffff');
                glazeGrad.addColorStop(0.28, vividHex);
                glazeGrad.addColorStop(1, accentHex);
                octx.fillStyle = glazeGrad;
                octx.globalAlpha = isNeutral
                  ? [0.06, 0.16, 0.24, 0.30, 0.34, 0.38, 0.42][tier]
                  : [0.10, 0.14, 0.18, 0.22, 0.26, 0.30, 0.34][tier];
                octx.fillRect(0, 0, off.width, off.height * 0.74);
                ctx.drawImage(off, dx, dy, drawW, drawH);
              } else {
                this.drawContain(ctx, rawImg, dx, dy, drawW, drawH);
              }
            } else {
              this.drawContain(ctx, rawImg, dx, dy, drawW, drawH);
            }
            ctx.restore();

            // 5. Elemental Signature Sparkles / Ice Shards / Flame Flecks / Lightning Zaps baked beside blade
            if (!isNeutral || tier >= 3) {
              ctx.save();
              ctx.fillStyle = el.id === 'ice' ? '#d8ffff' : el.id === 'fire' ? '#ffe066' : el.id === 'thunder' ? '#d4b8ff' : el.id === 'vampire' ? '#ff85b3' : '#fff8d6';
              const moteCoords: Array<[number, number, number]> = [
                [-drawW * 0.36, dy + drawH * 0.24, 3.2],
                [drawW * 0.38, dy + drawH * 0.40, 2.8],
                [-drawW * 0.32, dy + drawH * 0.56, 2.4],
                [drawW * 0.30, dy + drawH * 0.16, 2.6],
              ];
              const moteCount = tier >= 4 ? 4 : tier >= 2 ? 3 : 2;
              for (let m = 0; m < moteCount; m++) {
                const [mx, my, mr] = moteCoords[m];
                ctx.beginPath();
                if (el.id === 'ice' || el.id === 'thunder') {
                  ctx.moveTo(mx, my - mr * 1.4);
                  ctx.lineTo(mx + mr, my);
                  ctx.lineTo(mx, my + mr * 1.4);
                  ctx.lineTo(mx - mr, my);
                  ctx.closePath();
                } else {
                  ctx.arc(mx, my, mr, 0, Math.PI * 2);
                }
                ctx.fill();
              }
              ctx.restore();
            }

            // 6. Radiant Blade-Tip Star Flare (Tier 2+)
            if (tier >= 2) {
              const tipY = dy + drawH * 0.08;
              const starR = 10 + tier * 2.4;
              ctx.save();
              ctx.translate(0, tipY);
              const flare = ctx.createRadialGradient(0, 0, 1, 0, 0, starR);
              flare.addColorStop(0, '#ffffff');
              flare.addColorStop(0.42, vividHex + 'dd');
              flare.addColorStop(1, vividHex + '00');
              ctx.fillStyle = flare;
              ctx.beginPath();
              ctx.arc(0, 0, starR, 0, Math.PI * 2);
              ctx.fill();

              if (tier >= 4) {
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = tier >= 5 ? 2.4 : 1.8;
                ctx.beginPath();
                ctx.moveTo(-starR * 0.9, 0);
                ctx.lineTo(starR * 0.9, 0);
                ctx.moveTo(0, -starR * 0.9);
                ctx.lineTo(0, starR * 0.9);
                ctx.stroke();
              }
              ctx.restore();
            }

            ctx.restore();
          });
          continue;
        }

        this.createCanvas(scene, key, 128, 216, (ctx, w, h) => {
          ctx.scale(128 / 76, 216 / 128);
          w = 76;
          h = 128;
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
   * High-Detail 160×180 Guoman Q-Version Wulin Hero Renderer
   * Features: Distinct back scabbard/celestial sash/pauldrons, layered Hanfu robes with folds,
   * expressive sword-seal hand gesture (御剑剑诀) with glowing fingertip qi, detailed anime face/eyes,
   * forehead frost emblem, woven bamboo hat with silk ties, twin cloud buns, thunder crown & demon headband!
   */
  public static drawCultivatorArt(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    primaryHex: string,
    accentHex: string,
    robeHex: string,
    style: 'hat' | 'ribbon' | 'crown' | 'wild' | 'boss',
    includeShadow = true
  ): void {
    const cx = w / 2;
    const footY = h - 22;
    const isBoss = style === 'boss';
    const isFemale = style === 'ribbon';
    ctx.save();

    // 1. Grounded drop shadow
    if (includeShadow) {
      ctx.fillStyle = 'rgba(14, 44, 22, 0.36)';
      ctx.beginPath();
      ctx.ellipse(cx, footY + 5, isBoss ? 40 : 31, isBoss ? 14 : 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Signature Back Gear & Flowing Silhouette (Scabbard / Celestial Ribbon / Demon Cape)
    if (style === 'hat') {
      // Diagonal bamboo-jade sword scabbard strapped across back (背后青竹剑鞘)
      ctx.save();
      ctx.translate(cx, footY - 56);
      ctx.rotate(-0.62);
      ctx.fillStyle = '#1d5444';
      ctx.strokeStyle = '#181412';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-7, -54, 14, 96, 5);
      ctx.fill();
      ctx.stroke();
      // Gold scabbard bands & hilt sticking out top-left
      ctx.fillStyle = '#f4cb66';
      ctx.fillRect(-7, -42, 14, 6);
      ctx.fillRect(-7, 22, 14, 6);
      ctx.fillStyle = '#24302c';
      ctx.fillRect(-4, -70, 8, 16);
      ctx.strokeRect(-4, -70, 8, 16);
      ctx.beginPath();
      ctx.arc(0, -72, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#f4cb66';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (style === 'ribbon') {
      // Sweeping translucent celestial silk ribbon arch behind shoulders (仙女霓裳飘带)
      ctx.save();
      ctx.strokeStyle = '#182433';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 48, footY - 12);
      ctx.bezierCurveTo(cx - 56, footY - 90, cx + 56, footY - 90, cx + 48, footY - 12);
      ctx.stroke();

      const ribGrad = ctx.createLinearGradient(cx - 48, footY - 88, cx + 48, footY - 12);
      ribGrad.addColorStop(0, '#c7f6ff');
      ribGrad.addColorStop(0.5, primaryHex);
      ribGrad.addColorStop(1, '#e8fbff');
      ctx.strokeStyle = ribGrad;
      ctx.lineWidth = 6.5;
      ctx.stroke();
      ctx.restore();
    } else if (style === 'crown') {
      // Crackling purple-gold lightning halo rings behind shoulders
      ctx.save();
      ctx.strokeStyle = '#c494ff';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(cx, footY - 62, 42, Math.PI * 0.9, Math.PI * 2.1);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (style === 'wild') {
      // Diagonal crimson-gold heavy saber strapped across back
      ctx.save();
      ctx.translate(cx, footY - 56);
      ctx.rotate(0.68);
      ctx.fillStyle = '#5e141e';
      ctx.strokeStyle = '#181010';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-8, -56);
      ctx.quadraticCurveTo(14, -46, 12, 34);
      ctx.lineTo(-8, 38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd05c';
      ctx.beginPath();
      ctx.arc(0, -64, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (style === 'boss') {
      // Grand Demon-Lord Golden Halo & Crimson Cloak
      ctx.strokeStyle = '#ffd84d';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(cx, footY - 72, 48, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Flowing back cape / split robe tails
    ctx.fillStyle = isBoss ? '#8c1222' : robeHex;
    ctx.strokeStyle = '#191411';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 22, footY - 54);
    ctx.quadraticCurveTo(cx - 44, footY - 22, cx - 34, footY - 2);
    ctx.quadraticCurveTo(cx, footY + 4, cx + 34, footY - 2);
    ctx.quadraticCurveTo(cx + 44, footY - 22, cx + 22, footY - 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3. Stance Boots with white martial wraps
    ctx.fillStyle = '#241e1b';
    ctx.strokeStyle = '#14100d';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(cx - 12, footY - 3, 9, 6, -0.1, 0, Math.PI * 2);
    ctx.ellipse(cx + 12, footY - 3, 9, 6, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4. Layered Hanfu Robe Torso with clean folds & white-gold inner trim
    const robeGrad = ctx.createLinearGradient(cx, footY - 64, cx, footY - 6);
    robeGrad.addColorStop(0, primaryHex);
    robeGrad.addColorStop(0.55, robeHex);
    robeGrad.addColorStop(1, '#12211d');
    ctx.fillStyle = robeGrad;
    ctx.strokeStyle = '#191411';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 19, footY - 58);
    ctx.lineTo(cx + 19, footY - 58);
    ctx.quadraticCurveTo(cx + 30, footY - 30, cx + 26, footY - 8);
    ctx.quadraticCurveTo(cx, footY - 2, cx - 26, footY - 8);
    ctx.quadraticCurveTo(cx - 30, footY - 30, cx - 19, footY - 58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp cel-shaded center front robe panel
    ctx.fillStyle = isFemale ? '#f4fbff' : '#fff7e3';
    ctx.strokeStyle = '#191411';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 12, footY - 58);
    ctx.lineTo(cx + 12, footY - 58);
    ctx.lineTo(cx + 4, footY - 32);
    ctx.lineTo(cx - 4, footY - 32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crossed lapel trim lines
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 13, footY - 57);
    ctx.lineTo(cx + 5, footY - 34);
    ctx.moveTo(cx + 13, footY - 57);
    ctx.lineTo(cx - 2, footY - 41);
    ctx.stroke();

    // Waist Sash Belt + Dangling Jade Pendant (玉佩流苏)
    ctx.fillStyle = '#241c18';
    ctx.strokeStyle = '#18120e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 21, footY - 36, 42, 9, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.roundRect(cx - 6, footY - 38, 12, 12, 3);
    ctx.fill();
    ctx.stroke();

    // Dangling waist sash tails
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.moveTo(cx - 4, footY - 26);
    ctx.lineTo(cx - 10, footY - 7);
    ctx.lineTo(cx - 2, footY - 10);
    ctx.closePath();
    ctx.moveTo(cx + 4, footY - 26);
    ctx.lineTo(cx + 10, footY - 7);
    ctx.lineTo(cx + 2, footY - 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Armored / Layered Shoulders (护肩)
    if (style === 'crown' || style === 'wild' || style === 'boss') {
      ctx.fillStyle = style === 'boss' ? '#ffd84d' : accentHex;
      ctx.strokeStyle = '#191411';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(cx - 22, footY - 52, 11, 7, -0.35, 0, Math.PI * 2);
      ctx.ellipse(cx + 22, footY - 52, 11, 7, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 5. Expressive Arms: Left hand poised at waist, Right hand raised in 御剑剑诀 (Sword Control Seal)!
    // Left sleeve
    ctx.fillStyle = primaryHex;
    ctx.strokeStyle = '#191411';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 19, footY - 54);
    ctx.quadraticCurveTo(cx - 36, footY - 44, cx - 28, footY - 28);
    ctx.lineTo(cx - 15, footY - 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right raised sleeve
    ctx.beginPath();
    ctx.moveTo(cx + 19, footY - 54);
    ctx.quadraticCurveTo(cx + 38, footY - 48, cx + 38, footY - 62);
    ctx.lineTo(cx + 26, footY - 66);
    ctx.lineTo(cx + 16, footY - 44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right hand forming Sword-Seal fingers + glowing fingertip spirit qi spark!
    ctx.fillStyle = '#ffe5ca';
    ctx.strokeStyle = '#191411';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + 35, footY - 66, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glowing fingertip aura
    const qiGrad = ctx.createRadialGradient(cx + 37, footY - 74, 1, cx + 37, footY - 74, 12);
    qiGrad.addColorStop(0, '#ffffff');
    qiGrad.addColorStop(0.45, primaryHex + 'cc');
    qiGrad.addColorStop(1, primaryHex + '00');
    ctx.fillStyle = qiGrad;
    ctx.beginPath();
    ctx.arc(cx + 37, footY - 74, 12, 0, Math.PI * 2);
    ctx.fill();

    // 6. Sculpted Guoman Chibi Head, Expressive Eyes & Hair
    const headY = footY - 84;

    // Back long hair flow behind neck
    ctx.fillStyle = style === 'wild' ? '#241317' : '#181c24';
    ctx.strokeStyle = '#110f0f';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 24, headY - 2);
    ctx.quadraticCurveTo(cx - 32, headY + 26, cx - 20, headY + 42);
    ctx.lineTo(cx + 20, headY + 42);
    ctx.quadraticCurveTo(cx + 32, headY + 26, cx + 24, headY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sculpted face contour (gentle chin taper instead of plain circle!)
    ctx.fillStyle = '#ffe7ce';
    ctx.strokeStyle = '#1a1411';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 23, headY - 4);
    ctx.bezierCurveTo(cx - 25, headY - 28, cx + 25, headY - 28, cx + 23, headY - 4);
    ctx.bezierCurveTo(cx + 22, headY + 17, cx + 10, headY + 24, cx, headY + 24);
    ctx.bezierCurveTo(cx - 10, headY + 24, cx - 22, headY + 17, cx - 23, headY - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Soft blush & expressive hero mouth
    ctx.fillStyle = 'rgba(245, 118, 128, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx - 13, headY + 9, 4.5, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 13, headY + 9, 4.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#8c4b3b';
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (style === 'wild' || style === 'boss') {
      ctx.moveTo(cx - 4, headY + 14);
      ctx.quadraticCurveTo(cx + 1, headY + 12, cx + 5, headY + 15);
    } else {
      ctx.moveTo(cx - 3.5, headY + 13.5);
      ctx.quadraticCurveTo(cx, headY + 16, cx + 3.5, headY + 13.5);
    }
    ctx.stroke();

    // Expressive detailed Guoman anime eyes with colored iris & double catchlights!
    const irisColor =
      style === 'ribbon'
        ? '#39b8e6'
        : style === 'crown'
          ? '#9e6bff'
          : style === 'wild' || style === 'boss'
            ? '#e83a4b'
            : '#227a66';
    const drawAnimeEye = (ex: number, side: -1 | 1) => {
      // White sclera
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, headY + 3, 5.2, 5.6, 0, 0, Math.PI * 2);
      ctx.fill();
      // Colored iris
      ctx.fillStyle = irisColor;
      ctx.beginPath();
      ctx.ellipse(ex + side * 0.4, headY + 3.4, 3.6, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
      // Pupil
      ctx.fillStyle = '#141216';
      ctx.beginPath();
      ctx.ellipse(ex + side * 0.4, headY + 3.4, 2.0, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      // Double catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 1.3, headY + 1.4, 1.5, 0, Math.PI * 2);
      ctx.arc(ex + 1.5, headY + 5.2, 0.8, 0, Math.PI * 2);
      ctx.fill();
      // Upper eyeliner lash sweep
      ctx.strokeStyle = '#171314';
      ctx.lineWidth = isFemale ? 2.8 : 2.5;
      ctx.beginPath();
      ctx.arc(ex, headY + 3, 5.4, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    };
    drawAnimeEye(cx - 9, -1);
    drawAnimeEye(cx + 9, 1);

    // Eyebrows
    ctx.strokeStyle = '#191412';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 14.5, headY - 5);
    ctx.lineTo(cx - 4.5, headY - 3.2);
    ctx.moveTo(cx + 14.5, headY - 5);
    ctx.lineTo(cx + 4.5, headY - 3.2);
    ctx.stroke();

    // Forehead Xianxia mark (眉心花钿 / 雷印)
    if (style === 'ribbon') {
      ctx.fillStyle = '#4ad6ff';
      ctx.beginPath();
      ctx.moveTo(cx, headY - 11);
      ctx.lineTo(cx + 3, headY - 6.5);
      ctx.lineTo(cx, headY - 2.5);
      ctx.lineTo(cx - 3, headY - 6.5);
      ctx.closePath();
      ctx.fill();
    } else if (style === 'crown' || style === 'boss') {
      ctx.fillStyle = '#ffd84d';
      ctx.beginPath();
      ctx.moveTo(cx, headY - 11);
      ctx.lineTo(cx + 2.5, headY - 5);
      ctx.lineTo(cx, headY - 2);
      ctx.lineTo(cx - 2.5, headY - 5);
      ctx.closePath();
      ctx.fill();
    }

    // Layered multi-strand anime hair bangs
    ctx.fillStyle = style === 'wild' ? '#241317' : '#181c24';
    ctx.strokeStyle = '#110f0f';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, headY - 4, 24.5, Math.PI * 1.02, Math.PI * 1.98);
    ctx.lineTo(cx + 22, headY + 4);
    ctx.lineTo(cx + 16, headY - 6);
    ctx.lineTo(cx + 11, headY - 1);
    ctx.lineTo(cx + 5, headY - 10);
    ctx.lineTo(cx, headY - 2);
    ctx.lineTo(cx - 6, headY - 10);
    ctx.lineTo(cx - 12, headY - 1);
    ctx.lineTo(cx - 17, headY - 6);
    ctx.lineTo(cx - 22, headY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hair highlight shine arc
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, headY - 7, 17, Math.PI * 1.22, Math.PI * 1.48);
    ctx.stroke();

    // 7. Iconic Headgear per Archetype
    if (style === 'hat') {
      // Wide Woven Wulin Bamboo Sword Hat with Hanging Silk Ties (侠客斗笠!)
      const hatGrad = ctx.createLinearGradient(cx, headY - 40, cx, headY - 8);
      hatGrad.addColorStop(0, '#fff0be');
      hatGrad.addColorStop(0.55, '#d6a64f');
      hatGrad.addColorStop(1, '#8c5d1c');
      ctx.fillStyle = hatGrad;
      ctx.strokeStyle = '#24170c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, headY - 40);
      ctx.quadraticCurveTo(cx + 28, headY - 22, cx + 46, headY - 8);
      ctx.quadraticCurveTo(cx, headY + 2, cx - 46, headY - 8);
      ctx.quadraticCurveTo(cx - 28, headY - 22, cx, headY - 40);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Woven hat stripes & crimson cord finial
      ctx.strokeStyle = 'rgba(94, 58, 18, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 32, headY - 14);
      ctx.quadraticCurveTo(cx, headY - 6, cx + 32, headY - 14);
      ctx.moveTo(cx - 19, headY - 24);
      ctx.quadraticCurveTo(cx, headY - 18, cx + 19, headY - 24);
      ctx.stroke();

      ctx.fillStyle = primaryHex;
      ctx.beginPath();
      ctx.arc(cx, headY - 40, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (style === 'ribbon') {
      // Graceful Twin Cloud Hair Buns + Jade Hairpins (仙姬双髻玉钗)
      ctx.fillStyle = '#181c24';
      ctx.strokeStyle = '#110f0f';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx - 19, headY - 22, 9.5, 0, Math.PI * 2);
      ctx.arc(cx + 19, headY - 22, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#8cf3ff';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(cx - 33, headY - 22);
      ctx.lineTo(cx + 33, headY - 22);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 33, headY - 22, 3.2, 0, Math.PI * 2);
      ctx.arc(cx + 33, headY - 22, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'crown' || style === 'boss') {
      // High Hero Topknot + Ornate Thunder/Emperor Crown
      ctx.fillStyle = '#181c24';
      ctx.strokeStyle = '#110f0f';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, headY - 28, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isBoss ? '#ffd84d' : accentHex;
      ctx.strokeStyle = '#191411';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - 13, headY - 20);
      ctx.lineTo(cx - 17, headY - 37);
      ctx.lineTo(cx - 7, headY - 28);
      ctx.lineTo(cx, headY - 42);
      ctx.lineTo(cx + 7, headY - 28);
      ctx.lineTo(cx + 17, headY - 37);
      ctx.lineTo(cx + 13, headY - 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Wild Flowing Spiky Mane + Crimson Martial Headband (狂侠抹额)
      ctx.fillStyle = '#d62e29';
      ctx.strokeStyle = '#191411';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(cx - 23, headY - 18, 46, 7, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd859';
      ctx.beginPath();
      ctx.arc(cx, headY - 14.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private static drawPaintedCultivator(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    img: CanvasImageSource,
    isBoss: boolean,
    auraHex?: string
  ): void {
    const cx = w / 2;
    const footY = h - 18;
    ctx.save();

    // Grounded ambient occlusion shadow + subtle realm qi reflection under feet
    ctx.fillStyle = 'rgba(12, 38, 20, 0.38)';
    ctx.beginPath();
    ctx.ellipse(cx, footY + 3, isBoss ? 52 : 38, isBoss ? 17 : 13, 0, 0, Math.PI * 2);
    ctx.fill();

    if (auraHex) {
      const rim = ctx.createRadialGradient(cx, footY + 2, 4, cx, footY + 2, isBoss ? 54 : 38);
      rim.addColorStop(0, auraHex + '44');
      rim.addColorStop(1, auraHex + '00');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.ellipse(cx, footY + 2, isBoss ? 54 : 38, isBoss ? 18 : 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const pad = isBoss ? 4 : 6;
    const drawSize = Math.min(w - pad * 2, h - 18);
    const dx = (w - drawSize) / 2;
    const dy = footY - drawSize + 10;
    this.drawContain(ctx, img, dx, dy, drawSize, drawSize);
    ctx.restore();
  }

  private static bakeCultivators(scene: Phaser.Scene): void {
    CHARACTERS.forEach((ch) => {
      const style = HERO_STYLE_BY_ID[ch.id] ?? 'hat';
      const rawImg = this.getRawImage(scene, `raw_char_${ch.id}`);
      if (rawImg) {
        this.createCanvas(scene, getCultivatorTextureKey(ch.id), 180, 196, (ctx, w, h) => {
          this.drawPaintedCultivator(ctx, w, h, rawImg, false, ch.primaryHex);
        });
      } else {
        this.createCanvas(scene, getCultivatorTextureKey(ch.id), 180, 196, (ctx, w, h) => {
          this.drawCultivatorArt(ctx, w, h, ch.primaryHex, ch.accentHex, ch.robeHex, style, true);
        });
      }
    });

    const aiThemes: Array<{
      id: string;
      rawKey: string;
      primary: string;
      accent: string;
      robe: string;
      style: 'hat' | 'ribbon' | 'crown' | 'wild';
    }> = [
      { id: 'ai_0', rawKey: 'raw_char_ai_0', primary: '#44c287', accent: '#ffe699', robe: '#1c543e', style: 'hat' },
      { id: 'ai_1', rawKey: 'raw_char_ai_1', primary: '#4998f5', accent: '#dff0ff', robe: '#1e3f73', style: 'crown' },
      { id: 'ai_2', rawKey: 'raw_char_ai_2', primary: '#b275ff', accent: '#f5e3ff', robe: '#442670', style: 'ribbon' },
      { id: 'ai_3', rawKey: 'raw_char_ai_3', primary: '#f5883b', accent: '#ffedd1', robe: '#753717', style: 'wild' },
      { id: 'ai_4', rawKey: 'raw_char_ai_3', primary: '#e85872', accent: '#ffe0e8', robe: '#6b1d32', style: 'ribbon' },
      { id: 'ai_5', rawKey: 'raw_char_ai_0', primary: '#e3bf59', accent: '#fff7db', robe: '#59461d', style: 'hat' },
    ];
    for (const theme of aiThemes) {
      const rawImg = this.getRawImage(scene, theme.rawKey);
      if (rawImg) {
        this.createCanvas(scene, getCultivatorTextureKey(theme.id), 180, 196, (ctx, w, h) => {
          this.drawPaintedCultivator(ctx, w, h, rawImg, false);
        });
      } else {
        this.createCanvas(scene, getCultivatorTextureKey(theme.id), 180, 196, (ctx, w, h) => {
          this.drawCultivatorArt(ctx, w, h, theme.primary, theme.accent, theme.robe, theme.style, true);
        });
      }
    }

    const rawBoss = this.getRawImage(scene, 'raw_char_boss');
    if (rawBoss) {
      this.createCanvas(scene, getCultivatorTextureKey('boss'), 220, 236, (ctx, w, h) => {
        this.drawPaintedCultivator(ctx, w, h, rawBoss, true, '#ffd84d');
      });
    } else {
      this.createCanvas(scene, getCultivatorTextureKey('boss'), 220, 236, (ctx, w, h) => {
        this.drawCultivatorArt(ctx, w, h, '#e83b55', '#ffd84d', '#5c1021', 'boss', true);
      });
    }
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
    const rawTomb = this.getRawImage(scene, 'raw_prop_tomb');
    this.createCanvas(scene, 'landmark_tomb', 164, 164, (ctx, w, h) => {
      if (rawTomb) {
        const cx = w / 2;
        const cy = h / 2 + 8;
        const glow = ctx.createRadialGradient(cx, cy - 8, 10, cx, cy - 8, 76);
        glow.addColorStop(0, 'rgba(255, 238, 148, 0.65)');
        glow.addColorStop(0.55, 'rgba(82, 238, 220, 0.28)');
        glow.addColorStop(1, 'rgba(82, 238, 220, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy - 8, 76, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(16, 44, 28, 0.38)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 32, 54, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        this.drawContain(ctx, rawTomb, 6, 4, w - 12, h - 12);
        return;
      }
      const cx = w / 2;
      const cy = h / 2 + 8;

      // Radiant spirit-jade sword aura
      const glow = ctx.createRadialGradient(cx, cy - 8, 10, cx, cy - 8, 72);
      glow.addColorStop(0, 'rgba(255, 238, 148, 0.85)');
      glow.addColorStop(0.5, 'rgba(82, 238, 220, 0.36)');
      glow.addColorStop(1, 'rgba(82, 238, 220, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy - 8, 72, 0, Math.PI * 2);
      ctx.fill();

      // Ground shadow
      ctx.fillStyle = 'rgba(16, 44, 28, 0.42)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 20, 48, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2.5D carved octagonal stone altar base (side bevel + top surface)
      const drawOctagon = (ox: number, oy: number, rx: number, ry: number) => {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + Math.PI / 8;
          const px = ox + Math.cos(a) * rx;
          const py = oy + Math.sin(a) * ry;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      };

      ctx.fillStyle = '#607368';
      ctx.strokeStyle = '#1e2c24';
      ctx.lineWidth = 3;
      drawOctagon(cx, cy + 12, 44, 22);
      ctx.fill();
      ctx.stroke();

      const altarTop = ctx.createLinearGradient(cx - 34, cy - 12, cx + 34, cy + 16);
      altarTop.addColorStop(0, '#efeadd');
      altarTop.addColorStop(0.6, '#cfd3c0');
      altarTop.addColorStop(1, '#99a89a');
      ctx.fillStyle = altarTop;
      drawOctagon(cx, cy + 3, 42, 20);
      ctx.fill();
      ctx.stroke();

      // Glowing cyan spirit rune ring on altar
      ctx.strokeStyle = '#6ef7e8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 3, 28, 12, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Two flanking ancient stone swords planted at an angle
      const drawMiniBlade = (bx: number, by: number, rot: number, len: number) => {
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(rot);
        ctx.fillStyle = '#c8d6dc';
        ctx.strokeStyle = '#1c1816';
        ctx.lineWidth = 2;
        ctx.fillRect(-2.5, -len, 5, len);
        ctx.strokeRect(-2.5, -len, 5, len);
        ctx.fillStyle = '#c99330';
        ctx.fillRect(-8, -len + 4, 16, 4);
        ctx.strokeRect(-8, -len + 4, 16, 4);
        ctx.fillStyle = '#3d2a20';
        ctx.fillRect(-2, -len - 7, 4, 11);
        ctx.strokeRect(-2, -len - 7, 4, 11);
        ctx.restore();
      };
      drawMiniBlade(cx - 18, cy + 2, -0.34, 30);
      drawMiniBlade(cx + 19, cy + 3, 0.3, 28);

      // Center Supreme Divine Blade planted upright in altar
      const bladeGrad = ctx.createLinearGradient(cx - 6, cy - 52, cx + 6, cy + 4);
      bladeGrad.addColorStop(0, '#ffffff');
      bladeGrad.addColorStop(0.5, '#d2f8ff');
      bladeGrad.addColorStop(1, '#68d5e8');
      ctx.fillStyle = bladeGrad;
      ctx.strokeStyle = '#1b1612';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy - 42);
      ctx.lineTo(cx + 5, cy - 42);
      ctx.lineTo(cx + 4, cy + 5);
      ctx.lineTo(cx - 4, cy + 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Golden winged crossguard + hilt pointing skyward
      const gGrad = ctx.createLinearGradient(cx - 18, cy - 44, cx + 18, cy - 36);
      gGrad.addColorStop(0, '#c77d14');
      gGrad.addColorStop(0.5, '#fff3a8');
      gGrad.addColorStop(1, '#b86c0e');
      ctx.fillStyle = gGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 18, cy - 38);
      ctx.quadraticCurveTo(cx, cy - 48, cx + 18, cy - 38);
      ctx.lineTo(cx + 12, cy - 33);
      ctx.quadraticCurveTo(cx, cy - 38, cx - 12, cy - 33);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#332240';
      ctx.fillRect(cx - 3.2, cy - 58, 6.4, 15);
      ctx.strokeRect(cx - 3.2, cy - 58, 6.4, 15);
      ctx.fillStyle = '#ffd859';
      ctx.beginPath();
      ctx.arc(cx, cy - 60, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    const rawChest = this.getRawImage(scene, 'raw_prop_chest');
    this.createCanvas(scene, 'landmark_chest', 124, 124, (ctx, w, h) => {
      if (rawChest) {
        const cx = w / 2;
        const cy = h / 2 + 6;
        const glow = ctx.createRadialGradient(cx, cy - 6, 8, cx, cy - 6, 56);
        glow.addColorStop(0, 'rgba(255, 234, 128, 0.8)');
        glow.addColorStop(0.58, 'rgba(255, 168, 52, 0.28)');
        glow.addColorStop(1, 'rgba(255, 168, 52, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy - 6, 56, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(20, 42, 22, 0.38)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 26, 38, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        this.drawContain(ctx, rawChest, 6, 4, w - 12, h - 12);
        return;
      }
      const cx = w / 2;
      const cy = h / 2 + 6;

      // Radiant golden treasure aura
      const glow = ctx.createRadialGradient(cx, cy - 4, 8, cx, cy - 4, 52);
      glow.addColorStop(0, 'rgba(255, 234, 128, 0.92)');
      glow.addColorStop(0.58, 'rgba(255, 168, 52, 0.36)');
      glow.addColorStop(1, 'rgba(255, 168, 52, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy - 4, 52, 0, Math.PI * 2);
      ctx.fill();

      // Ground shadow
      ctx.fillStyle = 'rgba(20, 42, 22, 0.42)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 20, 32, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2.5D Lacquered Crimson Chest Body
      const bodyGrad = ctx.createLinearGradient(cx, cy - 6, cx, cy + 20);
      bodyGrad.addColorStop(0, '#c4292e');
      bodyGrad.addColorStop(1, '#6e1017');
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#240f0c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx - 26, cy - 4, 52, 24, 5);
      ctx.fill();
      ctx.stroke();

      // Domed Gold-Banded Lid
      const lidGrad = ctx.createLinearGradient(cx, cy - 26, cx, cy - 2);
      lidGrad.addColorStop(0, '#f25749');
      lidGrad.addColorStop(0.5, '#bd2229');
      lidGrad.addColorStop(1, '#7a1218');
      ctx.fillStyle = lidGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 28, cy - 3);
      ctx.quadraticCurveTo(cx - 26, cy - 24, cx, cy - 25);
      ctx.quadraticCurveTo(cx + 26, cy - 24, cx + 28, cy - 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Ornate Golden Corner Straps & Lid Rim
      const goldGrad = ctx.createLinearGradient(cx - 28, cy - 10, cx + 28, cy + 10);
      goldGrad.addColorStop(0, '#d6901c');
      goldGrad.addColorStop(0.5, '#fff3a8');
      goldGrad.addColorStop(1, '#b87212');
      ctx.fillStyle = goldGrad;
      ctx.strokeStyle = '#3d2208';
      ctx.lineWidth = 1.8;

      // Vertical gold bands
      ctx.fillRect(cx - 18, cy - 22, 6, 41);
      ctx.strokeRect(cx - 18, cy - 22, 6, 41);
      ctx.fillRect(cx + 12, cy - 22, 6, 41);
      ctx.strokeRect(cx + 12, cy - 22, 6, 41);

      // Horizontal lip band
      ctx.fillRect(cx - 28, cy - 6, 56, 6);
      ctx.strokeRect(cx - 28, cy - 6, 56, 6);

      // Central Jade-Gold Lock Medallion
      ctx.fillStyle = goldGrad;
      ctx.beginPath();
      ctx.roundRect(cx - 8, cy - 10, 16, 17, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#4af0d4';
      ctx.beginPath();
      ctx.arc(cx, cy - 1.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Specular glint sparkle
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 10, cy - 16, 2.5, 0, Math.PI * 2);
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

    // Soft drifting cloud shadow for sunlit world depth
    this.createCanvas(scene, 'vfx_cloud_shadow', 320, 180, (ctx, w, h) => {
      const puffs = [
        { x: w * 0.34, y: h * 0.54, rx: 92, ry: 54 },
        { x: w * 0.54, y: h * 0.44, rx: 108, ry: 64 },
        { x: w * 0.68, y: h * 0.56, rx: 80, ry: 48 },
      ];
      for (const p of puffs) {
        const g = ctx.createRadialGradient(p.x, p.y, 12, p.x, p.y, p.rx);
        g.addColorStop(0, 'rgba(10, 34, 24, 0.52)');
        g.addColorStop(0.55, 'rgba(10, 34, 24, 0.24)');
        g.addColorStop(1, 'rgba(10, 34, 24, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Golden Crown badge floating above the #1 bounty leader (天骄金冠)
    this.createCanvas(scene, 'vfx_crown', 44, 34, (ctx, w, h) => {
      const cx = w / 2;
      const baseY = h - 6;

      // Warm halo
      const glow = ctx.createRadialGradient(cx, baseY - 10, 2, cx, baseY - 10, 20);
      glow.addColorStop(0, 'rgba(255, 232, 120, 0.72)');
      glow.addColorStop(1, 'rgba(255, 210, 70, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, baseY - 10, 20, 0, Math.PI * 2);
      ctx.fill();

      // Crown body
      const grad = ctx.createLinearGradient(cx, 6, cx, baseY);
      grad.addColorStop(0, '#fff4ad');
      grad.addColorStop(0.5, '#ffd44f');
      grad.addColorStop(1, '#c97e12');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#4d2806';
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 14, baseY);
      ctx.lineTo(cx - 16, baseY - 14);
      ctx.lineTo(cx - 7, baseY - 8);
      ctx.lineTo(cx, baseY - 21);
      ctx.lineTo(cx + 7, baseY - 8);
      ctx.lineTo(cx + 16, baseY - 14);
      ctx.lineTo(cx + 14, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Ruby gem in center
      ctx.fillStyle = '#e02840';
      ctx.beginPath();
      ctx.arc(cx, baseY - 6, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  /**
   * 2.5D Guoman Chibi Spirit Beast Renderer (玄冰灵狐 / 九霄青鸾 / 赤焰麒麟 / 吞金灵龟 / 幽冥妖蝠)
   */
  public static drawBeastArt(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    id: BeastId,
    includeShadow = true
  ): void {
    const cx = w / 2;
    const cy = h / 2 + 4;
    const cfg = BEASTS[id];
    ctx.save();

    // Soft spiritual aura behind beast
    const aura = ctx.createRadialGradient(cx, cy - 2, 6, cx, cy - 2, w * 0.46);
    aura.addColorStop(0, cfg.colorHex + '77');
    aura.addColorStop(0.65, cfg.colorHex + '22');
    aura.addColorStop(1, cfg.colorHex + '00');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy - 2, w * 0.46, 0, Math.PI * 2);
    ctx.fill();

    if (includeShadow) {
      ctx.fillStyle = 'rgba(14, 40, 24, 0.36)';
      ctx.beginPath();
      ctx.ellipse(cx, h - 18, 28, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const drawCuteEyes = (ey: number, spread: number, iris: string) => {
      for (const side of [-1, 1]) {
        const ex = cx + side * spread;
        ctx.fillStyle = '#18141a';
        ctx.beginPath();
        ctx.ellipse(ex, ey, 5.2, 6.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = iris;
        ctx.beginPath();
        ctx.ellipse(ex, ey + 1.2, 3.5, 4.0, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 1.5, ey - 1.8, 2.0, 0, Math.PI * 2);
        ctx.arc(ex + 1.4, ey + 2.2, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (id === 'frost_fox') {
      // Twin fluffy arctic tails behind body
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#c8f8ff';
        ctx.strokeStyle = '#1b3854';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + s * 10, cy + 16);
        ctx.quadraticCurveTo(cx + s * 46, cy + 10, cx + s * 40, cy - 16);
        ctx.quadraticCurveTo(cx + s * 22, cy - 6, cx + s * 12, cy + 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Chibi fox body & head
      const bg = ctx.createRadialGradient(cx - 6, cy - 12, 4, cx, cy, 34);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.65, '#c4f4ff');
      bg.addColorStop(1, '#5ec8f2');
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#182f4a';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 10, 22, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Pointed fox ears
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#a8ecff';
        ctx.beginPath();
        ctx.moveTo(cx + s * 8, cy - 20);
        ctx.lineTo(cx + s * 28, cy - 42);
        ctx.lineTo(cx + s * 26, cy - 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff9ec8';
        ctx.beginPath();
        ctx.moveTo(cx + s * 13, cy - 20);
        ctx.lineTo(cx + s * 24, cy - 34);
        ctx.lineTo(cx + s * 22, cy - 14);
        ctx.closePath();
        ctx.fill();
      }
      // Sculpted fox head
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 8, 25, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Ice diamond forehead crest
      ctx.fillStyle = '#38e8ff';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 24);
      ctx.lineTo(cx + 5, cy - 17);
      ctx.lineTo(cx, cy - 10);
      ctx.lineTo(cx - 5, cy - 17);
      ctx.closePath();
      ctx.fill();
      drawCuteEyes(cy - 6, 10, '#2ec8ff');
    } else if (id === 'thunder_bird') {
      // Spread violet-cyan phoenix wings
      for (const s of [-1, 1]) {
        const wg = ctx.createLinearGradient(cx, cy - 12, cx + s * 48, cy + 8);
        wg.addColorStop(0, '#7c5cff');
        wg.addColorStop(0.6, '#5cd8ff');
        wg.addColorStop(1, '#fff29c');
        ctx.fillStyle = wg;
        ctx.strokeStyle = '#1f1540';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + s * 12, cy - 2);
        ctx.quadraticCurveTo(cx + s * 48, cy - 28, cx + s * 46, cy + 4);
        ctx.quadraticCurveTo(cx + s * 32, cy + 18, cx + s * 14, cy + 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Plump glowing thunder bird body
      const bg = ctx.createRadialGradient(cx - 5, cy - 10, 4, cx, cy, 30);
      bg.addColorStop(0, '#f2e8ff');
      bg.addColorStop(0.55, '#9d76ff');
      bg.addColorStop(1, '#4b2ca8');
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#1b1238';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 24, 23, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Golden lightning head crest
      ctx.fillStyle = '#ffe054';
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - 20);
      ctx.lineTo(cx - 12, cy - 38);
      ctx.lineTo(cx - 1, cy - 28);
      ctx.lineTo(cx + 4, cy - 42);
      ctx.lineTo(cx + 10, cy - 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawCuteEyes(cy - 3, 9.5, '#6cf2ff');
      // Cute golden beak
      ctx.fillStyle = '#ffbe33';
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy + 4);
      ctx.lineTo(cx + 5, cy + 4);
      ctx.lineTo(cx, cy + 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (id === 'flame_qilin') {
      // Blazing mane halo behind head
      ctx.fillStyle = '#ff9824';
      ctx.strokeStyle = '#4a1208';
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 24, cy - 4 + Math.sin(a) * 22, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Qilin body + head
      const bg = ctx.createRadialGradient(cx - 6, cy - 10, 4, cx, cy, 32);
      bg.addColorStop(0, '#ffd478');
      bg.addColorStop(0.55, '#ff5c2e');
      bg.addColorStop(1, '#a81818');
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#380e0a';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12, 22, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy - 6, 24, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Golden dragon-qilin horns
      ctx.fillStyle = '#ffe066';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * 8, cy - 24);
        ctx.quadraticCurveTo(cx + s * 20, cy - 40, cx + s * 16, cy - 44);
        ctx.quadraticCurveTo(cx + s * 8, cy - 34, cx + s * 14, cy - 22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      drawCuteEyes(cy - 5, 9.5, '#ffe047');
    } else if (id === 'jade_turtle') {
      // Cute jade flippers
      ctx.fillStyle = '#6cf0b4';
      ctx.strokeStyle = '#14402d';
      ctx.lineWidth = 3;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(cx + s * 26, cy + 14, 11, 7, s * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Domed emerald-gold treasure shell
      const sg = ctx.createRadialGradient(cx - 8, cy - 10, 4, cx, cy, 34);
      sg.addColorStop(0, '#96ffd0');
      sg.addColorStop(0.55, '#2ab87c');
      sg.addColorStop(1, '#115e42');
      ctx.fillStyle = sg;
      ctx.strokeStyle = '#103624';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 30, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Golden hexagonal coin-rune shell trim
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 20, 15, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Cute head peeking out front-bottom + golden ingot crown on top!
      ctx.fillStyle = '#ffe066';
      ctx.strokeStyle = '#5c3608';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(cx - 12, cy - 28, 24, 12, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#8ef7c8';
      ctx.strokeStyle = '#103624';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16, 17, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawCuteEyes(cy + 14, 7.5, '#ffbe33');
    } else if (id === 'blood_bat') {
      // blood_bat (幽冥妖蝠) — wide crimson-violet bat wings + cute fangs!
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#6b1840';
        ctx.strokeStyle = '#1e0814';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + s * 10, cy - 4);
        ctx.quadraticCurveTo(cx + s * 46, cy - 30, cx + s * 48, cy + 6);
        ctx.quadraticCurveTo(cx + s * 36, cy + 2, cx + s * 30, cy + 14);
        ctx.quadraticCurveTo(cx + s * 20, cy + 4, cx + s * 12, cy + 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      const bg = ctx.createRadialGradient(cx - 4, cy - 8, 4, cx, cy, 28);
      bg.addColorStop(0, '#ff85b3');
      bg.addColorStop(0.55, '#b81d58');
      bg.addColorStop(1, '#3b0a24');
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#1c0612';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 22, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#8c1444';
        ctx.beginPath();
        ctx.moveTo(cx + s * 6, cy - 16);
        ctx.lineTo(cx + s * 22, cy - 38);
        ctx.lineTo(cx + s * 20, cy - 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      drawCuteEyes(cy - 2, 9, '#ff3b6b');
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy + 8);
      ctx.lineTo(cx - 3.5, cy + 14);
      ctx.lineTo(cx - 1, cy + 8);
      ctx.moveTo(cx + 1, cy + 8);
      ctx.lineTo(cx + 3.5, cy + 14);
      ctx.lineTo(cx + 6, cy + 8);
      ctx.closePath();
      ctx.fill();
    } else if (id === 'jade_deer') {
      // 碧玉灵鹿 — luminous jade fawn with golden blooming spirit antlers!
      ctx.strokeStyle = '#d49a2a';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * 10, cy - 18);
        ctx.quadraticCurveTo(cx + s * 22, cy - 34, cx + s * 28, cy - 42);
        ctx.moveTo(cx + s * 19, cy - 30);
        ctx.lineTo(cx + s * 12, cy - 40);
        ctx.stroke();
        // Little spirit blossom buds on antlers
        ctx.fillStyle = '#ff9ec4';
        ctx.beginPath();
        ctx.arc(cx + s * 28, cy - 42, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      const bg = ctx.createRadialGradient(cx - 6, cy - 10, 4, cx, cy, 32);
      bg.addColorStop(0, '#e8fff2');
      bg.addColorStop(0.55, '#58e89e');
      bg.addColorStop(1, '#18754b');
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#103b28';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 14, 21, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy - 5, 22, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cute deer ears
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#8affc4';
        ctx.beginPath();
        ctx.ellipse(cx + s * 23, cy - 10, 8, 5, s * -0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      drawCuteEyes(cy - 4, 9, '#24a86b');
      // Golden forehead jade leaf
      ctx.fillStyle = '#ffe878';
      ctx.beginPath();
      ctx.arc(cx, cy - 15, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'iron_tiger') {
      // 镇岳玄虎 — fierce chibi Golden White-Tiger with "王" forehead mark!
      const bg = ctx.createRadialGradient(cx - 6, cy - 8, 4, cx, cy, 34);
      bg.addColorStop(0, '#fff7d6');
      bg.addColorStop(0.55, '#ffb845');
      bg.addColorStop(1, '#9e4e10');
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#2e1606';
      ctx.lineWidth = 3.2;
      // Round tiger ears
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + s * 20, cy - 22, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(cx, cy + 14, 24, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy - 4, 27, 23, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cheek stripes & forehead 王 stripes
      ctx.strokeStyle = '#3d1c08';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - 19);
      ctx.lineTo(cx + 6, cy - 19);
      ctx.moveTo(cx - 5, cy - 14);
      ctx.lineTo(cx + 5, cy - 14);
      ctx.moveTo(cx, cy - 22);
      ctx.lineTo(cx, cy - 12);
      ctx.stroke();
      drawCuteEyes(cy - 2, 10.5, '#ff5c1a');
      // White muzzle
      ctx.fillStyle = '#fff9e6';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 8, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // celestial_dragon (太初应龙) — Mythic golden-cyan winged dragon with glowing pearl!
      // Radiant sky-gold celestial wings
      for (const s of [-1, 1]) {
        const wg = ctx.createLinearGradient(cx, cy - 20, cx + s * 48, cy + 14);
        wg.addColorStop(0, '#fff5b8');
        wg.addColorStop(0.55, '#64f2ff');
        wg.addColorStop(1, '#2678b8');
        ctx.fillStyle = wg;
        ctx.strokeStyle = '#18304d';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + s * 10, cy);
        ctx.quadraticCurveTo(cx + s * 48, cy - 36, cx + s * 50, cy - 2);
        ctx.quadraticCurveTo(cx + s * 36, cy + 18, cx + s * 12, cy + 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Coiled golden dragon body + head
      const bg = ctx.createRadialGradient(cx - 5, cy - 10, 4, cx, cy, 34);
      bg.addColorStop(0, '#fffbe0');
      bg.addColorStop(0.5, '#ffd44d');
      bg.addColorStop(1, '#c46c10');
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#3b1e06';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 13, 24, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy - 5, 25, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Imperial jade dragon horns
      ctx.strokeStyle = '#5cf0ff';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * 9, cy - 22);
        ctx.quadraticCurveTo(cx + s * 18, cy - 42, cx + s * 24, cy - 44);
        ctx.stroke();
      }
      // Floating dragon pearl above head
      ctx.fillStyle = '#7ef7ff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy - 34, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawCuteEyes(cy - 4, 10, '#38d8ff');
    }

    ctx.restore();
  }

  private static bakeMashupAssets(scene: Phaser.Scene): void {
    // 1. All 8 Spirit Beasts (148x148 HiDPI painted Guoman sprites with grounded shadow & subtle aura)
    for (const b of BEAST_LIST) {
      const rawBeast = this.getRawImage(scene, `raw_beast_${b.id}`);
      this.createCanvas(scene, getBeastTextureKey(b.id), 148, 148, (ctx, w, h) => {
        if (rawBeast) {
          const cx = w / 2;
          const glow = ctx.createRadialGradient(cx, h * 0.52, 8, cx, h * 0.52, 62);
          glow.addColorStop(0, `${b.colorHex}40`);
          glow.addColorStop(1, `${b.colorHex}00`);
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(cx, h * 0.52, 62, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(14, 38, 24, 0.36)';
          ctx.beginPath();
          ctx.ellipse(cx, h - 16, 36, 12, 0, 0, Math.PI * 2);
          ctx.fill();
          this.drawContain(ctx, rawBeast, 6, 4, w - 12, h - 14);
          return;
        }
        this.drawBeastArt(ctx, w, h, b.id, true);
      });
    }

    // 2. Capture Spirit Gourd (缚灵葫芦 — Xianxia Pal Sphere!)
    const rawGourd = this.getRawImage(scene, 'raw_prop_gourd');
    this.createCanvas(scene, 'prop_gourd', 76, 76, (ctx, w, h) => {
      if (rawGourd) {
        const glow = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, 34);
        glow.addColorStop(0, 'rgba(255, 224, 112, 0.65)');
        glow.addColorStop(1, 'rgba(255, 224, 112, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2);
        ctx.fill();
        this.drawContain(ctx, rawGourd, 4, 4, w - 8, h - 8);
        return;
      }
      const cx = w / 2;
      const cy = h / 2 + 2;
      const g = ctx.createRadialGradient(cx - 4, cy + 4, 2, cx, cy + 6, 18);
      g.addColorStop(0, '#fff4b0');
      g.addColorStop(0.55, '#f2b035');
      g.addColorStop(1, '#9e520a');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#2e1604';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy + 10, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy - 8, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Red silk waist ribbon & glowing capture seal
      ctx.strokeStyle = '#e02838';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy - 1);
      ctx.lineTo(cx + 9, cy - 1);
      ctx.stroke();
      ctx.fillStyle = '#64f7e8';
      ctx.beginPath();
      ctx.arc(cx, cy + 10, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // 3. Wandering Immortal Merchant Lantern Stall (云游仙商)
    const rawMerchant = this.getRawImage(scene, 'raw_prop_merchant');
    this.createCanvas(scene, 'prop_merchant', 164, 164, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2 + 10;
      const glow = ctx.createRadialGradient(cx, cy - 10, 8, cx, cy - 10, 74);
      glow.addColorStop(0, 'rgba(255, 224, 118, 0.78)');
      glow.addColorStop(0.6, 'rgba(255, 160, 56, 0.24)');
      glow.addColorStop(1, 'rgba(255, 160, 56, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy - 10, 74, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(20, 46, 26, 0.4)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 36, 48, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      if (rawMerchant) {
        this.drawContain(ctx, rawMerchant, 6, 4, w - 12, h - 14);
        return;
      }

      // Wooden counter
      ctx.fillStyle = '#7c4724';
      ctx.strokeStyle = '#29150a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx - 34, cy - 2, 68, 28, 6);
      ctx.fill();
      ctx.stroke();
      // Crimson-gold scalloped awning roof
      ctx.fillStyle = '#c92a2e';
      ctx.beginPath();
      ctx.moveTo(cx - 44, cy - 20);
      ctx.lineTo(cx, cy - 48);
      ctx.lineTo(cx + 44, cy - 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      // Glowing lanterns on sides
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#ffcf4d';
        ctx.strokeStyle = '#5c2008';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx + s * 36, cy - 10, 7, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#fff5cc';
      ctx.font = 'bold 22px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('商', cx, cy + 12);
    });
  }
}
