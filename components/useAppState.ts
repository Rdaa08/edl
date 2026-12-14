'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyState } from '@/lib/defaults';
import { localNow } from '@/lib/dates';
import type { AppState } from '@/lib/types';


type Local = { state: AppState; version: number; dirty: boolean };
export type SyncStatus = 'ok' | 'envoi' | 'hors-ligne' | 'erreur';

function readLocal(key: string): Local | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Local) : null;
  } catch {
    return null;
  }
}

function writeLocal(key: string, l: Local) {
  try { localStorage.setItem(key, JSON.stringify(l)); } catch {}
}

export function todayLocal(state?: AppState): string {
  const tz = state?.settings.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  return localNow(tz, new Date(), state?.settings.dayStartHour ?? 4).studyDate;
}

/**
 * État de l'app : copie locale (fonctionne hors ligne) + synchronisation avec le serveur.
 * En cas de conflit, la version modifiée le plus récemment gagne.
 */
/** `userId` : chaque compte a sa propre copie locale sur l'appareil. */
export function useAppState(userId: string) {
  const lsKey = `edl-state-v1:${userId}`;
  const [local, setLocal] = useState<Local | null>(null);
  const [sync, setSync] = useState<SyncStatus>('ok');
  const localRef = useRef<Local | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commit = useCallback((l: Local) => {
    localRef.current = l;
    writeLocal(lsKey, l);
    setLocal(l);
  }, [lsKey]);

  const push = useCallback(async () => {
    const l = localRef.current;
    if (!l || !l.dirty) return;
    setSync('envoi');
    try {
      const r = await fetch('/api/state', {
        method: 'PUT', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ data: l.state, baseVersion: l.version }),
      });
      if (r.status === 401) { window.location.href = '/login'; return; }
      if (r.status === 409) {
        const server = (await r.json()) as { data: AppState | null; version: number };
        const cur = localRef.current!;
        if (server.data && server.data.updatedAt > cur.state.updatedAt) {
          commit({ state: server.data, version: server.version, dirty: false });
        } else {
          const f = await fetch('/api/state', {
            method: 'PUT', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ data: cur.state, baseVersion: server.version, force: true }),
          });
          const { version } = (await f.json()) as { version: number };
          commit({ ...localRef.current!, version, dirty: false });
        }
        setSync('ok');
        return;
      }
      if (!r.ok) throw new Error(String(r.status));
      const { version } = (await r.json()) as { version: number };
      // Ne pas écraser une modification faite pendant l'envoi
      const now = localRef.current!;
      commit({ ...now, version, dirty: now.state !== l.state });
      setSync('ok');
      if (now.state !== l.state) schedulePush();
    } catch {
      setSync(navigator.onLine ? 'erreur' : 'hors-ligne');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commit]);

  const schedulePush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(push, 600);
  }, [push]);

  const pull = useCallback(async () => {
    try {
      const r = await fetch('/api/state', { cache: 'no-store' });
      if (r.status === 401) { window.location.href = '/login'; return; }
      if (!r.ok) throw new Error(String(r.status));
      const server = (await r.json()) as { data: AppState | null; version: number };
      const cur = localRef.current;
      if (!cur) {
        commit(server.data ? { state: server.data, version: server.version, dirty: false } : { state: emptyState(todayLocal()), version: 0, dirty: false });
      } else if (cur.dirty) {
        schedulePush();
      } else if (server.version !== cur.version && server.data) {
        commit({ state: server.data, version: server.version, dirty: false });
      }
      setSync('ok');
    } catch {
      if (!localRef.current) commit({ state: emptyState(todayLocal()), version: 0, dirty: false });
      setSync(navigator.onLine ? 'erreur' : 'hors-ligne');
    }
  }, [commit, schedulePush]);

  useEffect(() => {
    const l = readLocal(lsKey);
    if (l) { localRef.current = l; setLocal(l); }
    pull();
    const onOnline = () => { pull(); };
    const onVisible = () => { if (document.visibilityState === 'visible') pull(); };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [pull, lsKey]);

  const update = useCallback((fn: (s: AppState) => AppState) => {
    const cur = localRef.current;
    if (!cur) return;
    const next = { ...fn(cur.state), updatedAt: new Date().toISOString() };
    commit({ state: next, version: cur.version, dirty: true });
    schedulePush();
  }, [commit, schedulePush]);

  return { state: local?.state ?? null, update, sync };
}
