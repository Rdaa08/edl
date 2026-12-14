import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { pushTo } from '@/lib/push';
import { addEvent, getUser } from '@/lib/store';

/** Relance d'un membre, ou message à tout le groupe (capitaine). */
export async function POST(req: Request) {
  const g = await requireUser({ captain: true });
  if (g.error) return g.error;
  const b = (await req.json().catch(() => ({}))) as { to?: string; message?: string };
  const message = (b.message ?? '').trim().slice(0, 300);
  if (!message) return NextResponse.json({ error: 'Écris un message.' }, { status: 400 });
  if (b.to === 'all') {
    await addEvent({ key: `message:${Date.now()}`, userId: g.user.id, kind: 'message', text: message });
    const sent = await pushTo(undefined, { title: `EDL Together · ${g.user.name}`, body: message, url: '/?vue=groupe', tag: 'groupe' });
    return NextResponse.json({ sent });
  }
  const target = b.to ? await getUser(b.to) : null;
  if (!target) return NextResponse.json({ error: 'membre introuvable' }, { status: 404 });
  const sent = await pushTo([target.id], { title: `EDL Together · ${g.user.name}`, body: message, url: '/', tag: 'relance' });
  return NextResponse.json({ sent });
}
