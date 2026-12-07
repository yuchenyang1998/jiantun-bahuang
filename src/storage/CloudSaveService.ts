import { gameBridge } from '../game/GameBridge';
import type { SaveData } from '../types';
import { saveManager } from './SaveManager';

export interface CloudActionResult {
  ok: boolean;
  message: string;
  offline?: boolean;
}

export interface GlobalLeaderboardEntry {
  rank: number;
  name: string;
  bestPower: number;
  totalWins: number;
  totalKills: number;
  isMe: boolean;
}

export interface GlobalLeaderboardResult {
  ok: boolean;
  entries: GlobalLeaderboardEntry[];
  myRank: {
    rank: number;
    name: string;
    bestPower: number;
    totalWins: number;
    totalKills: number;
  } | null;
  message?: string;
}

class CloudSaveServiceImpl {
  private syncing = false;
  private pendingSilentSync = false;
  private listeners = new Set<() => void>();

  public isSyncing(): boolean {
    return this.syncing;
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  public async syncUp(silent = true): Promise<CloudActionResult> {
    if (this.syncing) {
      if (silent) {
        this.pendingSilentSync = true;
      }
      return { ok: false, message: '正在同步中…' };
    }
    this.syncing = true;
    this.pendingSilentSync = false;
    this.notify();

    try {
      const current = saveManager.get();
      const res = await fetch('/api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          syncCode: current.cloud.syncCode,
          save: current,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
        alias?: string;
        updatedAt?: number;
        message?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        const offline = res.status === 404 || res.status === 503 || data?.code === 'DB_NOT_BOUND';
        return {
          ok: false,
          offline,
          message: offline
            ? '云端尚未启用（请先在 Cloudflare Workers 绑定 D1 数据库）'
            : (data?.message ?? '云端同步失败'),
        };
      }

      saveManager.updateCloudMeta({
        alias: data.alias ?? current.cloud.alias,
        lastSyncedAt: data.updatedAt ?? Date.now(),
      });
      return { ok: true, message: '云端存档已同步' };
    } catch {
      return {
        ok: false,
        offline: true,
        message: silent ? '' : '网络不可用，已保存在本地',
      };
    } finally {
      this.syncing = false;
      this.notify();
      if (this.pendingSilentSync) {
        this.pendingSilentSync = false;
        void this.syncUp(true);
      }
    }
  }

  public async pullIfNewer(): Promise<void> {
    const current = saveManager.get();
    if (!current.cloud.lastSyncedAt) return;
    try {
      const res = await fetch(`/api/save?code=${encodeURIComponent(current.cloud.syncCode)}`);
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        found?: boolean;
        syncCode?: string;
        alias?: string;
        updatedAt?: number;
        save?: Partial<SaveData>;
      } | null;
      if (!data?.ok || !data.found || !data.save || !data.updatedAt) return;
      if (data.updatedAt > current.cloud.lastSyncedAt + 2000) {
        saveManager.replaceFromCloud(data.save, {
          syncCode: data.syncCode ?? current.cloud.syncCode,
          alias: data.alias,
          lastSyncedAt: data.updatedAt,
        });
        gameBridge.emit('previewCharacter', saveManager.get().selectedCharacterId);
        this.notify();
      }
    } catch {
      // Silently ignore offline startup pull
    }
  }

