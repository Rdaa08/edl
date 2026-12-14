'use client';
import { useCallback, useEffect, useState } from 'react';
import { cap, formatLong, formatShort, jourNom } from '@/lib/dates';
import type { BilanRow, GoalSummary, MemberStatus, MemberSummary } from '@/lib/group';
import type { AppState } from '@/lib/types';
import { Progress } from './Progress';
import { api, type GroupSettings, type Me } from './session';

type Member = { id: string; name: string; role: 'capitaine' | 'membre'; summary: MemberSummary };
type FeedItem = { key: string; kind: string; text: string; createdAt: string; name: string | null };

const STATUS: Record<MemberStatus, [string, string]> = {
  a_jour: ['À jour', 'good'],
  retard: ['En retard', 'mid'],
  alerte: ['3 séances manquées', 'weak'],
  pas_commence: ['Pas commencé', ''],
};
const FEED_ICON: Record<string, string> = { lancee: '🔥', sourate: '📖', semaine: '✨', alerte: '🤲', message: '📣' };

export function Group({ me, group: initialGroup, openBilan }: { me: Me; group: GroupSettings; openBilan: boolean }) {
  const [data, setData] = useState<{ group: GroupSettings; members: Member[]; feed: FeedItem[] } | null>(null);
  const [err, setErr] = useState('');
  const [sub, setSub] = useState<{ kind: 'detail'; id: string } | { kind: 'bilan' } | { kind: 'membres' } | { kind: 'message' } | null>(openBilan ? { kind: 'bilan' } : null);
  const captain = me.role === 'capitaine';

  const load = useCallback(async () => {
    const r = await api<{ group: GroupSettings; members: Member[]; feed: FeedItem[] }>('/api/group');
    if (r.ok) { setData(r.data); setErr(''); } else setErr(r.data.error ?? 'Impossible de charger le groupe (hors ligne ?).');
  }, []);
  useEffect(() => { load(); }, [load]);

  if (sub?.kind === 'detail') return <MemberDetail id={sub.id} back={() => setSub(null)} />;
  if (sub?.kind === 'bilan') return <GroupBilan back={() => setSub(null)} />;
  if (sub?.kind === 'membres') return <ManageMembers group={data?.group ?? initialGroup} back={() => { setSub(null); load(); }} />;
  if (sub?.kind === 'message') return <main><Back onClick={() => setSub(null)} /><NudgeForm to="all" title="Message à tout le groupe" placeholder="Ex. : Rendez-vous dimanche pour le bilan, pensez à valider vos séances !" onSent={() => { setSub(null); load(); }} /></main>;

  const group = data?.group ?? initialGroup;
  const isBilanDay = new Date().getDay() === group.bilanDay;
  return (
    <main>
      <div className="hero">
        <div>
          <p className="hero-label">EDL Together</p>
          <h1>{group.name}</h1>
          <p className="hero-sub">{data ? `${data.members.length} membre${data.members.length > 1 ? 's' : ''}` : '…'} · bilan le {jourNom(group.bilanDay).toLowerCase()}</p>
        </div>
      </div>

      {captain && (
        <>
          {isBilanDay && <div className="banner good row between"><span>C&apos;est le jour du bilan.</span><button type="button" onClick={() => setSub({ kind: 'bilan' })}>Ouvrir</button></div>}
          <div className="chips">
            <button type="button" className="g" onClick={() => setSub({ kind: 'bilan' })}>Bilan de la semaine</button>
            <button type="button" className="g" onClick={() => setSub({ kind: 'message' })}>Message au groupe</button>
            <button type="button" className="g" onClick={() => setSub({ kind: 'membres' })}>Membres</button>
          </div>
        </>
      )}

      {err && <p className="err small">{err}</p>}
      {!data && !err && <p className="muted">Chargement…</p>}

      {data && (
        <>
          <h2>Où en est chacun</h2>
          {data.members.map((m) => (
            <MemberCard key={m.id} m={m} isMe={m.id === me.id} onOpen={captain ? () => setSub({ kind: 'detail', id: m.id }) : undefined} />
          ))}
          {data.members.length === 1 && captain && <p className="small muted">Ajoute les comptes de tes amis dans « Membres ».</p>}

          <h2>Nouvelles du groupe</h2>
          {data.feed.length === 0 && <p className="small muted">Rien pour l&apos;instant. Les belles séries, les sourates terminées et les alertes apparaîtront ici.</p>}
          {data.feed.length > 0 && <div className="card feed">
            {data.feed.map((f) => (
              <div key={f.key} className="feed-item">
                <span className="feed-ico">{FEED_ICON[f.kind] ?? '•'}</span>
                <div>
                  <div className="small">{f.kind === 'message' && f.name ? <strong>{f.name} : </strong> : null}{f.text}</div>
                  <div className="muted tiny">{ago(f.createdAt)}</div>
                </div>
              </div>
            ))}
          </div>}
        </>
      )}
    </main>
  );
}

