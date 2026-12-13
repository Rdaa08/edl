// Stockage côté serveur : Postgres (Neon) si DATABASE_URL est défini, sinon un fichier local (.data/) pour le développement.
import { neon } from '@neondatabase/serverless';
import { promises as fs } from 'node:fs';
import path from 'node:path';

type Row = { data: unknown; version: number; updated_at: string };

const dbUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || '';

let schemaReady: Promise<void> | null = null;
function db() {
  const sql = neon(dbUrl());
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS edl_state (id INT PRIMARY KEY, data JSONB NOT NULL, version INT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
      await sql`CREATE TABLE IF NOT EXISTS edl_push (endpoint TEXT PRIMARY KEY, subscription JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
      await sql`CREATE TABLE IF NOT EXISTS edl_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`;
    })().catch((e) => { schemaReady = null; throw e; });
  }
  return { sql, ready: schemaReady };
}

// ---------- Fichier local ----------
const dataDir = path.join(process.cwd(), '.data');
async function readJson<T>(file: string, fallback: T): Promise<T> {
  try { return JSON.parse(await fs.readFile(path.join(dataDir, file), 'utf8')) as T; } catch { return fallback; }
}
async function writeJson(file: string, value: unknown) {
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(path.join(dataDir, file), JSON.stringify(value, null, 2));
}

// ---------- État ----------
export async function getState(): Promise<{ data: unknown; version: number } | null> {
  if (!dbUrl()) return readJson<{ data: unknown; version: number } | null>('state.json', null);
  const { sql, ready } = db();
  await ready;
  const rows = (await sql`SELECT data, version, updated_at FROM edl_state WHERE id = 1`) as Row[];
  return rows[0] ? { data: rows[0].data, version: rows[0].version } : null;
}

/** Enregistre l'état si baseVersion correspond (ou si force). Renvoie la nouvelle version, ou null en cas de conflit. */
export async function putState(data: unknown, baseVersion: number, force = false): Promise<number | null> {
  if (!dbUrl()) {
    const cur = await getState();
    const v = cur?.version ?? 0;
    if (!force && v !== baseVersion) return null;
    await writeJson('state.json', { data, version: v + 1 });
    return v + 1;
  }
  const { sql, ready } = db();
  await ready;
  const json = JSON.stringify(data);
  if (force) {
    const rows = (await sql`INSERT INTO edl_state (id, data, version) VALUES (1, ${json}::jsonb, 1)
      ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, version = edl_state.version + 1, updated_at = now() RETURNING version`) as { version: number }[];
    return rows[0].version;
  }
  if (baseVersion === 0) {
    const rows = (await sql`INSERT INTO edl_state (id, data, version) VALUES (1, ${json}::jsonb, 1) ON CONFLICT (id) DO NOTHING RETURNING version`) as { version: number }[];
    return rows[0]?.version ?? null;
  }
  const rows = (await sql`UPDATE edl_state SET data = ${json}::jsonb, version = version + 1, updated_at = now()
    WHERE id = 1 AND version = ${baseVersion} RETURNING version`) as { version: number }[];
  return rows[0]?.version ?? null;
}

// ---------- Abonnements aux notifications ----------
export type PushSub = { endpoint: string; keys: { p256dh: string; auth: string } };

export async function listSubs(): Promise<PushSub[]> {
  if (!dbUrl()) return readJson<PushSub[]>('push.json', []);
  const { sql, ready } = db();
  await ready;
  const rows = (await sql`SELECT subscription FROM edl_push`) as { subscription: PushSub }[];
  return rows.map((r) => r.subscription);
}

export async function addSub(sub: PushSub) {
  if (!dbUrl()) {
    const subs = (await listSubs()).filter((s) => s.endpoint !== sub.endpoint);
    return writeJson('push.json', [...subs, sub]);
  }
  const { sql, ready } = db();
  await ready;
  await sql`INSERT INTO edl_push (endpoint, subscription) VALUES (${sub.endpoint}, ${JSON.stringify(sub)}::jsonb)
    ON CONFLICT (endpoint) DO UPDATE SET subscription = EXCLUDED.subscription`;
}

export async function removeSub(endpoint: string) {
  if (!dbUrl()) return writeJson('push.json', (await listSubs()).filter((s) => s.endpoint !== endpoint));
  const { sql, ready } = db();
  await ready;
  await sql`DELETE FROM edl_push WHERE endpoint = ${endpoint}`;
}

// ---------- Marqueurs (notifications déjà envoyées) ----------
export async function getMeta(key: string): Promise<string | null> {
  if (!dbUrl()) return (await readJson<Record<string, string>>('meta.json', {}))[key] ?? null;
  const { sql, ready } = db();
  await ready;
  const rows = (await sql`SELECT value FROM edl_meta WHERE key = ${key}`) as { value: string }[];
  return rows[0]?.value ?? null;
}

export async function setMeta(key: string, value: string) {
  if (!dbUrl()) {
    const m = await readJson<Record<string, string>>('meta.json', {});
    m[key] = value;
    return writeJson('meta.json', m);
  }
  const { sql, ready } = db();
  await ready;
  await sql`INSERT INTO edl_meta (key, value) VALUES (${key}, ${value}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
}

/** Écrit seulement si la clé n'existe pas, puis renvoie la valeur gardée (évite deux générations concurrentes). */
export async function setMetaIfAbsent(key: string, value: string): Promise<string> {
  if (!dbUrl()) {
    const cur = await getMeta(key);
    if (cur) return cur;
    await setMeta(key, value);
    return value;
  }
  const { sql, ready } = db();
  await ready;
  await sql`INSERT INTO edl_meta (key, value) VALUES (${key}, ${value}) ON CONFLICT (key) DO NOTHING`;
  return (await getMeta(key)) ?? value;
}
