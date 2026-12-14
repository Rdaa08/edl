'use client';
import { useEffect, useState } from 'react';

export default function Login() {
  const [username, setUsername] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // Première installation : aucun compte n'existe encore
  useEffect(() => {
    fetch('/api/me', { cache: 'no-store' }).then((r) => r.json()).then((j) => { if (j.needsSetup) window.location.href = '/bienvenue'; }).catch(() => {});
  }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    // Lit le formulaire directement : le remplissage auto d'iOS ne déclenche pas toujours onChange.
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const username = String(fd.get('username') ?? '').trim();
    const password = String(fd.get('password') ?? '');
    if (!username || !password) { setErr('Entre ton identifiant et ton mot de passe.'); return; }
    setBusy(true);
    setErr('');
    const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password }) });
    setBusy(false);
    if (r.ok) window.location.href = '/';
    else setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'Connexion impossible.');
  }
  return (
    <main>
      <div className="brand"><span className="brand-mark">☾</span> EDL Together</div>
      <p className="muted">Étude et révision du Coran, ensemble.</p>
      <form className="card stack" onSubmit={submit}>
        <label>Identifiant
          <input name="username" autoCapitalize="none" autoCorrect="off" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} style={{ width: '100%', marginTop: 6 }} autoFocus />
        </label>
        <label>Mot de passe
          <input name="password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} style={{ width: '100%', marginTop: 6 }} />
        </label>
        {err && <p className="err">{err}</p>}
        <button className="primary block" disabled={busy}>Se connecter</button>
      </form>
      <p className="small muted">Pas encore de compte ? Demande-le au capitaine de ton groupe.</p>
    </main>
  );
}
