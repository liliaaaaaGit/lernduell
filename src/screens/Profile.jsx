import { useState } from 'react';
import { api } from '../lib/api.js';
import { pushState, enablePush } from '../lib/push.js';
import { Avatar, Modal, Icons } from '../components/ui.jsx';

const EMOJIS = ['🦋', '🐢', '🦊', '🐼', '🐳', '🦉', '🌸', '🍀', '🌊', '⭐️', '📚', '🧠', '☕️', '🍵', '🪐', '🐙', '🦄', '🐝'];

export default function Profile({ data, uid, refresh, toast }) {
  const me = data.me;
  const [name, setName] = useState(me?.name || '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState(null);
  const [push, setPush] = useState(pushState());

  const saveName = async () => {
    if (!name.trim() || name.trim() === me.name) return;
    try { await api.updateProfile(uid, { name: name.trim().slice(0, 30) }); await refresh(); toast('Gespeichert'); } catch (e) { toast(e.message); }
  };
  const setEmoji = async (emoji) => {
    try { await api.updateProfile(uid, { emoji }); await refresh(); } catch (e) { toast(e.message); }
  };
  const add = async () => {
    if (!code.trim()) return;
    setBusy(true);
    try { const f = await api.addFriend(code); setCode(''); await refresh(); toast(`${f.name} ist jetzt dabei 🎉`); } catch (e) { toast(e.message); }
    setBusy(false);
  };
  const shareCode = async () => {
    const text = `Lern mit mir auf AHHHHH. Mein Elend braucht Gesellschaft. Mein Code: ${me.friend_code}\n${location.origin}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast('Kopiert!'); }
    } catch { /* abgebrochen */ }
  };
  const doRemove = async () => {
    const f = remove; setRemove(null);
    try { await api.removeFriend(f.id); await refresh(); } catch (e) { toast(e.message); }
  };

  if (!me) return null;
  return (
    <div className="screen">
      <h1>Profil</h1>

      <div className="card stack">
        <div className="row">
          <Avatar p={me} lg />
          <input className="input grow" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} onBlur={saveName}
            onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} />
        </div>
        <div className="emoji-grid">
          {EMOJIS.map((e) => <button key={e} className={me.emoji === e ? 'on' : ''} onClick={() => setEmoji(e)}>{e}</button>)}
        </div>
      </div>

      <div className="card stack center">
        <div className="muted small" style={{ fontWeight: 800 }}>DEIN FREUNDESCODE</div>
        <div className="code">{me.friend_code}</div>
        <button className="btn ghost sm" style={{ alignSelf: 'center' }} onClick={shareCode}><Icons.share width={18} /> Code teilen</button>
      </div>

      <div className="card stack">
        <h2>Freundin hinzufügen</h2>
        <div className="row">
          <input className="input grow" placeholder="Code, z. B. K7Q2M9" value={code} maxLength={6} autoCapitalize="characters"
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button className="btn sm" style={{ height: 52 }} onClick={add} disabled={busy || code.length < 6}>Los</button>
        </div>
        {data.friends.map((f) => (
          <div key={f.id} className="row">
            <Avatar p={f} friend />
            <b className="grow">{f.name}</b>
            <button className="link danger small" onClick={() => setRemove(f)}>Entfernen</button>
          </div>
        ))}
      </div>

      {!api.demo && (
        <div className="card row">
          <div className="grow">
            <b>🔔 Benachrichtigungen</b>
            <div className="muted small">
              {push === 'granted' ? 'An – du bekommst eine Nachricht, wenn eine Session vorbei ist.'
                : push === 'needs-install' ? 'Erst über Teilen → „Zum Home-Bildschirm“ installieren.'
                : push === 'denied' ? 'Blockiert – in den Einstellungen erlauben.'
                : push === 'unsupported' ? 'Dieser Browser kann keine Push-Nachrichten.' : 'Aus'}
            </div>
          </div>
          {push === 'default' && <button className="btn sm" onClick={async () => { try { setPush(await enablePush()); } catch (e) { toast(e.message); } }}>An</button>}
        </div>
      )}

      <button className="btn ghost block" onClick={() => api.signOut()}>Ausloggen</button>
      {api.demo && <div className="banner info center">Demo-Modus mit Beispieldaten</div>}

      {remove && (
        <Modal onClose={() => setRemove(null)}>
          <h2>{remove.name} entfernen?</h2>
          <p className="muted">Ihr seht dann eure Statistiken nicht mehr. Gemeinsame Challenges bleiben bestehen.</p>
          <div className="stack">
            <button className="btn ghost block danger" onClick={doRemove}>Entfernen</button>
            <button className="link" onClick={() => setRemove(null)}>Abbrechen</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