function ago(iso: string): string {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 60) return min <= 1 ? "à l'instant" : `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'hier' : `il y a ${d} jours`;
}

function Back({ onClick }: { onClick: () => void }) {
  return <button type="button" className="link" onClick={onClick}>← Groupe</button>;
}

function StatusChip({ s }: { s: MemberStatus }) {
  const [label, cls] = STATUS[s];
  return <span className={`chip ${cls}`}>{label}</span>;
}

function GoalBars({ goals }: { goals: GoalSummary[] }) {
  const study = goals.filter((g) => g.kind !== 'entretenir');
  if (!study.length) return null;
  return (
    <div className="stack" style={{ marginTop: 8 }}>
      {study.map((g) => (
        <div key={g.label}>
          <div className="row between small"><span>{g.label}</span><span className="muted">{g.pct} %{g.onTrack === false ? ' · en retard' : ''}</span></div>
          <div className="bar"><div style={{ width: `${g.pct}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

function MemberCard({ m, isMe, onOpen }: { m: Member; isMe: boolean; onOpen?: () => void }) {
  const s = m.summary;
  return (
    <div className={`card member${onOpen ? ' clickable' : ''}`} onClick={onOpen} role={onOpen ? 'button' : undefined}>
      <div className="row between">
        <strong>{m.name}{isMe ? ' (toi)' : ''}{m.role === 'capitaine' ? <span className="muted small"> · capitaine</span> : null}</strong>
        <StatusChip s={s.status} />
      </div>
      {s.status !== 'pas_commence' || s.goals.length ? (
        <>
          <div className="row small muted" style={{ marginTop: 4 }}>
            <span>Série : <strong className="ink">{s.streak}</strong></span>
            <span>Semaine : <strong className="ink">{s.weekDone}/{s.weekPlanned}</strong> séances</span>
            {s.weekStudied > 0 && <span><strong className="ink">{s.weekStudied}</strong> page{s.weekStudied > 1 ? 's' : ''} étudiée{s.weekStudied > 1 ? 's' : ''}</span>}
          </div>
          <GoalBars goals={s.goals} />
        </>
      ) : <p className="small muted">N&apos;a pas encore réglé son programme.</p>}
    </div>
  );
}

function suggestion(name: string, s: MemberSummary | undefined): string {
  if (s?.status === 'alerte' || s?.status === 'retard') return `Salam ${name}, on ne t'a pas vu à tes dernières séances. Tout va bien ? Même une page ce soir, ça compte.`;
  return `Salam ${name}, continue comme ça, machallah ! On compte sur toi pour la prochaine séance.`;
}

