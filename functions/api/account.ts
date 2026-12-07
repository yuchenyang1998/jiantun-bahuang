import {
  ensureSchema,
  generateSalt,
  hashPasscode,
  jsonResponse,
  normalizeAlias,
  normalizeSyncCode,
  timingSafeEqual,
  validatePasscode,
  validateSaveObject,
  type PagesContext,
  type PlayerSaveRow,
} from './_shared';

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

    const action = body.action;

    if (action === 'bind') {
      const syncCode = normalizeSyncCode(body.syncCode);
      const aliasInfo = normalizeAlias(body.alias);
      const passcode = validatePasscode(body.passcode);
      const validated = validateSaveObject(body.save);

      if (!syncCode) return jsonResponse({ ok: false, message: '仙缘码无效' }, 400);
      if (!aliasInfo) return jsonResponse({ ok: false, message: '道号需为 2~12 位中英文或数字' }, 400);
      if (!passcode) return jsonResponse({ ok: false, message: '口令需为 4~24 位字符' }, 400);
      if (!validated) return jsonResponse({ ok: false, message: '存档数据无效' }, 400);

      // Check whether this alias is already owned by another sync_code
      const existing = await db
        .prepare('SELECT sync_code FROM player_saves WHERE alias_key = ?')
        .bind(aliasInfo.key)
        .first<{ sync_code: string }>();

      if (existing && existing.sync_code !== syncCode) {
        return jsonResponse({ ok: false, message: '该道号已被其他道友使用，请换一个' }, 409);
      }

      const salt = generateSalt();
      const passHash = await hashPasscode(passcode, salt);
      const now = Date.now();

      await db
        .prepare(
          `INSERT INTO player_saves (sync_code, alias, alias_key, pass_hash, pass_salt, save_json, best_power, total_wins, total_kills, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(sync_code) DO UPDATE SET
             alias = excluded.alias,
             alias_key = excluded.alias_key,
             pass_hash = excluded.pass_hash,
             pass_salt = excluded.pass_salt,
             save_json = excluded.save_json,
             best_power = excluded.best_power,
             total_wins = excluded.total_wins,
             total_kills = excluded.total_kills,
             updated_at = excluded.updated_at`
        )
        .bind(
          syncCode,
          aliasInfo.display,
          aliasInfo.key,
          passHash,
          salt,
          validated.saveJson,
          validated.bestPower,
          validated.totalWins,
          validated.totalKills,
          now
        )
        .run();

      return jsonResponse({
        ok: true,
        syncCode,
        alias: aliasInfo.display,
        updatedAt: now,
        message: '道号绑定成功，存档已同步云端',
      });
    }

    if (action === 'login') {
      const aliasInfo = normalizeAlias(body.alias);
      const passcode = validatePasscode(body.passcode);
      if (!aliasInfo || !passcode) {
        return jsonResponse({ ok: false, message: '请输入正确的道号和口令' }, 400);
      }

      const row = await db
        .prepare('SELECT sync_code, alias, pass_hash, pass_salt, save_json, updated_at FROM player_saves WHERE alias_key = ?')
        .bind(aliasInfo.key)
        .first<Pick<PlayerSaveRow, 'sync_code' | 'alias' | 'pass_hash' | 'pass_salt' | 'save_json' | 'updated_at'>>();

      if (!row || !row.pass_hash || !row.pass_salt) {
        return jsonResponse({ ok: false, message: '道号或口令有误' }, 401);
      }

      const computed = await hashPasscode(passcode, row.pass_salt);
      if (!timingSafeEqual(computed, row.pass_hash)) {
        return jsonResponse({ ok: false, message: '道号或口令有误' }, 401);
      }

      return jsonResponse({
        ok: true,
        syncCode: row.sync_code,
        alias: row.alias ?? aliasInfo.display,
        updatedAt: row.updated_at,
        save: JSON.parse(row.save_json),
        message: '云端存档已找回',
      });
    }

    return jsonResponse({ ok: false, message: '不支持的操作类型' }, 400);
  } catch {
    return jsonResponse({ ok: false, message: '云端服务异常，请稍后重试' }, 500);
  }
}
