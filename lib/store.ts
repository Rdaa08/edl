// Stockage côté serveur : Postgres (Neon) si DATABASE_URL est défini, sinon des fichiers locaux (.data/) pour le développement.
import { neon } from '@neondatabase/serverless';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export type Role = 'capitaine' | 'membre';
export type User = { id: string; username: string; name: string; pass: string; role: Role; mustChange: boolean; createdAt: string };
export type PushSub = { endpoint: string; keys: { p256dh: string; auth: string } };
export type GroupEvent = { key: string; userId: string | null; kind: string; text: string; createdAt: string };

const dbUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || '';

let schemaReady: Promise<void> | null = null;
function db() {
  const sql = neon(dbUrl());
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS edl_state (id INT PRIMARY KEY, data JSONB NOT NULL, version INT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
      await sql`CREATE TABLE IF NOT EXISTS edl_push (endpoint TEXT PRIMARY KEY, subscription JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
      await sql`ALTER TABLE edl_push ADD COLUMN IF NOT EXISTS user_id TEXT`;
      await sql`CREATE TABLE IF NOT EXISTS edl_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`;
      await sql`CREATE TABLE IF NOT EXISTS edl_users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pass TEXT NOT NULL,
        role TEXT NOT NULL, must_change BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
      await sql`CREATE TABLE IF NOT EXISTS edl_user_state (user_id TEXT PRIMARY KEY, data JSONB NOT NULL, version INT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
      await sql`CREATE TABLE IF NOT EXISTS edl_events (key TEXT PRIMARY KEY, user_id TEXT, kind TEXT NOT NULL, text TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
    })().catch((e) => { schemaReady = null; throw e; });
  }
  return { sql, ready: schemaReady };
}
async function q() {
  const { sql, ready } = db();
  await ready;
  return sql;
}

// ---------- Fichiers locaux ----------
const dataDir = path.join(process.cwd(), '.data');
async function readJson<T>(file: string, fallback: T): Promise<T> {
  try { return JSON.parse(await fs.readFile(path.join(dataDir, file), 'utf8')) as T; } catch { return fallback; }
}
async function writeJson(file: string, value: unknown) {
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(path.join(dataDir, file), JSON.stringify(value, null, 2));
}

// ---------- Comptes ----------
type UserRow = { id: string; username: string; name: string; pass: string; role: Role; must_change: boolean; created_at: string };
const toUser = (r: UserRow): User => ({ id: r.id, username: r.username, name: r.name, pass: r.pass, role: r.role, mustChange: r.must_change, createdAt: String(r.created_at) });

export async function listUsers(): Promise<User[]> {
  if (!dbUrl()) return readJson<User[]>('users.json', []);
  const sql = await q();
  return ((await sql`SELECT * FROM edl_users ORDER BY created_at`) as UserRow[]).map(toUser);
}

export async function getUser(id: string): Promise<User | null> {
  return (await listUsers()).find((u) => u.id === id) ?? null;
}

export async function getUserByName(username: string): Promise<User | null> {
  const u = username.trim().toLowerCase();
  return (await listUsers()).find((x) => x.username === u) ?? null;
}

export async function countUsers(): Promise<number> {
  if (!dbUrl()) return (await listUsers()).length;
  const sql = await q();
  return Number(((await sql`SELECT count(*)::int AS n FROM edl_users`) as { n: number }[])[0].n);
}

/** Crée un compte. Renvoie false si l'identifiant est déjà pris. */
export async function createUser(u: User): Promise<boolean> {
  if (!dbUrl()) {
    const users = await listUsers();
    if (users.some((x) => x.username === u.username)) return false;
    await writeJson('users.json', [...users, u]);
    return true;
  }
  const sql = await q();
  const rows = await sql`INSERT INTO edl_users (id, username, name, pass, role, must_change) VALUES (${u.id}, ${u.username}, ${u.name}, ${u.pass}, ${u.role}, ${u.mustChange})
    ON CONFLICT (username) DO NOTHING RETURNING id`;
  return rows.length > 0;
}

