import Phaser from 'phaser';
import './styles/main.css';
import { soundEngine } from './audio/SoundEngine';
import { BattleScene } from './game/BattleScene';
import { gameBridge } from './game/GameBridge';
import { RENDER_DPR } from './game/renderScale';
import { cloudSaveService } from './storage/CloudSaveService';
import { UIManager } from './ui/UIManager';

function bootstrap(): void {
  const gameParent = document.getElementById('game-container');
  const uiRoot = document.getElementById('ui-root');
  if (!gameParent || !uiRoot) return;

  const getBackingSize = () => ({
    width: Math.max(1, Math.round(window.innerWidth * RENDER_DPR)),
    height: Math.max(1, Math.round(window.innerHeight * RENDER_DPR)),
  });

  const initial = getBackingSize();

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: gameParent,
    backgroundColor: '#529b55',
    scale: {
      mode: Phaser.Scale.NONE,
      width: initial.width,
      height: initial.height,
    },
    render: {
      antialias: true,
      powerPreference: 'high-performance',
      roundPixels: false,
    },
    scene: [BattleScene],
  };

  const game = new Phaser.Game(config);
  new UIManager(uiRoot);
  void cloudSaveService.pullIfNewer();

  // Keep backing canvas crisp at RENDER_DPR on boot, viewport resize, iOS toolbar shifts & orientation changes
  const handleResize = () => {
    const { width, height } = getBackingSize();
    game.scale.resize(width, height);
    game.scale.updateBounds();
  };
  game.events.once(Phaser.Core.Events.READY, handleResize);
  window.addEventListener('resize', handleResize);
  window.visualViewport?.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', () => {
    window.setTimeout(handleResize, 120);
  });
  window.setTimeout(() => game.scale.updateBounds(), 60);

  // Unlock Web Audio & start serene Guofeng lobby BGM on first user interaction
  soundEngine.setBgm('lobby');
  const unlockOnce = () => {
    soundEngine.unlock();
  };
  document.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
  document.addEventListener('keydown', unlockOnce, { once: true });

  // Auto-pause and mute when switching apps or locking mobile screen
  const handleVisibility = () => {
    const hidden = document.hidden;
    soundEngine.setVisibilityMuted(hidden);
    if (hidden) {
      gameBridge.emit('setPaused', true);
    }
  };
  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('blur', () => {
    soundEngine.setVisibilityMuted(true);
    gameBridge.emit('setPaused', true);
  });
  window.addEventListener('focus', () => {
    soundEngine.setVisibilityMuted(false);
  });

  // Prevent iOS Safari pinch-zoom gesture during touch combat
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

  // Register lightweight PWA service worker in production
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

bootstrap();
