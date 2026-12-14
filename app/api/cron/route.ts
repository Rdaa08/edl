import { NextResponse } from 'next/server';
import { timingSafeEqual } from '@/lib/auth';
import { localNow, timeToMinutes, weekday } from '@/lib/dates';
import { detectEvents } from '@/lib/group';
import { dueNotifications } from '@/lib/notify';
import { pushTo } from '@/lib/push';
import { getCronSecret } from '@/lib/secrets';
import { addEvent, getGroupSettings, getMeta, getState, listUsers, setMeta } from '@/lib/store';
import type { AppState } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Appelé toutes les 15 minutes par un planificateur externe (cron-job.org) avec ?key=CRON_SECRET. */
export async function GET(req: Request) {
  const secret = await getCronSecret();
  const url = new URL(req.url);
  const given = url.searchParams.get('key') ?? req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  if (!timingSafeEqual(given, secret)) return NextResponse.json({ error: 'clé invalide' }, { status: 401 });

  const users = await listUsers();
  const group = await getGroupSettings();
  const sent: string[] = [];
  for (const u of users) {
    const state = ((await getState(u.id))?.data ?? null) as AppState | null;
    if (!state?.setupDone) continue;
    const { date, studyDate, minutes } = localNow(state.settings.timezone, new Date(), state.settings.dayStartHour);

    // Rappels personnels
    for (const due of dueNotifications(state, date, minutes)) {
      const key = `sent:${u.id}:${due.key}`;
      if (await getMeta(key)) continue;
      await setMeta(key, new Date().toISOString());
      await pushTo([u.id], due.payload);
      sent.push(key);
    }

    // Nouvelles du groupe, envoyées à tout le monde
    for (const ev of detectEvents(state, u.id, u.name, studyDate, minutes)) {
      if (!(await addEvent({ key: ev.key, userId: u.id, kind: ev.kind, text: ev.text }))) continue;
      await pushTo(undefined, { title: ev.kind === 'alerte' ? 'EDL Together · on pense à lui' : 'EDL Together · bonne nouvelle', body: ev.text, url: '/?vue=groupe', tag: ev.key });
      sent.push(ev.key);
    }

    // Jour du bilan : le capitaine est prévenu à l'heure de son rappel
    if (u.role === 'capitaine' && weekday(date) === group.bilanDay) {
      const since = minutes - timeToMinutes(state.settings.reminderTime);
      const key = `sent:${u.id}:bilan-groupe:${date}`;
      if (since >= 0 && since < 60 && !(await getMeta(key))) {
        await setMeta(key, new Date().toISOString());
        await pushTo([u.id], { title: 'EDL Together · bilan du groupe', body: 'Le tableau de la semaine est prêt.', url: '/?vue=bilan', tag: 'bilan-groupe' });
        sent.push(key);
      }
    }
  }
  return NextResponse.json({ sent });
}
