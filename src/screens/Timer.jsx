import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { fmtClock, fmtDur, clock, berlinDay } from '../lib/time.js';
import { dailyMap, streak } from '../lib/stats.js';
import { chime, pushState, enablePush } from '../lib/push.js';
import { Avatar, Ring, Modal, Mascot } from '../components/ui.jsx';
import { SPRUECHE, pickSpruch, dauerText } from '../../shared/sprueche.js';

// Spruch auswählen, mit Freundinnen-Varianten und ohne direkte Wiederholungen
const spruchFor = (type, d, uid, extra = {}) => {
  const recent = load('ld_recent', []);
  const friend = d?.friends?.[0];
  const today = berlinDay();
  const secs = (id) => d?.daily?.find((x) => x.user_id === id && x.day === today)?.seconds || 0;
  const ctx = { dauer: dauerText(extra.seconds), friend: friend?.name, ...extra };
  let pool = SPRUECHE[type];
  if (friend && type === 'done' && Math.random() < 0.3) {
    if (secs(friend.id) > secs(uid)) pool = SPRUECHE.doneFriendAhead;
    else if (secs(friend.id) > 0) pool = SPRUECHE.doneFriendBehind;
  }
  if (friend && type === 'stopped') {
    const learning = d.running.some((r) => r.user_id === friend.id && r.kind === 'focus');
    if (learning && Math.random() < 0.4) pool = SPRUECHE.stoppedFriendLearning;
    else if (Math.random() < 0.15) pool = SPRUECHE.stoppedFriend;
  }
  const { raw, text } = pickSpruch(pool, ctx, recent);
  save('ld_recent', [raw, ...recent].slice(0, 10));
  return text;
};

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

