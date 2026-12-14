import { NextResponse } from 'next/server';
import { sessionToken, setSessionCookie, verifyPassword } from '@/lib/auth';
import { getUserByName } from '@/lib/store';

export async function POST(req: Request) {
  const { username, password } = (await req.json().catch(() => ({}))) as { username?: string; password?: string };
  const user = username ? await getUserByName(username) : null;
  if (!user || !(await verifyPassword(password ?? '', user.pass))) {
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: 'Identifiant ou mot de passe incorrect.' }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  setSessionCookie(res, await sessionToken(user));
  return res;
}
