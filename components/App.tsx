'use client';
import { useEffect, useState } from 'react';
import { ChangePassword } from './ChangePassword';
import { Group } from './Group';
import { Progress } from './Progress';
import { SettingsView } from './SettingsView';
import { Setup } from './Setup';
import { Today } from './Today';
import { todayLocal, useAppState } from './useAppState';
import { useMe, type GroupSettings, type Me } from './session';
import { Week } from './Week';

type View = 'jour' | 'semaine' | 'groupe' | 'progres' | 'reglages';

export function App() {
  const [me, reload] = useMe();
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  useEffect(() => {
    if (me.status === 'setup') window.location.href = '/bienvenue';
    if (me.status === 'logged-out') window.location.href = '/login';
  }, [me.status]);

  if (me.status !== 'ok') return <main><p className="muted">Chargement…</p></main>;
  if (me.user.mustChange) {
    return (
      <main>
        <div className="brand"><span className="brand-mark">☾</span> EDL Together</div>
        <p>Bienvenue {me.user.name} !</p>
        <ChangePassword first onDone={reload} />
      </main>
    );
  }
  return <MemberApp key={me.user.id} user={me.user} group={me.group} />;
}

function MemberApp({ user, group }: { user: Me; group: GroupSettings }) {
  const { state, update, sync } = useAppState(user.id);
  const [view, setView] = useState<View>('jour');
  const [openBilan, setOpenBilan] = useState(false);
  const [groupBilan, setGroupBilan] = useState(false);
  const [today, setToday] = useState('');
  const [tabTap, setTabTap] = useState(0);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('bilan')) setOpenBilan(true);
    const v = q.get('vue');
    if (v === 'semaine') setView('semaine');
    if (v === 'groupe') setView('groupe');
    if (v === 'bilan') { setView('groupe'); setGroupBilan(true); }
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

  const tabs: [View, string, string][] = [['jour', '◉', "Aujourd'hui"], ['semaine', '▦', 'Semaine'], ['groupe', '☾', 'Groupe'], ['progres', '▲', 'Progrès'], ['reglages', '⚙', 'Réglages']];
  return (
    <>
      {view === 'jour' && <Today state={state} today={today} update={update} openBilan={openBilan} />}
      {view === 'semaine' && <Week state={state} today={today} update={update} />}
      {view === 'groupe' && <Group key={tabTap} me={user} group={group} openBilan={groupBilan} />}
      {view === 'progres' && <main><Progress state={state} today={today} /></main>}
      {view === 'reglages' && <SettingsView state={state} update={update} user={user} />}
      {sync !== 'ok' && (
        <p className="sync muted" style={{ textAlign: 'center' }}>
          {sync === 'envoi' ? 'Synchronisation…' : sync === 'hors-ligne' ? 'Hors ligne : tes changements seront envoyés au retour du réseau.' : 'Synchronisation impossible pour le moment.'}
        </p>
      )}
      <nav className="tabs">
        {tabs.map(([v, ico, label]) => (
          <button key={v} type="button" className={view === v ? 'on' : ''} onClick={() => { setView(v); setGroupBilan(false); setTabTap((n) => n + 1); }}>
            <span className="ico">{ico}</span>{label}
          </button>
        ))}
      </nav>
    </>
  );
}
