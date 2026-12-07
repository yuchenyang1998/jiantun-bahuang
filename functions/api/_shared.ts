export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run(): Promise<{ success: boolean; meta?: Record<string, unknown> }>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  exec(query: string): Promise<unknown>;
}

export interface Env {
  DB?: D1Database;
}

export interface PagesContext {
  request: Request;
  env: Env;
}

export interface PlayerSaveRow {
  sync_code: string;
  alias: string | null;
  alias_key: string | null;
  pass_hash: string | null;
  pass_salt: string | null;
  save_json: string;
  best_power: number;
  total_wins: number;
  total_kills: number;
  updated_at: number;
}

const CORS_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

export function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: CORS_HEADERS,
  });
}

let schemaInitialized = false;

export async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaInitialized) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS player_saves (
        sync_code TEXT PRIMARY KEY,
        alias TEXT,
        alias_key TEXT UNIQUE,
        pass_hash TEXT,
        pass_salt TEXT,
        save_json TEXT NOT NULL,
        best_power INTEGER NOT NULL DEFAULT 0,
        total_wins INTEGER NOT NULL DEFAULT 0,
        total_kills INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      )`
    )
    .run();
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_player_saves_alias_key ON player_saves(alias_key)`).run();
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_player_saves_power ON player_saves(best_power DESC)`).run();
  schemaInitialized = true;
}

export function normalizeSyncCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  let body = cleaned;
  if (body.startsWith('JT') && body.length === 10) {
    body = body.slice(2);
  }
  if (!/^[A-Z0-9]{8}$/.test(body)) return null;
  return `JT-${body.slice(0, 4)}-${body.slice(4, 8)}`;
}

export function normalizeAlias(raw: unknown): { display: string; key: string } | null {
  if (typeof raw !== 'string') return null;
  const display = raw.trim().replace(/\s+/g, '');
  if (display.length < 2 || display.length > 12) return null;
  return { display, key: display.toLowerCase() };
}

export function validatePasscode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const pass = raw.trim();
  if (pass.length < 4 || pass.length > 24) return null;
  return pass;
}

export function generateSalt(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPasscode(passcode: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`jtbh:${salt}:${passcode}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface ValidatedSavePayload {
  saveJson: string;
  bestPower: number;
  totalWins: number;
  totalKills: number;
}

export function validateSaveObject(raw: unknown): ValidatedSavePayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.version !== 'number' || typeof obj.spiritStones !== 'number') return null;

  const saveJson = JSON.stringify(obj);
  if (saveJson.length > 32_768) return null;

  const records = (obj.records ?? {}) as Record<string, Record<string, unknown>>;
  const surv = records.survival ?? {};
  const endl = records.endless ?? {};
  const bestPower = Math.max(Number(surv.bestPower ?? 0) || 0, Number(endl.bestPower ?? 0) || 0);
  const totalWins = Number(surv.wins ?? 0) || 0;
  const totalKills = Number(obj.totalKills ?? 0) || 0;

  return { saveJson, bestPower, totalWins, totalKills };
}
