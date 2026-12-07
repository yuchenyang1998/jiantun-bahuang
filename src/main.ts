import Phaser from 'phaser';
import './styles/main.css';
import { soundEngine } from './audio/SoundEngine';
import { BattleScene } from './game/BattleScene';
import { gameBridge } from './game/GameBridge';
import { cloudSaveService } from './storage/CloudSaveService';
import { UIManager } from './ui/UIManager';

function bootstrap(): void {
  const gameParent = document.getElementById('game-container');
  const uiRoot = document.getElementById('ui-root');
  if (!gameParent || !uiRoot) return;

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: gameParent,
    backgroundColor: '#529b55',
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    render: {
      antialias: true,
      powerPreference: 'high-performance',
      roundPixels: false,
    },
    scene: [BattleScene],
  };

  new Phaser.Game(config);
  new UIManager(uiRoot);
  void cloudSaveService.pullIfNewer();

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
