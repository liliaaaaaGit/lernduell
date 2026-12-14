import { useState } from 'react';
import { api } from '../lib/api.js';
import { Mascot } from '../components/ui.jsx';

export default function Auth() {
  const [mode, setMode] = useState('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      if (mode === 'signup') {
        if (!name.trim()) throw new Error('Wie heißt du?');
        const r = await api.signUp(name.trim(), email.trim(), pw);
        if (r.needsConfirm) setMsg({ ok: true, text: 'Fast geschafft: Bestätige kurz die Mail, die dir geschickt wurde, und log dich dann ein.' });
      } else {
        await api.signIn(email.trim(), pw);
      }
    } catch (err) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  };

  return (
    <div className="screen" style={{ justifyContent: 'center', paddingBottom: 40 }}>
      <div className="center">
        <Mascot size={130} />
        <h1 style={{ fontSize: 34, marginTop: 4 }}>Lernduell</h1>
        <p className="muted" style={{ fontWeight: 700, marginTop: 4 }}>Zusammen lernen. Gegeneinander gewinnen.</p>
      </div>

      <div className="seg">
        <button className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>Registrieren</button>
        <button className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>Einloggen</button>
      </div>

      <form className="stack" onSubmit={submit}>
        {mode === 'signup' && <input className="input" placeholder="Dein Name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />}
        <input className="input" type="email" placeholder="E-Mail" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        <input className="input" type="password" placeholder="Passwort (mind. 6 Zeichen)" value={pw} onChange={(e) => setPw(e.target.value)}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={6} />
        {msg && <div className={`banner${msg.ok ? ' info' : ''}`}>{msg.text}</div>}
        <button className="btn block" disabled={busy}>{mode === 'signup' ? 'Los geht\'s' : 'Einloggen'}</button>
      </form>
    </div>
  );
}
