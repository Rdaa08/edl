import { NextResponse } from 'next/server';
import { hashPassword, requireUser, sessionToken, setSessionCookie, verifyPassword } from '@/lib/auth';
import { getUser, updateUser } from '@/lib/store';

/** Changer son mot de passe (obligatoire à la première connexion avec un mot de passe provisoire). */
export async function POST(req: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  const { current, next } = (await req.json().catch(() => ({}))) as { current?: string; next?: string };
  if (!(await verifyPassword(current ?? '', g.user.pass))) return NextResponse.json({ error: 'Mot de passe actuel incorrect.' }, { status: 401 });
  if ((next ?? '').length < 6) return NextResponse.json({ error: 'Le nouveau mot de passe doit faire au moins 6 caractères.' }, { status: 400 });
  await updateUser(g.user.id, { pass: await hashPassword(next!), mustChange: false });
  const res = NextResponse.json({ ok: true });
  setSessionCookie(res, await sessionToken((await getUser(g.user.id))!));
  return res;
}
