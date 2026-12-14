import { NextResponse } from 'next/server';
import { hashPassword, requireUser, tempPassword } from '@/lib/auth';
import { getUser, updateUser } from '@/lib/store';

/** Nouveau mot de passe provisoire pour un membre qui a oublié le sien. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireUser({ captain: true });
  if (g.error) return g.error;
  const { id } = await ctx.params;
  const user = await getUser(id);
  if (!user) return NextResponse.json({ error: 'membre introuvable' }, { status: 404 });
  const password = tempPassword();
  await updateUser(id, { pass: await hashPassword(password), mustChange: true });
  return NextResponse.json({ username: user.username, password });
}
