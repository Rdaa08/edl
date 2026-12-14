import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { bilanPeriod, bilanRow } from '@/lib/group';
import { studyToday } from '@/lib/today';
import { getGroupSettings, getState, listUsers } from '@/lib/store';
import type { AppState } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Tableau du bilan de la semaine (capitaine). ?semaines=N pour remonter de N semaines. */
export async function GET(req: Request) {
  const g = await requireUser({ captain: true });
  if (g.error) return g.error;
  const back = Math.max(0, Math.min(52, Number(new URL(req.url).searchParams.get('semaines') ?? 0) || 0));
  const group = await getGroupSettings();
  const captainState = ((await getState(g.user.id))?.data ?? null) as AppState | null;
  const { from, to } = bilanPeriod(studyToday(captainState), group.bilanDay, back);
  const users = await listUsers();
  const rows = await Promise.all(users.map(async (u) => {
    const state = ((await getState(u.id))?.data ?? null) as AppState | null;
    return { id: u.id, name: u.name, row: bilanRow(state, from, to) };
  }));
  return NextResponse.json({ group, from, to, rows });
}
