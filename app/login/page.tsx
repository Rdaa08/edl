'use client';
import { useState } from 'react';

export default function Login() {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: pw }) });
    setBusy(false);
    if (r.ok) window.location.href = '/';
    else setErr('Mot de passe incorrect.');
  }
  return (
    <main>
      <h1>EDL</h1>
      <p className="muted">Suivi d&apos;étude et de révision du Coran</p>
      <form className="card stack" onSubmit={submit}>
        <label>Mot de passe
          <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} style={{ width: '100%', marginTop: 6 }} autoFocus />
        </label>
        {err && <p className="err">{err}</p>}
        <button className="primary block" disabled={busy || !pw}>Entrer</button>
      </form>
    </main>
  );
}
