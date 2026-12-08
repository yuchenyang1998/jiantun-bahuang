import Phaser from 'phaser';
import { saveManager } from '../storage/SaveManager';
import { RENDER_DPR } from './renderScale';

export class VirtualJoystick {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly baseOuter: Phaser.GameObjects.Arc;
  private readonly baseInner: Phaser.GameObjects.Arc;
  private readonly thumb: Phaser.GameObjects.Arc;

  private activePointerId: number | null = null;
  private enabled = false;
  private originX = 0;
  private originY = 0;
  private readonly maxRadius = 56 * RENDER_DPR;

  public x = 0;
  public y = 0;
  public active = false;

  private keys?: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
  };

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    this.baseOuter = scene.add
      .arc(0, 0, this.maxRadius, 0, 360, false, 0x123326, 0.34)
      .setStrokeStyle(2.2 * RENDER_DPR, 0xfff3c8, 0.76);

    this.baseInner = scene.add
      .arc(0, 0, this.maxRadius * 0.48, 0, 360, false, 0xf4cf73, 0.14)
      .setStrokeStyle(1.2 * RENDER_DPR, 0xf4cf73, 0.46);

    this.thumb = scene.add
      .arc(0, 0, 22 * RENDER_DPR, 0, 360, false, 0xf5d47a, 0.88)
      .setStrokeStyle(2.4 * RENDER_DPR, 0x264d3b, 0.92);

    this.root = scene.add
      .container(0, 0, [this.baseOuter, this.baseInner, this.thumb])
      .setScrollFactor(0)
      .setDepth(200)
      .setVisible(false);

    if (scene.input.keyboard) {
      // enableCapture = false so W/A/S/D and arrow keys remain usable inside HTML inputs
      this.keys = {
        up: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP, false),
        down: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN, false),
        left: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT, false),
        right: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT, false),
        w: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W, false),
        a: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A, false),
        s: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S, false),
        d: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D, false),
      };
    }

    scene.input.on('pointerdown', this.handleDown, this);
    scene.input.on('pointermove', this.handleMove, this);
    scene.input.on('pointerup', this.handleUp, this);
    scene.input.on('pointerupoutside', this.handleUp, this);
    scene.input.on('gameout', this.reset, this);
  }

  private syncRootTransform(): { cx: number; cy: number } {
    const cam = this.scene.cameras.main;
    const cx = cam.width * 0.5;
    const cy = cam.height * 0.5;
    const invZoom = 1 / Math.max(0.1, cam.zoom);
    this.root.setPosition(cx, cy).setScale(invZoom);
    return { cx, cy };
  }

  private getFixedAnchor(): { x: number; y: number } {
    const cam = this.scene.cameras.main;
    return {
      x: Math.min(108 * RENDER_DPR, cam.width * 0.24),
      y: cam.height - 126 * RENDER_DPR,
    };
  }

  private handleDown(pointer: Phaser.Input.Pointer): void {
    if (!this.enabled || this.activePointerId !== null) return;
    // Ignore touches on top HUD, top-left minimap, top-right leaderboard, or bottom-right skill buttons
    const w = this.scene.cameras.main.width;
    const h = this.scene.cameras.main.height;
    const d = RENDER_DPR;
    if (pointer.y < 84 * d) return;
    if (pointer.x < 112 * d && pointer.y < 192 * d) return;
    if (pointer.x > w - 125 * d && pointer.y < 178 * d) return;
    if (pointer.x > w - 180 * d && pointer.y > h - 235 * d) return;

    this.activePointerId = pointer.id;
    this.active = true;

    const mode = saveManager.get().settings.joystickMode;
    if (mode === 'fixed') {
      const anchor = this.getFixedAnchor();
      this.originX = anchor.x;
      this.originY = anchor.y;
    } else {
      this.originX = pointer.x;
      this.originY = pointer.y;
    }

    const { cx, cy } = this.syncRootTransform();
    const ox = this.originX - cx;
    const oy = this.originY - cy;
    this.baseOuter.setPosition(ox, oy);
    this.baseInner.setPosition(ox, oy);
    this.thumb.setPosition(ox, oy);
    this.root.setVisible(true);
    this.updateStick(pointer.x, pointer.y);
  }

  private handleMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.activePointerId) return;
    this.updateStick(pointer.x, pointer.y);
  }

  private handleUp(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.activePointerId) return;
    this.reset();
  }

  private updateStick(px: number, py: number): void {
    const { cx, cy } = this.syncRootTransform();
    const dx = px - this.originX;
    const dy = py - this.originY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(this.maxRadius, dist);
    const angle = Math.atan2(dy, dx);

    const tx = this.originX + Math.cos(angle) * clamped;
    const ty = this.originY + Math.sin(angle) * clamped;
    this.baseOuter.setPosition(this.originX - cx, this.originY - cy);
    this.baseInner.setPosition(this.originX - cx, this.originY - cy);
    this.thumb.setPosition(tx - cx, ty - cy);

    if (dist > 6 * RENDER_DPR) {
      const mag = clamped / this.maxRadius;
      this.x = Math.cos(angle) * mag;
      this.y = Math.sin(angle) * mag;
    } else {
      this.x = 0;
      this.y = 0;
    }
  }

  public getVector(): { x: number; y: number } {
    if (this.active) {
      return { x: this.x, y: this.y };
    }
    const activeTag = document.activeElement?.tagName;
    if (this.keys && activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
      let kx = 0;
      let ky = 0;
      if (this.keys.left.isDown || this.keys.a.isDown) kx -= 1;
      if (this.keys.right.isDown || this.keys.d.isDown) kx += 1;
      if (this.keys.up.isDown || this.keys.w.isDown) ky -= 1;
      if (this.keys.down.isDown || this.keys.s.isDown) ky += 1;
      if (kx !== 0 || ky !== 0) {
        const len = Math.hypot(kx, ky);
        return { x: kx / len, y: ky / len };
      }
    }
    return { x: 0, y: 0 };
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.reset();
  }

  public syncZoom(): void {
    if (!this.root.visible) return;
    const { cx, cy } = this.syncRootTransform();
    if (!this.active && saveManager.get().settings.joystickMode === 'fixed') {
      const anchor = this.getFixedAnchor();
      const ox = anchor.x - cx;
      const oy = anchor.y - cy;
      this.baseOuter.setPosition(ox, oy);
      this.baseInner.setPosition(ox, oy);
      this.thumb.setPosition(ox, oy);
    }
  }

  public reset(): void {
    this.activePointerId = null;
    this.active = false;
    this.x = 0;
    this.y = 0;
    const isFixed = this.enabled && saveManager.get().settings.joystickMode === 'fixed';
    if (isFixed) {
      const anchor = this.getFixedAnchor();
      const { cx, cy } = this.syncRootTransform();
      const ox = anchor.x - cx;
      const oy = anchor.y - cy;
      this.baseOuter.setPosition(ox, oy);
      this.baseInner.setPosition(ox, oy);
      this.thumb.setPosition(ox, oy);
      this.root.setVisible(true);
    } else {
      this.root.setVisible(false);
    }
  }

  public destroy(): void {
    this.scene.input.off('pointerdown', this.handleDown, this);
    this.scene.input.off('pointermove', this.handleMove, this);
    this.scene.input.off('pointerup', this.handleUp, this);
    this.scene.input.off('pointerupoutside', this.handleUp, this);
    this.scene.input.off('gameout', this.reset, this);
    this.root.destroy(true);
  }
}
