'use client';
import { useEffect, useState } from 'react';
import { Progress } from './Progress';
import { SettingsView } from './SettingsView';
import { Setup } from './Setup';
import { Today } from './Today';
import { todayLocal, useAppState } from './useAppState';
import { Week } from './Week';

type View = 'jour' | 'semaine' | 'progres' | 'reglages';

export function App() {
  const { state, update, sync } = useAppState();
  const [view, setView] = useState<View>('jour');
  const [openBilan, setOpenBilan] = useState(false);
  const [today, setToday] = useState('');

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    const q = new URLSearchParams(window.location.search);
    if (q.get('bilan')) setOpenBilan(true);
    if (q.get('vue') === 'semaine') setView('semaine');
  }, []);

  useEffect(() => {
    if (!state) return;
    const tick = () => setToday(todayLocal(state));
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, [state]);

  if (!state || !today) return <main><p className="muted">Chargement…</p></main>;

  if (!state.setupDone) {
    return <Setup state={state} today={today} onDone={(s) => update(() => s)} />;
  }

  return (
    <>
      {view === 'jour' && <Today state={state} today={today} update={update} openBilan={openBilan} />}
      {view === 'semaine' && <Week state={state} today={today} update={update} />}
      {view === 'progres' && <Progress state={state} today={today} />}
      {view === 'reglages' && <SettingsView state={state} update={update} />}
      {sync !== 'ok' && (
        <p className="sync muted" style={{ textAlign: 'center' }}>
          {sync === 'envoi' ? 'Synchronisation…' : sync === 'hors-ligne' ? 'Hors ligne : tes changements seront envoyés au retour du réseau.' : 'Synchronisation impossible pour le moment.'}
        </p>
      )}
      <nav className="tabs">
        {([['jour', '◉', "Aujourd'hui"], ['semaine', '▦', 'Semaine'], ['progres', '▲', 'Progrès'], ['reglages', '⚙', 'Réglages']] as [View, string, string][]).map(([v, ico, label]) => (
          <button key={v} type="button" className={view === v ? 'on' : ''} onClick={() => setView(v)}>
            <span className="ico">{ico}</span>{label}
          </button>
        ))}
      </nav>
    </>
  );
}
