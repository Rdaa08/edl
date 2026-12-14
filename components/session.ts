'use client';
import { useEffect, useState } from 'react';

export type Me = { id: string; username: string; name: string; role: 'capitaine' | 'membre'; mustChange: boolean };
export type GroupSettings = { name: string; bilanDay: number };
type MeState = { status: 'loading' } | { status: 'ok'; user: Me; group: GroupSettings } | { status: 'setup' } | { status: 'logged-out' };

const ME_KEY = 'edl-me';

/** Compte connecté. Hors ligne, on reprend le dernier compte connu sur cet appareil. */
export function useMe(): [MeState, () => void] {
  const [s, setS] = useState<MeState>({ status: 'loading' });
  const [n, setN] = useState(0);
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch('/api/me', { cache: 'no-store' });
        if (r.status === 401) { localStorage.removeItem(ME_KEY); setS({ status: 'logged-out' }); return; }
        const j = (await r.json()) as { needsSetup?: boolean; user?: Me; group?: GroupSettings };
        if (j.needsSetup) { setS({ status: 'setup' }); return; }
        localStorage.setItem(ME_KEY, JSON.stringify({ user: j.user, group: j.group }));
        setS({ status: 'ok', user: j.user!, group: j.group! });
      } catch {
        const cached = localStorage.getItem(ME_KEY);
        if (cached) { const c = JSON.parse(cached); setS({ status: 'ok', user: c.user, group: c.group }); } else setS({ status: 'logged-out' });
      }
    })();
  }, [n]);
  return [s, () => setN((x) => x + 1)];
}

export async function api<T>(url: string, init?: { method?: string; body?: unknown }): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const r = await fetch(url, {
    method: init?.method ?? 'GET', cache: 'no-store',
    headers: init?.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  return { ok: r.ok, status: r.status, data };
}
