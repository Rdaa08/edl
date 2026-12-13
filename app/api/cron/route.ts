import { NextResponse } from 'next/server';
import { timingSafeEqual } from '@/lib/auth';
import { localNow } from '@/lib/dates';
import { dueNotifications } from '@/lib/notify';
import { pushAll } from '@/lib/push';
import { getCronSecret } from '@/lib/secrets';
import { getMeta, getState, setMeta } from '@/lib/store';
import type { AppState } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Appelé toutes les 15 minutes par un planificateur externe (cron-job.org) avec ?key=CRON_SECRET. */
export async function GET(req: Request) {
  const secret = await getCronSecret();
  const url = new URL(req.url);
  const given = url.searchParams.get('key') ?? req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  if (!timingSafeEqual(given, secret)) return NextResponse.json({ error: 'clé invalide' }, { status: 401 });

  const stored = await getState();
  const state = stored?.data as AppState | undefined;
  if (!state?.setupDone) return NextResponse.json({ sent: [] });

  const { date, minutes } = localNow(state.settings.timezone);
  const sent: string[] = [];
  for (const due of dueNotifications(state, date, minutes)) {
    if (await getMeta(`sent:${due.key}`)) continue;
    await setMeta(`sent:${due.key}`, new Date().toISOString());
    await pushAll(due.payload);
    sent.push(due.key);
  }
  return NextResponse.json({ date, minutes, sent });
}
