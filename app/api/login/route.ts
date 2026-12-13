import { NextResponse } from 'next/server';
import { AUTH_COOKIE, checkPassword, expectedToken } from '@/lib/auth';

export async function POST(req: Request) {
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (!(await checkPassword(password ?? ''))) {
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: 'Mot de passe incorrect' }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  const token = await expectedToken();
  if (token) {
    res.cookies.set(AUTH_COOKIE, token, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 400 });
  }
  return res;
}
