import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { addSub, removeSub, type PushSub } from '@/lib/store';

export async function POST(req: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  const sub = (await req.json()) as PushSub;
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return NextResponse.json({ error: 'abonnement invalide' }, { status: 400 });
  await addSub(g.user.id, { endpoint: sub.endpoint, keys: sub.keys });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const g = await requireUser();
  if (g.error) return g.error;
  const { endpoint } = (await req.json()) as { endpoint?: string };
  if (endpoint) await removeSub(endpoint);
  return NextResponse.json({ ok: true });
}
