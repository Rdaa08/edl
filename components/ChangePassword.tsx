'use client';
import { useState } from 'react';
import { api } from './session';

/** Changement de mot de passe. `first` : première connexion avec un mot de passe provisoire. */
export function ChangePassword({ first, onDone }: { first?: boolean; onDone: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    // Lit le formulaire directement : le remplissage auto d'iOS ne déclenche pas toujours onChange.
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const current = String(fd.get('current') ?? '');
    const next = String(fd.get('next') ?? '');
    const again = String(fd.get('again') ?? '');
    setErr('');
    if (!current) { setErr(first ? 'Entre le mot de passe provisoire.' : 'Entre ton mot de passe actuel.'); return; }
    if (next.length < 6) { setErr('Le nouveau mot de passe doit faire au moins 6 caractères.'); return; }
    if (next !== again) { setErr('Les deux mots de passe ne sont pas identiques.'); return; }
    setBusy(true);
    const r = await api('/api/password', { method: 'POST', body: { current, next } });
    setBusy(false);
    if (r.ok) onDone(); else setErr(r.data.error ?? 'Changement impossible.');
  }
  return (
    <form className="card stack" onSubmit={submit}>
      {first && (
        <>
          <strong>Choisis ton mot de passe</strong>
          <p className="small muted">Le capitaine t&apos;a donné un mot de passe provisoire. Remplace-le par le tien. À savoir : le capitaine voit le détail de ta progression, et les autres membres en voient un résumé.</p>
        </>
      )}
      <label>{first ? 'Mot de passe provisoire' : 'Mot de passe actuel'}<input name="current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} style={{ width: '100%', marginTop: 6 }} /></label>
      <label>Nouveau mot de passe (6 caractères au moins)<input name="next" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} style={{ width: '100%', marginTop: 6 }} /></label>
      <label>Encore une fois<input name="again" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} style={{ width: '100%', marginTop: 6 }} /></label>
      {err && <p className="err small">{err}</p>}
      <button className="primary block" disabled={busy}>Enregistrer</button>
    </form>
  );
}
