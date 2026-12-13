import { NextResponse } from 'next/server';
import { getState, putState } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const s = await getState();
  return NextResponse.json(s ?? { data: null, version: 0 });
}

export async function PUT(req: Request) {
  const body = (await req.json()) as { data: unknown; baseVersion: number; force?: boolean };
  if (!body || typeof body.data !== 'object' || body.data === null) return NextResponse.json({ error: 'données invalides' }, { status: 400 });
  const version = await putState(body.data, body.baseVersion ?? 0, !!body.force);
  if (version === null) {
    const cur = await getState();
    return NextResponse.json({ conflict: true, ...(cur ?? { data: null, version: 0 }) }, { status: 409 });
  }
  return NextResponse.json({ version });
}
