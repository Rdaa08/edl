import { NextResponse } from 'next/server';
import { pushAll } from '@/lib/push';

export async function POST() {
  try {
    const n = await pushAll({ title: 'EDL', body: 'Les rappels fonctionnent sur cet appareil.', url: '/', tag: 'test' });
    return NextResponse.json({ sent: n });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
