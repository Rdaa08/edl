import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_COOKIE } from './lib/cookie';

// Pages et routes accessibles sans être connecté. La vérification complète du compte se fait dans chaque route /api.
const PUBLIC = ['/login', '/bienvenue', '/api/login', '/api/setup', '/api/me', '/api/cron', '/manifest.webmanifest', '/sw.js'];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.includes(pathname) || pathname.startsWith('/icons/')) return NextResponse.next();
  if (req.cookies.get(AUTH_COOKIE)?.value) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'non connecté' }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
