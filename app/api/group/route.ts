import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { memberSummary } from '@/lib/group';
import { studyToday } from '@/lib/today';
import { getGroupSettings, getState, listEvents, listUsers, setGroupSettings } from '@/lib/store';
import type { AppState } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Résumé de chaque membre et fil du groupe (visible par tous). */
export async function GET() {
  const g = await requireUser();
  if (g.error) return g.error;
  const users = await listUsers();
  const members = await Promise.all(users.map(async (u) => {
    const state = ((await getState(u.id))?.data ?? null) as AppState | null;
    return { id: u.id, name: u.name, role: u.role, summary: memberSummary(state, studyToday(state)) };
  }));
  const names = Object.fromEntries(users.map((u) => [u.id, u.name]));
  const feed = (await listEvents(40)).map((e) => ({ ...e, name: e.userId ? names[e.userId] ?? null : null }));
  return NextResponse.json({ group: await getGroupSettings(), members, feed });
}

/** Réglages du groupe (capitaine). */
export async function PUT(req: Request) {
  const g = await requireUser({ captain: true });
  if (g.error) return g.error;
  const b = (await req.json().catch(() => ({}))) as { name?: string; bilanDay?: number };
  const cur = await getGroupSettings();
  const bilanDay = Number.isInteger(b.bilanDay) && b.bilanDay! >= 0 && b.bilanDay! <= 6 ? b.bilanDay! : cur.bilanDay;
  const next = { name: (b.name ?? cur.name).trim() || cur.name, bilanDay };
  await setGroupSettings(next);
  return NextResponse.json(next);
}
