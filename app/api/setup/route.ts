import { NextResponse } from 'next/server';
import { checkInstallCode, hashPassword, normalizeUsername, sessionToken, setSessionCookie } from '@/lib/auth';
import { newId } from '@/lib/defaults';
import { adoptLegacyData, countUsers, createUser, getUser, setGroupSettings } from '@/lib/store';

/** Première installation : crée le compte du capitaine. Possible une seule fois, avec le code d'installation (EDL_PASSWORD). */
export async function POST(req: Request) {
  if ((await countUsers()) > 0) return NextResponse.json({ error: 'Le groupe existe déjà. Connecte-toi.' }, { status: 409 });
  const b = (await req.json().catch(() => ({}))) as { code?: string; name?: string; username?: string; password?: string; group?: string };
  if (!checkInstallCode(b.code ?? '')) {
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: process.env.EDL_PASSWORD ? "Code d'installation incorrect." : "Ajoute d'abord la variable EDL_PASSWORD dans Vercel, puis redéploie." }, { status: 401 });
  }
  const username = normalizeUsername(b.username ?? '');
  const name = (b.name ?? '').trim();
  if (!name || username.length < 2) return NextResponse.json({ error: 'Indique ton prénom et un identifiant.' }, { status: 400 });
  if ((b.password ?? '').length < 6) return NextResponse.json({ error: 'Le mot de passe doit faire au moins 6 caractères.' }, { status: 400 });
  const id = newId();
  await createUser({ id, username, name, pass: await hashPassword(b.password!), role: 'capitaine', mustChange: false, createdAt: new Date().toISOString() });
  await adoptLegacyData(id);
  await setGroupSettings({ name: (b.group ?? '').trim() || 'Mon groupe', bilanDay: 0 });
  const res = NextResponse.json({ ok: true });
  setSessionCookie(res, await sessionToken((await getUser(id))!));
  return res;
}
