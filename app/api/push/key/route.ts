import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { getVapidKeys } from '@/lib/secrets';

export const dynamic = 'force-dynamic';

export async function GET() {
  const g = await requireUser();
  if (g.error) return g.error;
  const { publicKey } = await getVapidKeys();
  return NextResponse.json({ key: publicKey });
}