function MemberDetail({ id, back }: { id: string; back: () => void }) {
  const [d, setD] = useState<{ user: Me; state: AppState | null; summary: MemberSummary; today: string } | null>(null);
  const [err, setErr] = useState('');
  const [reset, setReset] = useState<{ username: string; password: string } | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  useEffect(() => {
    api<{ user: Me; state: AppState | null; summary: MemberSummary; today: string }>(`/api/members/${id}`).then((r) => (r.ok ? setD(r.data) : setErr(r.data.error ?? 'Erreur')));
  }, [id]);
  if (err) return <main><Back onClick={back} /><p className="err">{err}</p></main>;
  if (!d) return <main><Back onClick={back} /><p className="muted">Chargement…</p></main>;
  const isCaptain = d.user.role === 'capitaine';
  return (
    <main>
      <Back onClick={back} />
      <div className="row between" style={{ marginTop: 6 }}>
        <span className="muted small">Identifiant : {d.user.username}</span>
        <StatusChip s={d.summary.status} />
      </div>
      {d.state?.setupDone ? <Progress state={d.state} today={d.today} title={d.user.name} /> : <><h1>{d.user.name}</h1><p className="muted">N&apos;a pas encore réglé son programme.</p></>}
      {d.state?.setupDone && <LastSessions state={d.state} />}

      {!isCaptain && (
        <>
          <NudgeForm to={id} title={`Relancer ${d.user.name}`} initial={suggestion(d.user.name, d.summary)} onSent={() => {}} />
          <h2>Compte</h2>
          <div className="card stack small">
            {reset ? <Credentials c={reset} /> : (
              <button type="button" onClick={async () => { const r = await api<{ username: string; password: string }>(`/api/members/${id}/reset`, { method: 'POST' }); if (r.ok) setReset(r.data); }}>
                Donner un nouveau mot de passe provisoire
              </button>
            )}
            {!confirmDel ? <button type="button" className="danger" onClick={() => setConfirmDel(true)}>Supprimer ce compte</button> : (
              <div className="stack">
                <span>Supprimer {d.user.name} et toute sa progression ? Ça ne peut pas être annulé.</span>
                <div className="row">
                  <button type="button" className="danger" onClick={async () => { const r = await api(`/api/members/${id}`, { method: 'DELETE' }); if (r.ok) back(); }}>Oui, supprimer</button>
                  <button type="button" onClick={() => setConfirmDel(false)}>Annuler</button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </main>
  );
}

function LastSessions({ state }: { state: AppState }) {
  const logs = [...state.logs].slice(-7).reverse();
  if (!logs.length) return null;
  return (
    <>
      <h2>Dernières séances</h2>
      <div className="card">
        {logs.map((l) => {
          const done = l.items.filter((i) => i.done !== 'non');
          const weak = done.filter((i) => i.grade === 'faible').map((i) => i.page);
          return (
            <div key={l.date + l.slotId} className="item small">
              <span>{cap(formatShort(l.date))}{l.extra ? ' · en plus' : ''}</span>
              <span className="muted">{done.length ? `${done.length} page${done.length > 1 ? 's' : ''}` : 'non faite'}{weak.length ? ` · difficile : p. ${weak.join(', ')}` : ''}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

function NudgeForm({ to, title, initial = '', placeholder, onSent }: { to: string; title: string; initial?: string; placeholder?: string; onSent: () => void }) {
  const [msg, setMsg] = useState(initial);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <>
      <h2>{title}</h2>
      <div className="card stack">
        <textarea value={msg} placeholder={placeholder} onChange={(e) => setMsg(e.target.value)} maxLength={300} />
        <button type="button" className="primary block" disabled={busy || !msg.trim()} onClick={async () => {
          setBusy(true);
          const r = await api<{ sent: number }>('/api/nudge', { method: 'POST', body: { to, message: msg } });
          setBusy(false);
          if (!r.ok) { setStatus(r.data.error ?? 'Envoi impossible.'); return; }
          setStatus(r.data.sent ? `Envoyé sur ${r.data.sent} appareil${r.data.sent > 1 ? 's' : ''}.` : to === 'all' ? 'Publié dans les nouvelles du groupe. Personne n’a encore activé les notifications.' : "Pas envoyé : ce membre n'a pas activé les notifications.");
          onSent();
        }}>Envoyer</button>
        {status && <p className="small">{status}</p>}
      </div>
    </>
  );
}

function Credentials({ c }: { c: { username: string; password: string } }) {
  const [copied, setCopied] = useState(false);
  const text = `Ton compte EDL Together\nAdresse : ${typeof window !== 'undefined' ? window.location.origin : ''}\nIdentifiant : ${c.username}\nMot de passe provisoire : ${c.password}\nTu choisiras ton mot de passe à la première connexion.`;
  return (
    <div className="banner stack small">
      <span>Identifiant : <strong>{c.username}</strong></span>
      <span>Mot de passe provisoire : <strong className="mono">{c.password}</strong></span>
      <span className="muted">Il ne sera plus affiché. Envoie-le maintenant.</span>
      <button type="button" onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); }}>{copied ? 'Copié' : 'Copier le message à envoyer'}</button>
    </div>
  );
}

function ManageMembers({ group, back }: { group: GroupSettings; back: () => void }) {
  const [users, setUsers] = useState<Me[]>([]);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null);
  const [err, setErr] = useState('');
  const [g, setG] = useState(group);
  const [saved, setSaved] = useState(false);
  const load = useCallback(() => { api<{ users: Me[] }>('/api/members').then((r) => r.ok && setUsers(r.data.users)); }, []);
  useEffect(() => { load(); }, [load]);
  const suggested = name.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9._-]/g, '');
  return (
    <main>
      <Back onClick={back} />
      <h1>Membres</h1>
      <div className="card">
        {users.map((u) => (
          <div key={u.id} className="item small"><span><strong>{u.name}</strong> · {u.username}</span><span className="muted">{u.role === 'capitaine' ? 'capitaine' : u.mustChange ? 'pas encore connecté' : 'actif'}</span></div>
        ))}
      </div>

      <h2>Ajouter un membre</h2>
      <div className="card stack">
        <label>Prénom<input value={name} onChange={(e) => setName(e.target.value)} style={{ width: '100%', marginTop: 6 }} /></label>
        <label>Identifiant<input value={username} placeholder={suggested} autoCapitalize="none" autoCorrect="off" onChange={(e) => setUsername(e.target.value)} style={{ width: '100%', marginTop: 6 }} /></label>
        {err && <p className="err small">{err}</p>}
        <button type="button" className="primary block" disabled={!name.trim()} onClick={async () => {
          setErr('');
          const r = await api<{ username: string; password: string }>('/api/members', { method: 'POST', body: { name, username: username || suggested } });
          if (!r.ok) { setErr(r.data.error ?? 'Création impossible.'); return; }
          setCreated(r.data); setName(''); setUsername(''); load();
        }}>Créer le compte</button>
        {created && <Credentials c={created} />}
      </div>

      <h2>Réglages du groupe</h2>
      <div className="card stack">
        <label>Nom du groupe<input value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} style={{ width: '100%', marginTop: 6 }} /></label>
        <label>Jour du bilan
          <select value={g.bilanDay} onChange={(e) => setG({ ...g, bilanDay: Number(e.target.value) })} style={{ marginLeft: 8 }}>
            {[1, 2, 3, 4, 5, 6, 0].map((d) => <option key={d} value={d}>{jourNom(d)}</option>)}
          </select>
        </label>
        <button type="button" onClick={async () => { const r = await api('/api/group', { method: 'PUT', body: g }); setSaved(r.ok); }}>{saved ? 'Enregistré' : 'Enregistrer'}</button>
      </div>
    </main>
  );
}

function GroupBilan({ back }: { back: () => void }) {
  const [weeks, setWeeks] = useState(0);
  const [d, setD] = useState<{ group: GroupSettings; from: string; to: string; rows: { id: string; name: string; row: BilanRow | null }[] } | null>(null);
  const [present, setPresent] = useState(false);
  useEffect(() => {
    setD(null);
    api<{ group: GroupSettings; from: string; to: string; rows: { id: string; name: string; row: BilanRow | null }[] }>(`/api/bilan?semaines=${weeks}`).then((r) => r.ok && setD(r.data));
  }, [weeks]);
  const togglePresent = async () => {
    const next = !present;
    setPresent(next);
    try {
      if (next && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      if (!next && document.fullscreenElement) await document.exitFullscreen();
    } catch {}
  };
  const rows = d ? [...d.rows].sort((a, b) => (b.row ? b.row.done / Math.max(1, b.row.planned) : -1) - (a.row ? a.row.done / Math.max(1, a.row.planned) : -1)) : [];
  return (
    <main className={present ? 'present' : ''}>
      {!present && <Back onClick={back} />}
      <div className="row between">
        <h1 style={{ margin: 0 }}>Bilan de la semaine</h1>
        <button type="button" onClick={togglePresent}>{present ? 'Quitter le plein écran' : 'Plein écran'}</button>
      </div>
      {d && <p className="muted">{d.group.name} · du {formatLong(d.from)} au {formatLong(d.to)}</p>}
      {!present && (
        <div className="row">
          <button type="button" onClick={() => setWeeks(weeks + 1)}>← Semaine précédente</button>
          {weeks > 0 && <button type="button" onClick={() => setWeeks(weeks - 1)}>Semaine suivante →</button>}
        </div>
      )}
      {!d ? <p className="muted">Chargement…</p> : (
        <div className="table-wrap">
          <table className="bilan">
            <thead>
              <tr><th>Membre</th><th>Séances</th><th>Pages étudiées</th><th>Pages révisées</th><th>Notes</th><th>Série</th><th>Objectif</th></tr>
            </thead>
            <tbody>
              {rows.map(({ id, name, row }) => {
                const g = row?.goals.find((x) => x.kind !== 'entretenir');
                return (
                  <tr key={id} className={row && row.missedMax >= 3 ? 'warn' : ''}>
                    <td><strong>{name}</strong></td>
                    {!row ? <td colSpan={6} className="muted">pas encore commencé</td> : (
                      <>
                        <td>{row.done}/{row.planned}{row.extras ? <span className="muted"> +{row.extras}</span> : null}</td>
                        <td>{row.studied}</td>
                        <td>{row.revised}</td>
                        <td className="grades-cell"><span className="chip good">{row.grades.bien}</span> <span className="chip mid">{row.grades.moyen}</span> <span className="chip weak">{row.grades.faible}</span></td>
                        <td>{row.streak}</td>
                        <td>{g ? <>{g.pct} %{g.end ? <span className="muted"> · fin {formatShort(g.end)}</span> : null}{g.onTrack === false ? <> <span className="chip weak">retard</span></> : g.onTrack ? <> <span className="chip good">ok</span></> : null}</> : <span className="muted">entretien</span>}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="small muted">Séances : faites sur prévues, + les séances en plus. Notes : bien, moyen, difficile. Une ligne colorée signale 3 séances manquées de suite.</p>
    </main>
  );
}
