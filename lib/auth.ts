// Comptes et sessions d'EDL Together (côté serveur uniquement).
import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual as tse } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getMeta, getUser, setMetaIfAbsent, type User } from './store';
import { AUTH_COOKIE } from './cookie';

export { AUTH_COOKIE };
const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(pw, salt, 32);
  return `scrypt:${salt.toString('hex')}:${hash.toString('hex')}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [, saltHex, hashHex] = stored.split(':');
  if (!saltHex || !hashHex) return false;
  const hash = await scrypt(pw, Buffer.from(saltHex, 'hex'), 32);
  const expected = Buffer.from(hashHex, 'hex');
  return hash.length === expected.length && tse(hash, expected);
}

/** Mot de passe provisoire lisible, à donner au membre (il le change à la première connexion). */
export function tempPassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(10);
  let s = '';
  for (let i = 0; i < 10; i++) s += alphabet[bytes[i] % alphabet.length];
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

async function sessionSecret(): Promise<string> {
  if (process.env.EDL_SECRET) return process.env.EDL_SECRET;
  const stored = await getMeta('session-secret');
  if (stored) return stored;
  return setMetaIfAbsent('session-secret', randomBytes(32).toString('hex'));
}

/** Le jeton change quand le mot de passe change : les autres appareils sont alors déconnectés. */
async function sign(user: User): Promise<string> {
  return createHmac('sha256', await sessionSecret()).update(`${user.id}.${user.pass}`).digest('hex');
}

export async function sessionToken(user: User): Promise<string> {
  return `${user.id}.${await sign(user)}`;
}

export function setSessionCookie(res: NextResponse, token: string) {
  res.cookies.set(AUTH_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 400 });
}

/** Compte connecté, ou null. */
export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(AUTH_COOKIE)?.value;
  if (!token) return null;
  const [id, sig] = token.split('.');
  if (!id || !sig) return null;
  const user = await getUser(id);
  if (!user) return null;
  return timingSafeEqual(sig, await sign(user)) ? user : null;
}

type Guard = { user: User; error?: undefined } | { user?: undefined; error: NextResponse };

export async function requireUser(opts: { captain?: boolean } = {}): Promise<Guard> {
  const user = await currentUser();
  if (!user) return { error: NextResponse.json({ error: 'non connecté' }, { status: 401 }) };
  if (opts.captain && user.role !== 'capitaine') return { error: NextResponse.json({ error: 'réservé au capitaine' }, { status: 403 }) };
  return { user };
}

/** Code d'installation : la variable EDL_PASSWORD, demandée une seule fois pour créer le compte du capitaine. */
export function checkInstallCode(code: string): boolean {
  const expected = process.env.EDL_PASSWORD;
  if (!expected) return process.env.NODE_ENV !== 'production';
  const a = createHmac('sha256', 'cmp').update(code).digest('hex');
  const b = createHmac('sha256', 'cmp').update(expected).digest('hex');
  return timingSafeEqual(a, b);
}

export function normalizeUsername(s: string): string {
  return s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9._-]/g, '');
}

export function publicUser(u: User) {
  return { id: u.id, username: u.username, name: u.name, role: u.role, mustChange: u.mustChange };
}
