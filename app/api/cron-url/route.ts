import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { getCronSecret } from '@/lib/secrets';

export const dynamic = 'force-dynamic';

/** Adresse à donner au planificateur externe (réservée au capitaine). */
export async function GET(req: Request) {
  const g = await requireUser({ captain: true });
  if (g.error) return g.error;
  const origin = new URL(req.url).origin;
  return NextResponse.json({ url: `${origin}/api/cron?key=${await getCronSecret()}` });
}
