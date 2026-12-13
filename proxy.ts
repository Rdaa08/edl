import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_COOKIE, authConfigured, isValidToken } from './lib/auth';

const PUBLIC = ['/login', '/api/login', '/api/cron', '/manifest.webmanifest', '/sw.js'];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // En ligne, l'app refuse de tourner sans mot de passe
  if (!authConfigured() && process.env.NODE_ENV === 'production' && process.env.EDL_ALLOW_NO_PASSWORD !== '1') {
    return new NextResponse(
      "EDL n'a pas encore de mot de passe. Ajoute la variable EDL_PASSWORD dans Vercel (Settings, Environment Variables), puis redéploie.",
      { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } },
    );
  }
  if (PUBLIC.includes(pathname) || pathname.startsWith('/icons/')) return NextResponse.next();
  if (await isValidToken(req.cookies.get(AUTH_COOKIE)?.value)) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'non connecté' }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
