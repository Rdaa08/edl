'use client';
import { useEffect, useState } from 'react';
import { buildPages } from '@/lib/planner';
import type { AppState } from '@/lib/types';
import { ChangePassword } from './ChangePassword';
import type { Me } from './session';
import { GoalsEditor, LevelsEditor, RemindersEditor, RhythmEditor, SlotsEditor } from './editors';

type Section = 'objectifs' | 'niveau' | 'semaine' | 'rythme' | 'rappels' | null;

export function SettingsView({ state, update, user }: { state: AppState; update: (fn: (s: AppState) => AppState) => void; user: Me }) {
  const [pwOpen, setPwOpen] = useState(false);
  const [pwDone, setPwDone] = useState(false);
  const [open, setOpen] = useState<Section>(null);
  const [draft, setDraft] = useState<AppState>(state);
  const [doneUntil, setDoneUntil] = useState<Record<string, number>>({});
  useEffect(() => { if (!open) setDraft(state); }, [state, open]);

  const save = () => {
    update((s) => {
      const next = { ...s, levels: draft.levels, goals: draft.goals, slots: draft.slots, settings: draft.settings };
      return { ...next, pages: buildPages({ settings: next.settings, levels: next.levels, goals: next.goals, slots: next.slots, doneUntil }, s.pages) };
    });
    setDoneUntil({});
    setOpen(null);
  };

  const section = (id: Exclude<Section, null>, title: string, body: React.ReactNode) => (
    <div className="card">
      <div className="row between">
        <strong>{title}</strong>
        {open !== id && <button type="button" className="link" onClick={() => { setDraft(state); setOpen(id); }}>Modifier</button>}
      </div>
      {open === id && (
        <div className="stack" style={{ marginTop: 10 }}>
          {body}
          <div className="row">
            <button type="button" className="primary" onClick={save}>Enregistrer</button>
            <button type="button" onClick={() => setOpen(null)}>Annuler</button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <main>
      <h1>Réglages</h1>
      {section('objectifs', 'Objectifs', <GoalsEditor goals={draft.goals} onChange={(goals) => setDraft({ ...draft, goals })} doneUntil={doneUntil} onDoneUntil={setDoneUntil} />)}
      {section('semaine', 'Semaine type', <SlotsEditor slots={draft.slots} onChange={(slots) => setDraft({ ...draft, slots })} />)}
      {section('rythme', 'Rythme', <RhythmEditor settings={draft.settings} onChange={(settings) => setDraft({ ...draft, settings })} />)}
      {section('rappels', 'Heures et début', <RemindersEditor settings={draft.settings} onChange={(settings) => setDraft({ ...draft, settings })} />)}
      {section('niveau', 'Niveau par sourate', <LevelsEditor levels={draft.levels} onChange={(levels) => setDraft({ ...draft, levels })} />)}
      <p className="muted small">Changer d&apos;objectifs garde l&apos;historique des pages déjà travaillées.</p>

      <h2>Notifications</h2>
      <Notifications />
      {user.role === 'capitaine' && <CronUrl />}

      <h2>Mon compte</h2>
      <div className="card stack small">
        <span>{user.name} · identifiant <strong>{user.username}</strong>{user.role === 'capitaine' ? ' · capitaine' : ''}</span>
        {pwDone && <span className="chip good">Mot de passe changé</span>}
        {!pwOpen && <button type="button" onClick={() => { setPwOpen(true); setPwDone(false); }}>Changer mon mot de passe</button>}
      </div>
      {pwOpen && <ChangePassword onDone={() => { setPwOpen(false); setPwDone(true); }} />}

      <h2>Données</h2>
      <div className="card stack">
        <button type="button" onClick={() => exportJson(state)}>Exporter mes données</button>
        <label className="small">Importer une sauvegarde
          <input type="file" accept="application/json" onChange={(e) => importJson(e, update)} />
        </label>
        <button type="button" onClick={async () => { await fetch('/api/logout', { method: 'POST' }); localStorage.clear(); window.location.href = '/login'; }}>Se déconnecter de cet appareil</button>
      </div>
    </main>
  );
}

function exportJson(state: AppState) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `edl-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
}

async function importJson(e: React.ChangeEvent<HTMLInputElement>, update: (fn: (s: AppState) => AppState) => void) {
  const f = e.target.files?.[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text()) as AppState;
    if (data.schema !== 1 || !data.settings || !data.pages) throw new Error();
    if (confirm('Remplacer toutes tes données par cette sauvegarde ?')) update(() => data);
  } catch {
    alert('Fichier non reconnu.');
  }
}

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function Notifications() {
  const [status, setStatus] = useState('');
  const [enabled, setEnabled] = useState(false);
  const isIos = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
  const supported = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;

  useEffect(() => {
    if (!supported) return;
    navigator.serviceWorker.ready.then((reg) => reg.pushManager.getSubscription()).then((s) => setEnabled(!!s)).catch(() => {});
  }, [supported]);

  async function enable() {
    setStatus('');
    try {
      const { key } = (await (await fetch('/api/push/key')).json()) as { key: string | null };
      if (!key) { setStatus('Clé de notification introuvable sur le serveur.'); return; }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setStatus('Autorisation refusée. Tu peux la changer dans les réglages du téléphone.'); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
      await fetch('/api/push/subscribe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sub.toJSON()) });
      setEnabled(true);
      setStatus('Rappels activés sur cet appareil.');
    } catch (e) {
      setStatus(`Impossible d'activer les rappels : ${(e as Error).message}`);
    }
  }

  async function test() {
    const r = await fetch('/api/push/test', { method: 'POST' });
    const j = (await r.json()) as { sent?: number; error?: string };
    setStatus(j.error ? `Erreur : ${j.error}` : `Notification de test envoyée à ${j.sent} appareil(s).`);
  }

  if (isIos && !standalone) {
    return (
      <div className="card small">
        Sur iPhone, les rappels ne marchent que si EDL Together est sur l&apos;écran d&apos;accueil : dans Safari, touche le bouton Partager, puis « Sur l&apos;écran d&apos;accueil ». Ouvre ensuite EDL Together depuis son icône et reviens ici.
      </div>
    );
  }
  if (!supported) return <div className="card small">Ce navigateur ne gère pas les notifications.</div>;
  return (
    <div className="card stack">
      <div className="row">
        <button type="button" className={enabled ? '' : 'primary'} onClick={enable}>{enabled ? 'Réactiver les rappels' : 'Activer les rappels sur cet appareil'}</button>
        {enabled && <button type="button" onClick={test}>Tester</button>}
      </div>
      {status && <p className="small">{status}</p>}
    </div>
  );
}

function CronUrl() {
  const [url, setUrl] = useState('');
  const [copied, setCopied] = useState(false);
  return (
    <div className="card stack small">
      <span>Pour que les rappels partent à l&apos;heure, un planificateur gratuit (cron-job.org) doit appeler cette adresse toutes les 15 minutes. Voir le guide d&apos;installation.</span>
      {url ? (
        <>
          <input readOnly value={url} onFocus={(e) => e.target.select()} style={{ width: '100%' }} />
          <button type="button" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); }}>{copied ? 'Copiée' : "Copier l'adresse"}</button>
        </>
      ) : (
        <button type="button" onClick={async () => setUrl(((await (await fetch('/api/cron-url')).json()) as { url: string }).url)}>Afficher l&apos;adresse du planificateur</button>
      )}
    </div>
  );
}