  public async restoreByCode(rawCode: string): Promise<CloudActionResult> {
    const code = rawCode.trim();
    if (!code) return { ok: false, message: '请输入仙缘码' };
    this.syncing = true;
    this.notify();

    try {
      const res = await fetch(`/api/save?code=${encodeURIComponent(code)}`);
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        found?: boolean;
        code?: string;
        syncCode?: string;
        alias?: string;
        updatedAt?: number;
        save?: Partial<SaveData>;
        message?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        const offline = res.status === 404 || res.status === 503 || data?.code === 'DB_NOT_BOUND';
        return {
          ok: false,
          offline,
          message: offline ? '云端尚未启用（请先绑定 D1 数据库）' : (data?.message ?? '查询失败'),
        };
      }

      if (!data.found || !data.save || !data.syncCode) {
        return { ok: false, message: data.message ?? '未找到该仙缘码对应的存档' };
      }

      saveManager.replaceFromCloud(data.save, {
        syncCode: data.syncCode,
        alias: data.alias,
        lastSyncedAt: data.updatedAt ?? Date.now(),
      });
      gameBridge.emit('previewCharacter', saveManager.get().selectedCharacterId);
      return { ok: true, message: '云端存档已恢复！' };
    } catch {
      return { ok: false, offline: true, message: '网络连接失败，请稍后重试' };
    } finally {
      this.syncing = false;
      this.notify();
    }
  }

  public async bindAlias(alias: string, passcode: string): Promise<CloudActionResult> {
    this.syncing = true;
    this.notify();

    try {
      const current = saveManager.get();
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bind',
          syncCode: current.cloud.syncCode,
          alias,
          passcode,
          save: current,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
        alias?: string;
        updatedAt?: number;
        message?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        const offline = res.status === 404 || res.status === 503 || data?.code === 'DB_NOT_BOUND';
        return {
          ok: false,
          offline,
          message: offline ? '云端尚未启用（请先绑定 D1 数据库）' : (data?.message ?? '绑定失败'),
        };
      }

      saveManager.updateCloudMeta({
        alias: data.alias ?? alias.trim(),
        lastSyncedAt: data.updatedAt ?? Date.now(),
      });
      return { ok: true, message: data.message ?? '道号绑定成功，已同步云端' };
    } catch {
      return { ok: false, offline: true, message: '网络连接失败，请稍后重试' };
    } finally {
      this.syncing = false;
      this.notify();
    }
  }

  public async loginByAlias(alias: string, passcode: string): Promise<CloudActionResult> {
    this.syncing = true;
    this.notify();

    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', alias, passcode }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
        syncCode?: string;
        alias?: string;
        updatedAt?: number;
        save?: Partial<SaveData>;
        message?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.save || !data.syncCode) {
        const offline = res.status === 404 || res.status === 503 || data?.code === 'DB_NOT_BOUND';
        return {
          ok: false,
          offline,
          message: offline ? '云端尚未启用（请先绑定 D1 数据库）' : (data?.message ?? '道号或口令有误'),
        };
      }

      saveManager.replaceFromCloud(data.save, {
        syncCode: data.syncCode,
        alias: data.alias,
        lastSyncedAt: data.updatedAt ?? Date.now(),
      });
      gameBridge.emit('previewCharacter', saveManager.get().selectedCharacterId);
      return { ok: true, message: '云端存档已找回！' };
    } catch {
      return { ok: false, offline: true, message: '网络连接失败，请稍后重试' };
    } finally {
      this.syncing = false;
      this.notify();
    }
  }

  public async fetchLeaderboard(): Promise<GlobalLeaderboardResult> {
    try {
      const code = saveManager.get().cloud.syncCode;
      const res = await fetch(`/api/leaderboard?code=${encodeURIComponent(code)}`);
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
        entries?: GlobalLeaderboardEntry[];
        myRank?: GlobalLeaderboardResult['myRank'];
        message?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        const offline = res.status === 404 || res.status === 503 || data?.code === 'DB_NOT_BOUND';
        return {
          ok: false,
          entries: [],
          myRank: null,
          message: offline ? '云端榜单暂未开启' : (data?.message ?? '加载榜单失败'),
        };
      }

      return {
        ok: true,
        entries: data.entries ?? [],
        myRank: data.myRank ?? null,
      };
    } catch {
      return {
        ok: false,
        entries: [],
        myRank: null,
        message: '网络不可用，无法拉取全服榜单',
      };
    }
  }
}

export const cloudSaveService = new CloudSaveServiceImpl();
