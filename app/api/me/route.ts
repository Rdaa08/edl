import { NextResponse } from 'next/server';
import { currentUser, publicUser } from '@/lib/auth';
import { countUsers, getGroupSettings } from '@/lib/store';

export const dynamic = 'force-dynamic';

/** Compte connecté et réglages du groupe. `needsSetup` : aucun compte n'existe encore (première installation). */
export async function GET() {
  if ((await countUsers()) === 0) return NextResponse.json({ needsSetup: true });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'non connecté' }, { status: 401 });
  return NextResponse.json({ user: publicUser(user), group: await getGroupSettings() });
}
