import { NextResponse } from 'next/server';
import { addSub, removeSub, type PushSub } from '@/lib/store';

export async function POST(req: Request) {
  const sub = (await req.json()) as PushSub;
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return NextResponse.json({ error: 'abonnement invalide' }, { status: 400 });
  await addSub({ endpoint: sub.endpoint, keys: sub.keys });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const { endpoint } = (await req.json()) as { endpoint?: string };
  if (endpoint) await removeSub(endpoint);
  return NextResponse.json({ ok: true });
}
