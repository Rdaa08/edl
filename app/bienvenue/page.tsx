'use client';
import { useState } from 'react';

/** Première installation : création du groupe et du compte du capitaine. */
export default function Bienvenue() {
  const [f, setF] = useState({ code: '', group: '', name: '', username: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const r = await fetch('/api/setup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(f) });
    setBusy(false);
    if (r.ok) window.location.href = '/';
    else setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'Création impossible.');
  }
  const field = (k: keyof typeof f, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label>{label}<input value={f[k]} onChange={set(k)} style={{ width: '100%', marginTop: 6 }} {...props} /></label>
  );
  return (
    <main>
      <div className="brand"><span className="brand-mark">☾</span> EDL Together</div>
      <p className="muted">Bienvenue ! Crée ton groupe. Tu en seras le capitaine : tu ajouteras ensuite les comptes de tes amis.</p>
      <form className="card stack" onSubmit={submit}>
        {field('code', "Code d'installation", { type: 'password', autoComplete: 'off' })}
        <p className="small muted" style={{ marginTop: 2 }}>C&apos;est la valeur de EDL_PASSWORD choisie dans Vercel.</p>
        {field('group', 'Nom du groupe', { placeholder: 'Mon groupe' })}
        {field('name', 'Ton prénom')}
        {field('username', 'Ton identifiant', { autoCapitalize: 'none', autoCorrect: 'off', autoComplete: 'username' })}
        {field('password', 'Ton mot de passe (6 caractères au moins)', { type: 'password', autoComplete: 'new-password' })}
        {err && <p className="err">{err}</p>}
        <button className="primary block" disabled={busy || !f.code || !f.name || !f.username || f.password.length < 6}>Créer le groupe</button>
      </form>
    </main>
  );
}
