import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { pushTo } from '@/lib/push';

export async function POST() {
  const g = await requireUser();
  if (g.error) return g.error;
  try {
    const n = await pushTo([g.user.id], { title: 'EDL Together', body: 'Les rappels fonctionnent sur cet appareil.', url: '/', tag: 'test' });
    return NextResponse.json({ sent: n });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
