import {
  ensureSchema,
  jsonResponse,
  normalizeSyncCode,
  validateSaveObject,
  type PagesContext,
  type PlayerSaveRow,
} from './_shared';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const db = context.env.DB;
  if (!db) {
    return jsonResponse({ ok: false, code: 'DB_NOT_BOUND', message: '云端数据库尚未绑定' }, 503);
  }

  try {
    await ensureSchema(db);
    const url = new URL(context.request.url);
    const syncCode = normalizeSyncCode(url.searchParams.get('code'));
    if (!syncCode) {
      return jsonResponse({ ok: false, message: '仙缘码格式不正确（示例：JT-XXXX-XXXX）' }, 400);
    }

    const row = await db
      .prepare('SELECT sync_code, alias, save_json, updated_at FROM player_saves WHERE sync_code = ?')
      .bind(syncCode)
      .first<Pick<PlayerSaveRow, 'sync_code' | 'alias' | 'save_json' | 'updated_at'>>();

    if (!row) {
      return jsonResponse({ ok: true, found: false, message: '未找到该仙缘码对应的云端存档' }, 200);
    }

    return jsonResponse({
      ok: true,
      found: true,
      syncCode: row.sync_code,
      alias: row.alias ?? undefined,
      updatedAt: row.updated_at,
      save: JSON.parse(row.save_json),
    });
  } catch {
    return jsonResponse({ ok: false, message: '读取云端存档失败，请稍后重试' }, 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const db = context.env.DB;
  if (!db) {
    return jsonResponse({ ok: false, code: 'DB_NOT_BOUND', message: '云端数据库尚未绑定' }, 503);
  }

  try {
    await ensureSchema(db);
    const body = (await context.request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return jsonResponse({ ok: false, message: '请求数据无效' }, 400);
    }

    const syncCode = normalizeSyncCode(body.syncCode);
    if (!syncCode) {
      return jsonResponse({ ok: false, message: '仙缘码无效' }, 400);
    }

    const validated = validateSaveObject(body.save);
    if (!validated) {
      return jsonResponse({ ok: false, message: '存档格式校验失败' }, 400);
    }

    const now = Date.now();
    await db
      .prepare(
        `INSERT INTO player_saves (sync_code, save_json, best_power, total_wins, total_kills, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(sync_code) DO UPDATE SET
           save_json = excluded.save_json,
           best_power = excluded.best_power,
           total_wins = excluded.total_wins,
           total_kills = excluded.total_kills,
           updated_at = excluded.updated_at`
      )
      .bind(syncCode, validated.saveJson, validated.bestPower, validated.totalWins, validated.totalKills, now)
      .run();

    const row = await db
      .prepare('SELECT alias FROM player_saves WHERE sync_code = ?')
      .bind(syncCode)
      .first<{ alias: string | null }>();

    return jsonResponse({
      ok: true,
      syncCode,
      alias: row?.alias ?? undefined,
      updatedAt: now,
    });
  } catch {
    return jsonResponse({ ok: false, message: '上传云端存档失败，请稍后重试' }, 500);
  }
}
