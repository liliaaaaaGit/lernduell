import { useState } from 'react';
import { api } from '../lib/api.js';
import { fmtHours, berlinDay, shortDate, mondayOf } from '../lib/time.js';
import { dailyMap, weeklyHistory, weeklyEnded } from '../lib/stats.js';
import { Avatar, Sheet, Modal, Icons } from '../components/ui.jsx';

export default function Challenges({ data, uid, refresh, toast, goProfile }) {
  const [creating, setCreating] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(null);
  const people = [data.me, ...data.friends].filter(Boolean);
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));

  const isOver = (c) => c.archived || (c.type === 'race' && c.winner_id) ||
    (c.type === 'weekly' && weeklyEnded(c.starts_at.slice(0, 10), c.weeks));
  const active = data.challenges.filter((c) => !isOver(c));
  const over = data.challenges.filter((c) => isOver(c) && !c.archived);

  const end = async (c) => {
    setConfirmEnd(null);
    try { await api.archiveChallenge(c.id); await refresh(); } catch (e) { toast(e.message); }
  };

  return (
    <div className="screen">
      <div className="row between">
        <h1>Challenges</h1>
        <button className="btn sm" onClick={() => setCreating(true)}><Icons.plus width={18} /> Neu</button>
      </div>

      {active.length === 0 && (
        <div className="card empty">
          <div style={{ fontSize: 44 }}>🏁</div>
          Noch keine Challenge am Laufen.<br />Fordere jemanden heraus!
          <div style={{ height: 14 }} />
          <button className="btn sm" onClick={() => setCreating(true)}>Challenge erstellen</button>
        </div>
      )}

      {active.map((c) => <ChallengeCard key={c.id} c={c} uid={uid} byId={byId} data={data} onEnd={() => setConfirmEnd(c)} />)}

      {over.length > 0 && (
        <>
          <h2 style={{ marginTop: 8 }}>Abgeschlossen</h2>
          {over.map((c) => <ChallengeCard key={c.id} c={c} uid={uid} byId={byId} data={data} onEnd={() => setConfirmEnd(c)} finished />)}
        </>
      )}

      {creating && (
        <CreateSheet friends={data.friends} onClose={() => setCreating(false)} goProfile={goProfile}
          onCreated={async () => { setCreating(false); await refresh(); toast('Challenge läuft! 🔥'); }} toast={toast} />
      )}

      {confirmEnd && (
        <Modal onClose={() => setConfirmEnd(null)}>
          <h2>„{confirmEnd.title}“ {isOver(confirmEnd) ? 'ausblenden' : 'beenden'}?</h2>
          <p className="muted">Die Challenge verschwindet für alle Teilnehmenden. Eure Lernzeit bleibt natürlich in der Statistik.</p>
          <div className="stack">
            <button className="btn ghost block danger" onClick={() => end(confirmEnd)}>Ja, {isOver(confirmEnd) ? 'ausblenden' : 'beenden'}</button>
            <button className="link" onClick={() => setConfirmEnd(null)}>Doch nicht</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ChallengeCard({ c, uid, byId, data, onEnd, finished }) {
  const target = Number(c.target_hours) * 3600;
  const members = [...c.members].sort((a, b) => (a === uid ? -1 : b === uid ? 1 : 0));
  const board = Object.fromEntries((c.board || []).map((b) => [b.member, b]));
  const startDay = c.starts_at.slice(0, 10);
  const weeklyDone = c.type === 'weekly' && weeklyEnded(startDay, c.weeks);

  return (
    <div className="card stack">
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <div className="grow">
          <h2>{c.title}</h2>
          <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
            <span className="pill teal">{c.type === 'race' ? `🏁 Wer zuerst ${fmtHours(target)}` : `📅 ${fmtHours(target)} pro Woche`}</span>
            {c.type === 'weekly' && <span className="pill">{c.weeks ? `${c.weeks} Wochen` : 'unbegrenzt'}</span>}
            {c.type === 'race' && <span className="pill">seit {shortDate(startDay)}</span>}
            {c.reward && <span className="pill gold">🎁 {c.reward}</span>}
          </div>
        </div>
        <button className="link danger small" onClick={onEnd}>{finished ? 'Ausblenden' : 'Beenden'}</button>
      </div>

      {c.type === 'race' && c.winner_id && (
        <div className="win-banner">🏆 {c.winner_id === uid ? 'Du hast gewonnen!' : `${byId[c.winner_id]?.name || 'Jemand'} hat gewonnen!`}
          {c.reward ? ` ${c.winner_id === uid ? 'Hol dir' : 'Gib aus:'} ${c.reward}` : ''}</div>
      )}
      {weeklyDone && <div className="win-banner">✅ Challenge vorbei – schau dir eure Wochen an</div>}

      {members.map((m) => {
        const p = byId[m];
        const secs = c.type === 'race' ? board[m]?.total_seconds || 0 : board[m]?.week_seconds || 0;
        const isMe = m === uid;
        return (
          <div key={m} className="stack" style={{ gap: 6 }}>
            <div className="row">
              <Avatar p={p} friend={!isMe} />
              <div className="grow"><b>{isMe ? 'Du' : p?.name || '…'}</b></div>
              <div style={{ fontWeight: 850 }}>{fmtHours(secs)} <span className="muted small">/ {fmtHours(target)}</span></div>
            </div>
            <div className={`bar${isMe ? '' : ' friend'}`}><div style={{ width: `${Math.min(100, (secs / target) * 100)}%` }} /></div>
          </div>
        );
      })}

      {c.type === 'weekly' && (
        <div className="stack" style={{ gap: 8, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
          <div className="muted small" style={{ fontWeight: 800 }}>Wochenziel geschafft</div>
          {members.map((m) => {
            const hist = weeklyHistory(dailyMap(data.daily, m), startDay, Number(c.target_hours), c.weeks);
            const n = hist.filter((h) => h.reached).length;
            return (
              <div key={m} className="row">
                <div style={{ width: 54, fontWeight: 800, fontSize: 14 }}>{m === uid ? 'Du' : byId[m]?.name}</div>
                <div className="weekdots grow">
                  {hist.map((h, i) => (
                    <span key={h.week} className={`${h.reached ? 'ok ' : ''}${m === uid ? 'me' : 'friend'}${h.current ? ' cur' : ''}`}
                      title={`Woche ab ${shortDate(h.week)}`}>{h.reached ? '✓' : i + 1}</span>
                  ))}
                </div>
                <b style={{ fontSize: 14 }}>{n}×</b>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const REWARDS = ['☕ Kaffee', '🍵 Matcha', '🍰 Kuchen', '🍕 Pizza'];

function CreateSheet({ friends, onClose, onCreated, toast, goProfile }) {
  const [type, setType] = useState('race');
  const [hours, setHours] = useState(20);
  const [custom, setCustom] = useState('');
  const [weeks, setWeeks] = useState(0);
  const [reward, setReward] = useState('');
  const [ownReward, setOwnReward] = useState('');
  const [members, setMembers] = useState(friends.map((f) => f.id));
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  const h = custom ? Number(String(custom).replace(',', '.')) : hours;
  const presets = type === 'race' ? [10, 20, 30, 40] : [5, 10, 15, 20];
  const autoTitle = type === 'race' ? `Wer schafft zuerst ${h || '?'}h?` : `${h || '?'} Stunden pro Woche`;
  const rewardText = reward === 'own' ? ownReward : reward;

  const pickType = (t) => { setType(t); setHours(t === 'race' ? 20 : 10); setCustom(''); };

  const create = async () => {
    if (!h || h <= 0 || h > 500) return toast('Gib eine Stundenzahl zwischen 1 und 500 ein.');
    setBusy(true);
    try {
      await api.createChallenge({ title: title.trim() || autoTitle, type, targetHours: h, reward: rewardText, weeks: type === 'weekly' ? weeks || null : null, members });
      onCreated();
    } catch (e) { toast(e.message); setBusy(false); }
  };

  return (
    <Sheet onClose={onClose}>
      <div className="stack" style={{ gap: 18 }}>
        <h1 style={{ fontSize: 24 }}>Neue Challenge</h1>

        <div className="row" style={{ gap: 10, alignItems: 'stretch' }}>
          <button className={`typecard${type === 'race' ? ' on' : ''}`} onClick={() => pickType('race')}>
            <div className="ico">🏁</div><b>Wettrennen</b><span>Wer zuerst X Stunden hat</span>
          </button>
          <button className={`typecard${type === 'weekly' ? ' on' : ''}`} onClick={() => pickType('weekly')}>
            <div className="ico">📅</div><b>Wochenziel</b><span>X Stunden jede Woche</span>
          </button>
        </div>

        <div className="stack" style={{ gap: 8 }}>
          <b>{type === 'race' ? 'Wie viele Stunden?' : 'Stunden pro Woche?'}</b>
          <div className="chips">
            {presets.map((p) => (
              <button key={p} className={`chip big${!custom && hours === p ? ' on' : ''}`} onClick={() => { setHours(p); setCustom(''); }}>{p}<small>h</small></button>
            ))}
          </div>
          <input className="input" inputMode="decimal" placeholder="Oder eigene Zahl" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^0-9.,]/g, ''))} />
        </div>

        {type === 'weekly' && (
          <div className="stack" style={{ gap: 8 }}>
            <b>Wie lange?</b>
            <div className="chips">
              {[[0, 'Unbegrenzt'], [4, '4 Wochen'], [8, '8 Wochen'], [12, '12 Wochen']].map(([v, l]) => (
                <button key={v} className={`chip${weeks === v ? ' on' : ''}`} onClick={() => setWeeks(v)}>{l}</button>
              ))}
            </div>
            <div className="muted small">Zählt ab Montag dieser Woche.</div>
          </div>
        )}

        <div className="stack" style={{ gap: 8 }}>
          <b>Einsatz {type === 'race' ? '(Verliererin zahlt)' : ''} <span className="muted small">optional</span></b>
          <div className="chips">
            <button className={`chip${reward === '' ? ' on' : ''}`} onClick={() => setReward('')}>🤝 Nichts</button>
            {REWARDS.map((r) => <button key={r} className={`chip${reward === r ? ' on' : ''}`} onClick={() => setReward(r)}>{r}</button>)}
            <button className={`chip${reward === 'own' ? ' on' : ''}`} onClick={() => setReward('own')}>✏️ Eigenes</button>
          </div>
          {reward === 'own' && <input className="input" placeholder="z. B. Kinoabend" value={ownReward} maxLength={40} onChange={(e) => setOwnReward(e.target.value)} />}
        </div>

        <div className="stack" style={{ gap: 8 }}>
          <b>Mit wem?</b>
          {friends.length === 0 ? (
            <div className="banner info">Du hast noch keine Freundin hinzugefügt. Die Challenge läuft dann erstmal solo.
              <button className="link" style={{ marginLeft: 6 }} onClick={() => { onClose(); goProfile(); }}>Freundin hinzufügen →</button></div>
          ) : friends.map((f) => {
            const on = members.includes(f.id);
            return (
              <button key={f.id} className="card row" style={{ border: `2px solid ${on ? 'var(--teal)' : 'transparent'}`, textAlign: 'left' }}
                onClick={() => setMembers(on ? members.filter((x) => x !== f.id) : [...members, f.id])}>
                <Avatar p={f} friend /><b className="grow">{f.name}</b><span style={{ fontSize: 22 }}>{on ? '✅' : '⚪️'}</span>
              </button>
            );
          })}
        </div>

        <label className="field">Name der Challenge
          <input className="input" placeholder={autoTitle} value={title} maxLength={50} onChange={(e) => setTitle(e.target.value)} />
        </label>

        <button className="btn block" onClick={create} disabled={busy}>Challenge starten 🔥</button>
        <div className="muted small center">Start: {type === 'race' ? 'jetzt – nur Lernzeit ab jetzt zählt' : `Woche ab Montag, ${shortDate(mondayOf(berlinDay()))}`}</div>
      </div>
    </Sheet>
  );
}
