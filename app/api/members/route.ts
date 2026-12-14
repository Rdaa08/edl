import { NextResponse } from 'next/server';
import { hashPassword, normalizeUsername, publicUser, requireUser, tempPassword } from '@/lib/auth';
import { newId } from '@/lib/defaults';
import { createUser, listUsers } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const g = await requireUser({ captain: true });
  if (g.error) return g.error;
  return NextResponse.json({ users: (await listUsers()).map(publicUser) });
}

/** Le capitaine crée un compte : il reçoit un mot de passe provisoire à transmettre au membre. */
export async function POST(req: Request) {
  const g = await requireUser({ captain: true });
  if (g.error) return g.error;
  const b = (await req.json().catch(() => ({}))) as { name?: string; username?: string };
  const name = (b.name ?? '').trim();
  const username = normalizeUsername(b.username || name);
  if (!name || username.length < 2) return NextResponse.json({ error: 'Indique un prénom et un identifiant (2 caractères au moins).' }, { status: 400 });
  if ((await listUsers()).length >= 30) return NextResponse.json({ error: 'Le groupe est complet (30 comptes au plus).' }, { status: 400 });
  const password = tempPassword();
  const ok = await createUser({ id: newId(), username, name, pass: await hashPassword(password), role: 'membre', mustChange: true, createdAt: new Date().toISOString() });
  if (!ok) return NextResponse.json({ error: `L'identifiant « ${username} » est déjà pris.` }, { status: 409 });
  return NextResponse.json({ username, password });
}
