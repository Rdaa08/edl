// Protection par mot de passe unique (une installation = une personne).
export const AUTH_COOKIE = 'edl_auth';

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function secret(): string | null {
  const pw = process.env.EDL_PASSWORD;
  if (!pw) return null;
  return `${pw}::${process.env.EDL_SECRET ?? 'edl'}`;
}

export function authConfigured(): boolean {
  return !!process.env.EDL_PASSWORD;
}

export async function expectedToken(): Promise<string | null> {
  const s = secret();
  return s ? hmac(s, 'edl-session-v1') : null;
}

export async function isValidToken(token: string | undefined): Promise<boolean> {
  const exp = await expectedToken();
  if (!exp) return true; // pas de mot de passe défini : accès libre (développement local)
  return !!token && timingSafeEqual(token, exp);
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function checkPassword(pw: string): Promise<boolean> {
  const expected = process.env.EDL_PASSWORD;
  if (!expected) return true;
  // Comparaison sur les empreintes pour ne pas révéler la longueur
  const [a, b] = await Promise.all([hmac('cmp', pw), hmac('cmp', expected)]);
  return timingSafeEqual(a, b);
}
