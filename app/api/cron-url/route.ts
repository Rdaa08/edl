import { NextResponse } from 'next/server';
import { getCronSecret } from '@/lib/secrets';

export const dynamic = 'force-dynamic';

/** Adresse à donner au planificateur externe (protégée par le mot de passe de l'app). */
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  return NextResponse.json({ url: `${origin}/api/cron?key=${await getCronSecret()}` });
}
