import { ensureSchema, jsonResponse, normalizeSyncCode, type PagesContext } from './_shared';

interface LeaderboardRow {
  sync_code: string;
  alias: string | null;
  best_power: number;
  total_wins: number;
  total_kills: number;
}

function formatPublicName(row: Pick<LeaderboardRow, 'sync_code' | 'alias'>): string {
  if (row.alias && row.alias.trim().length > 0) {
    return row.alias.trim();
  }
  const tail = row.sync_code.slice(-4);
  return `隐世剑修·${tail}`;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const db = context.env.DB;
  if (!db) {
    return jsonResponse({ ok: false, code: 'DB_NOT_BOUND', message: '云端数据库尚未绑定' }, 503);
  }

  try {
    await ensureSchema(db);
    const url = new URL(context.request.url);
    const myCode = normalizeSyncCode(url.searchParams.get('code'));

    const topRes = await db
      .prepare(
        `SELECT sync_code, alias, best_power, total_wins, total_kills
         FROM player_saves
         WHERE best_power > 0
         ORDER BY best_power DESC, total_wins DESC, total_kills DESC
         LIMIT 20`
      )
      .all<LeaderboardRow>();

    const entries = topRes.results.map((row, idx) => ({
      rank: idx + 1,
      name: formatPublicName(row),
      bestPower: row.best_power,
      totalWins: row.total_wins,
      totalKills: row.total_kills,
      isMe: myCode !== null && row.sync_code === myCode,
    }));

    let myRank: {
      rank: number;
      name: string;
      bestPower: number;
      totalWins: number;
      totalKills: number;
    } | null = null;

    if (myCode) {
      const me = await db
        .prepare('SELECT sync_code, alias, best_power, total_wins, total_kills FROM player_saves WHERE sync_code = ?')
        .bind(myCode)
        .first<LeaderboardRow>();

      if (me && me.best_power > 0) {
        const higher = await db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM player_saves
             WHERE best_power > ?
                OR (best_power = ? AND total_wins > ?)
                OR (best_power = ? AND total_wins = ? AND total_kills > ?)`
          )
          .bind(me.best_power, me.best_power, me.total_wins, me.best_power, me.total_wins, me.total_kills)
          .first<{ cnt: number }>();

        myRank = {
          rank: (higher?.cnt ?? 0) + 1,
          name: formatPublicName(me),
          bestPower: me.best_power,
          totalWins: me.total_wins,
          totalKills: me.total_kills,
        };
      }
    }

    return jsonResponse({
      ok: true,
      entries,
      myRank,
    });
  } catch {
    return jsonResponse({ ok: false, message: '读取天骄总榜失败，请稍后重试' }, 500);
  }
}
