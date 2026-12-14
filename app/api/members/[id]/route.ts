import { NextResponse } from 'next/server';
import { publicUser, requireUser } from '@/lib/auth';
import { memberSummary } from '@/lib/group';
import { studyToday } from '@/lib/today';
import { deleteUser, getState, getUser } from '@/lib/store';
import type { AppState } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Détail d'un membre : réservé au capitaine. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireUser({ captain: true });
  if (g.error) return g.error;
  const { id } = await ctx.params;
  const user = await getUser(id);
  if (!user) return NextResponse.json({ error: 'membre introuvable' }, { status: 404 });
  const state = ((await getState(id))?.data ?? null) as AppState | null;
  return NextResponse.json({ user: publicUser(user), state, summary: memberSummary(state, studyToday(state)), today: studyToday(state) });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireUser({ captain: true });
  if (g.error) return g.error;
  const { id } = await ctx.params;
  if (id === g.user.id) return NextResponse.json({ error: 'Tu ne peux pas supprimer ton propre compte.' }, { status: 400 });
  await deleteUser(id);
  return NextResponse.json({ ok: true });
}