export async function updateUser(id: string, patch: Partial<Pick<User, 'pass' | 'mustChange' | 'name'>>) {
  if (!dbUrl()) {
    const users = await listUsers();
    return writeJson('users.json', users.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }
  const sql = await q();
  if (patch.pass !== undefined) await sql`UPDATE edl_users SET pass = ${patch.pass} WHERE id = ${id}`;
  if (patch.mustChange !== undefined) await sql`UPDATE edl_users SET must_change = ${patch.mustChange} WHERE id = ${id}`;
  if (patch.name !== undefined) await sql`UPDATE edl_users SET name = ${patch.name} WHERE id = ${id}`;
}

export async function deleteUser(id: string) {
  if (!dbUrl()) {
    await writeJson('users.json', (await listUsers()).filter((x) => x.id !== id));
    await fs.rm(path.join(dataDir, `state-${id}.json`), { force: true });
    await writeJson('push.json', (await readJson<(PushSub & { userId?: string })[]>('push.json', [])).filter((s) => s.userId !== id));
    return;
  }
  const sql = await q();
  await sql`DELETE FROM edl_users WHERE id = ${id}`;
  await sql`DELETE FROM edl_user_state WHERE user_id = ${id}`;
  await sql`DELETE FROM edl_push WHERE user_id = ${id}`;
}

// ---------- État de chaque membre ----------
export async function getState(userId: string): Promise<{ data: unknown; version: number } | null> {
  if (!dbUrl()) return readJson<{ data: unknown; version: number } | null>(`state-${userId}.json`, null);
  const sql = await q();
  const rows = (await sql`SELECT data, version FROM edl_user_state WHERE user_id = ${userId}`) as { data: unknown; version: number }[];
  return rows[0] ?? null;
}

/** Enregistre l'état si baseVersion correspond (ou si force). Renvoie la nouvelle version, ou null en cas de conflit. */
export async function putState(userId: string, data: unknown, baseVersion: number, force = false): Promise<number | null> {
  if (!dbUrl()) {
    const cur = await getState(userId);
    const v = cur?.version ?? 0;
    if (!force && v !== baseVersion) return null;
    await writeJson(`state-${userId}.json`, { data, version: v + 1 });
    return v + 1;
  }
  const sql = await q();
  const json = JSON.stringify(data);
  if (force) {
    const rows = (await sql`INSERT INTO edl_user_state (user_id, data, version) VALUES (${userId}, ${json}::jsonb, 1)
      ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, version = edl_user_state.version + 1, updated_at = now() RETURNING version`) as { version: number }[];
    return rows[0].version;
  }
  if (baseVersion === 0) {
    const rows = (await sql`INSERT INTO edl_user_state (user_id, data, version) VALUES (${userId}, ${json}::jsonb, 1) ON CONFLICT (user_id) DO NOTHING RETURNING version`) as { version: number }[];
    return rows[0]?.version ?? null;
  }
  const rows = (await sql`UPDATE edl_user_state SET data = ${json}::jsonb, version = version + 1, updated_at = now()
    WHERE user_id = ${userId} AND version = ${baseVersion} RETURNING version`) as { version: number }[];
  return rows[0]?.version ?? null;
}

/**
 * Reprise de la version à une personne : les données et les appareils abonnés de l'ancienne installation
 * passent au premier compte (le capitaine). Sans effet s'il n'y a rien à reprendre.
 */
export async function adoptLegacyData(userId: string) {
  if (!dbUrl()) {
    const legacy = await readJson<{ data: unknown; version: number } | null>('state.json', null);
    if (legacy && !(await getState(userId))) await writeJson(`state-${userId}.json`, legacy);
    const subs = await readJson<(PushSub & { userId?: string })[]>('push.json', []);
    await writeJson('push.json', subs.map((s) => ({ ...s, userId: s.userId ?? userId })));
    return;
  }
  const sql = await q();
  await sql`INSERT INTO edl_user_state (user_id, data, version) SELECT ${userId}, data, version FROM edl_state WHERE id = 1 ON CONFLICT (user_id) DO NOTHING`;
  await sql`UPDATE edl_push SET user_id = ${userId} WHERE user_id IS NULL`;
}

// ---------- Abonnements aux notifications ----------
export async function listSubs(userIds?: string[]): Promise<(PushSub & { userId: string | null })[]> {
  if (!dbUrl()) {
    const all = await readJson<(PushSub & { userId?: string })[]>('push.json', []);
    return all.map((s) => ({ ...s, userId: s.userId ?? null })).filter((s) => !userIds || (s.userId !== null && userIds.includes(s.userId)));
  }
  const sql = await q();
  const rows = (await sql`SELECT subscription, user_id FROM edl_push`) as { subscription: PushSub; user_id: string | null }[];
  return rows.map((r) => ({ ...r.subscription, userId: r.user_id })).filter((s) => !userIds || (s.userId !== null && userIds.includes(s.userId)));
}

export async function addSub(userId: string, sub: PushSub) {
  if (!dbUrl()) {
    const subs = (await readJson<(PushSub & { userId?: string })[]>('push.json', [])).filter((s) => s.endpoint !== sub.endpoint);
    return writeJson('push.json', [...subs, { ...sub, userId }]);
  }
  const sql = await q();
  await sql`INSERT INTO edl_push (endpoint, subscription, user_id) VALUES (${sub.endpoint}, ${JSON.stringify(sub)}::jsonb, ${userId})
    ON CONFLICT (endpoint) DO UPDATE SET subscription = EXCLUDED.subscription, user_id = EXCLUDED.user_id`;
}

export async function removeSub(endpoint: string) {
  if (!dbUrl()) return writeJson('push.json', (await readJson<PushSub[]>('push.json', [])).filter((s) => s.endpoint !== endpoint));
  const sql = await q();
  await sql`DELETE FROM edl_push WHERE endpoint = ${endpoint}`;
}

// ---------- Fil du groupe ----------
/** Enregistre un événement s'il est nouveau. Renvoie true s'il vient d'être ajouté (à notifier). */
export async function addEvent(e: Omit<GroupEvent, 'createdAt'>): Promise<boolean> {
  if (!dbUrl()) {
    const all = await readJson<GroupEvent[]>('events.json', []);
    if (all.some((x) => x.key === e.key)) return false;
    await writeJson('events.json', [...all, { ...e, createdAt: new Date().toISOString() }]);
    return true;
  }
  const sql = await q();
  const rows = await sql`INSERT INTO edl_events (key, user_id, kind, text) VALUES (${e.key}, ${e.userId}, ${e.kind}, ${e.text}) ON CONFLICT (key) DO NOTHING RETURNING key`;
  return rows.length > 0;
}

export async function listEvents(limit = 40): Promise<GroupEvent[]> {
  if (!dbUrl()) return (await readJson<GroupEvent[]>('events.json', [])).slice(-limit).reverse();
  const sql = await q();
  const rows = (await sql`SELECT key, user_id, kind, text, created_at FROM edl_events ORDER BY created_at DESC LIMIT ${limit}`) as
    { key: string; user_id: string | null; kind: string; text: string; created_at: string }[];
  return rows.map((r) => ({ key: r.key, userId: r.user_id, kind: r.kind, text: r.text, createdAt: new Date(r.created_at).toISOString() }));
}

// ---------- Réglages et marqueurs ----------
export async function getMeta(key: string): Promise<string | null> {
  if (!dbUrl()) return (await readJson<Record<string, string>>('meta.json', {}))[key] ?? null;
  const sql = await q();
  const rows = (await sql`SELECT value FROM edl_meta WHERE key = ${key}`) as { value: string }[];
  return rows[0]?.value ?? null;
}

export async function setMeta(key: string, value: string) {
  if (!dbUrl()) {
    const m = await readJson<Record<string, string>>('meta.json', {});
    m[key] = value;
    return writeJson('meta.json', m);
  }
  const sql = await q();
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
  const sql = await q();
  await sql`INSERT INTO edl_meta (key, value) VALUES (${key}, ${value}) ON CONFLICT (key) DO NOTHING`;
  return (await getMeta(key)) ?? value;
}

export type GroupSettings = { name: string; bilanDay: number };
export async function getGroupSettings(): Promise<GroupSettings> {
  const raw = await getMeta('group');
  return { name: 'Mon groupe', bilanDay: 0, ...(raw ? (JSON.parse(raw) as Partial<GroupSettings>) : {}) };
}
export async function setGroupSettings(g: GroupSettings) {
  await setMeta('group', JSON.stringify(g));
}