export default function Timer({ data, uid, refresh, toast, level }) {
  const [now, setNow] = useState(api.serverNow());
  const [mode, setMode] = useState(load('ld_mode', 'timer'));
  const [minutes, setMinutes] = useState(load('ld_minutes', 45));
  const [pFocus, setPFocus] = useState(load('ld_pfocus', 25));
  const [pBreak, setPBreak] = useState(load('ld_pbreak', 5));
  const [rounds, setRounds] = useState(load('ld_rounds', 4));
  const [label, setLabel] = useState('');
  const [pomo, setPomo] = useState(load('ld_pomo', null)); // laufender Pomodoro-Zyklus
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [askStop, setAskStop] = useState(false);
  const [push, setPush] = useState(pushState());
  const handling = useRef(null);

  const mine = data.running.find((r) => r.user_id === uid);

  useEffect(() => { const t = setInterval(() => setNow(api.serverNow()), 500); return () => clearInterval(t); }, []);
  useEffect(() => { save('ld_mode', mode); save('ld_minutes', minutes); save('ld_pfocus', pFocus); save('ld_pbreak', pBreak); save('ld_rounds', rounds); },
    [mode, minutes, pFocus, pBreak, rounds]);
  useEffect(() => { save('ld_pomo', pomo); }, [pomo]);

  // Session abgelaufen, während die App offen ist
  useEffect(() => {
    if (!mine || handling.current === mine.id) return;
    if (now < new Date(mine.ends_at).getTime()) return;
    handling.current = mine.id;
    (async () => {
      const s = mine;
      try { await api.finishSession(s.id); } catch { /* evtl. schon vom Server abgeschlossen */ }
      chime();
      const fresh = await refresh();
      const stillRunning = fresh?.running.find((r) => r.user_id === uid);
      if (s.kind === 'focus') {
        const moreRounds = s.mode === 'pomodoro' && s.round < s.rounds;
        setDone({ kind: 'focus', seconds: s.planned_minutes * 60, label: s.label, full: true, moreRounds,
          text: moreRounds
            ? spruchFor('roundDone', fresh, uid, { seconds: s.planned_minutes * 60, round: s.round, rounds: s.rounds, pause: s.break_minutes || pBreak })
            : spruchFor('done', fresh, uid, { seconds: s.planned_minutes * 60 }) });
        if (s.mode === 'pomodoro' && s.round < s.rounds && !stillRunning) {
          await api.startBreak({ minutes: s.break_minutes || pBreak, round: s.round, rounds: s.rounds, label: s.label }).catch(() => {});
          refresh();
        } else if (s.mode === 'pomodoro' && s.round >= s.rounds) setPomo(null);
      } else {
        setDone({ kind: 'break', round: s.round, rounds: s.rounds,
          text: spruchFor('breakOver', fresh, uid, { round: s.round, rounds: s.rounds, next: s.round + 1 }) });
      }
    })();
  }, [now, mine]);

  const start = async (opts) => {
    setBusy(true);
    try {
      await api.startSession(opts);
      if (opts.mode === 'pomodoro') setPomo({ round: opts.round, rounds: opts.rounds, focus: opts.minutes, brk: opts.breakMinutes, label: opts.label });
      else setPomo(null);
      await refresh();
    } catch (e) { toast(e.message); }
    setBusy(false);
  };

  const startNew = () => mode === 'timer'
    ? start({ minutes, label, mode: 'timer' })
    : start({ minutes: pFocus, breakMinutes: pBreak, rounds, round: 1, label, mode: 'pomodoro' });

  const nextRound = () => pomo && start({ minutes: pomo.focus, breakMinutes: pomo.brk, rounds: pomo.rounds, round: pomo.round + 1, label: pomo.label, mode: 'pomodoro' });

  const stop = async (cancel) => {
    setAskStop(false);
    if (!mine) return;
    handling.current = mine.id;
    setBusy(true);
    try {
      const s = await api.finishSession(mine.id, cancel);
      setPomo(null);
      const fresh = await refresh();
      const secs = s.duration_seconds ?? 0;
      if (!cancel && mine.kind === 'focus') setDone({ kind: 'focus', seconds: secs, label: mine.label, full: false, text: spruchFor('stopped', fresh, uid, { seconds: secs }) });
    } catch (e) { toast(e.message); }
    setBusy(false);
  };

  const turnOnPush = async () => {
    try { setPush(await enablePush()); } catch (e) { toast('Push ging nicht: ' + e.message); }
  };

  const map = dailyMap(data.daily, uid);
  const todaySecs = map[berlinDay()]?.seconds || 0;
  const myStreak = streak(map);
  const pomoWaiting = !mine && pomo && pomo.round < pomo.rounds;

  return (
    <div className="screen">
      <div className="row between">
        <div>
          <div className="muted small" style={{ fontWeight: 800 }}>Hi {data.me?.name} {data.me?.emoji}</div>
          <h1>{mine ? (mine.kind === 'break' ? 'Pause ☕' : 'Fokus läuft') : 'Lernsession'}</h1>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <span className="pill gold">🔥 {myStreak}</span>
          <span className="pill teal">Lvl {level.level}</span>
        </div>
      </div>

      {!api.demo && push !== 'granted' && push !== 'unsupported' && !load('ld_push_dismiss', false) && (
        push === 'needs-install' ? (
          <div className="banner info">
            🔔 Damit du am Ende eine Nachricht bekommst: in Safari unten auf <b>Teilen</b> → <b>„Zum Home-Bildschirm“</b>, dann Lernduell von dort öffnen.
          </div>
        ) : push === 'default' ? (
          <div className="card row">
            <div className="grow"><b>Benachrichtigungen</b><div className="muted small">Damit du merkst, wenn die Session vorbei ist.</div></div>
            <button className="btn sm" onClick={turnOnPush}>Aktivieren</button>
          </div>
        ) : (
          <div className="banner">Benachrichtigungen sind blockiert – in den iPhone-Einstellungen bei Lernduell erlauben.
            <button className="link" style={{ marginLeft: 6 }} onClick={() => { save('ld_push_dismiss', true); setPush('unsupported'); }}>Ausblenden</button>
          </div>
        )
      )}

      {mine ? (
        <RunningView s={mine} now={now} onStop={() => setAskStop(true)} busy={busy} />
      ) : pomoWaiting ? (
        <div className="card stack center" style={{ padding: 24 }}>
          <Mascot size={96} />
          <h2>Runde {pomo.round + 1} von {pomo.rounds}</h2>
          <div className="muted">{pomo.focus} Min Fokus{pomo.label ? ` · ${pomo.label}` : ''}</div>
          <button className="btn block" onClick={nextRound} disabled={busy}>▶ Weiter geht's</button>
          <button className="link" onClick={() => setPomo(null)}>Pomodoro beenden</button>
        </div>
      ) : (
        <Setup {...{ mode, setMode, minutes, setMinutes, pFocus, setPFocus, pBreak, setPBreak, rounds, setRounds, label, setLabel, labels: data.labels }}
          onStart={startNew} busy={busy} />
      )}

      <div className="row" style={{ gap: 10 }}>
        <div className="tile"><div className="k">Heute</div><div className="v">{fmtDur(todaySecs)}</div></div>
        <div className="tile"><div className="k">Serie</div><div className="v">{myStreak} {myStreak === 1 ? 'Tag' : 'Tage'}</div></div>
      </div>

      <FriendsNow data={data} now={now} />

      {askStop && (
        <Modal onClose={() => setAskStop(false)}>
          <h2>Session beenden?</h2>
          <p className="muted">Bisher {fmtDur(Math.max(0, (Math.min(now, +new Date(mine?.ends_at)) - +new Date(mine?.started_at)) / 1000))}.</p>
          <div className="stack">
            {mine?.kind === 'focus' && <button className="btn block" onClick={() => stop(false)}>Stoppen & Zeit speichern</button>}
            <button className="btn ghost block danger" onClick={() => stop(true)}>{mine?.kind === 'focus' ? 'Verwerfen (zählt nicht)' : 'Pause beenden'}</button>
            <button className="link" onClick={() => setAskStop(false)}>Weiterlernen</button>
          </div>
        </Modal>
      )}

      {done && (
        <Modal onClose={() => setDone(null)}>
          <Mascot size={96} mood={done.kind === 'focus' && !done.full ? 'meh' : 'happy'} />
          <p style={{ fontSize: 19, fontWeight: 800, lineHeight: 1.4, margin: '10px 0 14px' }}>{done.text}</p>
          {done.kind === 'focus' && (
            <div className="row" style={{ justifyContent: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 18 }}>
              <span className="pill">{fmtDur(done.seconds)}{done.label ? ` · ${done.label}` : ''}</span>
              <span className="pill teal">+{Math.floor(done.seconds / 60) + (done.full ? 10 : 0)} XP</span>
            </div>
          )}
          {done.kind === 'focus' ? (
            <button className="btn block" onClick={() => setDone(null)}>{done.moreRounds ? 'Pause ☕' : done.full ? 'Okay.' : 'Ich weiß.'}</button>
          ) : (
            <>
              <button className="btn block" onClick={() => { setDone(null); nextRound(); }}>▶ Na gut</button>
              <div style={{ height: 10 }} />
              <button className="link" onClick={() => { setDone(null); setPomo(null); }}>Für heute reicht's</button>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}

function RunningView({ s, now, onStop, busy }) {
  const start = +new Date(s.started_at), end = +new Date(s.ends_at);
  const left = Math.max(0, (end - now) / 1000);
  const progress = (now - start) / (end - start);
  return (
    <div className="stack">
      <Ring progress={progress} color={s.kind === 'break' ? '#f2c46b' : undefined}>
        <div className="ring-time">{fmtClock(left)}</div>
        <div className="ring-sub">{clock(start)} – {clock(end)}</div>
        {s.mode === 'pomodoro' && <span className="pill blue" style={{ marginTop: 4 }}>Runde {s.round}/{s.rounds}</span>}
      </Ring>
      <div className="center" style={{ fontWeight: 800, fontSize: 17 }}>
        {s.kind === 'break' ? 'Kurz durchatmen, Wasser trinken 💧' : s.label || 'Fokus'}
      </div>
      <div className="muted small center">Du kannst die App schließen – der Timer läuft weiter.</div>
      <button className="btn ghost block danger" onClick={onStop} disabled={busy}>■ Stopp</button>
    </div>
  );
}

function Setup({ mode, setMode, minutes, setMinutes, pFocus, setPFocus, pBreak, setPBreak, rounds, setRounds, label, setLabel, labels, onStart, busy }) {
  const clamp = (v) => Math.min(240, Math.max(5, v));
  return (
    <div className="stack">
      <div className="seg">
        <button className={mode === 'timer' ? 'on' : ''} onClick={() => setMode('timer')}>⏳ Timer</button>
        <button className={mode === 'pomodoro' ? 'on' : ''} onClick={() => setMode('pomodoro')}>🍅 Pomodoro</button>
      </div>

      <Ring progress={1} small>
        <div className="ring-time">{fmtClock((mode === 'timer' ? minutes : pFocus) * 60)}</div>
        <div className="ring-sub">{mode === 'timer' ? 'Min. Fokus' : `${rounds} Runden`}</div>
        {mode === 'pomodoro' && <div className="muted small" style={{ fontWeight: 700 }}>je {pBreak} Min Pause</div>}
      </Ring>

      {mode === 'timer' ? (
        <>
          <div className="chips">
            {[25, 45, 60, 90].map((m) => (
              <button key={m} className={`chip big${minutes === m ? ' on' : ''}`} onClick={() => setMinutes(m)}>{m}<small>min</small></button>
            ))}
          </div>
          <div className="stepper" style={{ justifyContent: 'center' }}>
            <button onClick={() => setMinutes(clamp(minutes - 5))}>−</button>
            <div className="val">{minutes} min</div>
            <button onClick={() => setMinutes(clamp(minutes + 5))}>+</button>
          </div>
        </>
      ) : (
        <div className="card soft stack">
          <div className="row between"><b>Fokus</b>
            <div className="chips">{[25, 50].map((m) => <button key={m} className={`chip${pFocus === m ? ' on' : ''}`} onClick={() => setPFocus(m)}>{m} min</button>)}</div>
          </div>
          <div className="row between"><b>Pause</b>
            <div className="chips">{[5, 10].map((m) => <button key={m} className={`chip${pBreak === m ? ' on' : ''}`} onClick={() => setPBreak(m)}>{m} min</button>)}</div>
          </div>
          <div className="row between"><b>Runden</b>
            <div className="stepper">
              <button onClick={() => setRounds(Math.max(1, rounds - 1))}>−</button>
              <div className="val" style={{ minWidth: 30 }}>{rounds}</div>
              <button onClick={() => setRounds(Math.min(8, rounds + 1))}>+</button>
            </div>
          </div>
        </div>
      )}

      <input className="input" placeholder="Was lernst du? (optional)" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} />
      {labels.length > 0 && (
        <div className="chips">
          {labels.map((l) => <button key={l} className={`chip${label === l ? ' on' : ''}`} onClick={() => setLabel(label === l ? '' : l)}>{l}</button>)}
        </div>
      )}

      <button className="btn block" onClick={onStart} disabled={busy}>
        ▶ {mode === 'timer' ? `${minutes} Min. starten` : `${rounds} × ${pFocus} Min. starten`}
      </button>
    </div>
  );
}

function FriendsNow({ data, now }) {
  if (!data.friends.length) return null;
  const today = berlinDay();
  return (
    <div className="stack">
      <h2>Deine Leute</h2>
      {data.friends.map((f) => {
        const r = data.running.find((x) => x.user_id === f.id);
        const secs = data.daily.find((d) => d.user_id === f.id && d.day === today)?.seconds || 0;
        const left = r ? Math.max(0, (+new Date(r.ends_at) - now) / 1000) : 0;
        return (
          <div key={f.id} className="card row">
            <Avatar p={f} friend />
            <div className="grow">
              <b>{f.name}</b>
              <div className="muted small" style={{ fontWeight: 700 }}>
                {r ? (r.kind === 'break'
                  ? <>☕ macht Pause · noch {Math.ceil(left / 60)} Min</>
                  : <><span className="dot pulse" /> lernt gerade{r.label ? ` ${r.label}` : ''} · noch {Math.ceil(left / 60)} Min</>)
                  : `heute ${fmtDur(secs)}`}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
