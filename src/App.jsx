import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './lib/api.js';
import { dailyMap, xpFor, levelInfo } from './lib/stats.js';
import { refreshPush } from './lib/push.js';
import { Icons, Mascot } from './components/ui.jsx';
import Auth from './screens/Auth.jsx';
import Timer from './screens/Timer.jsx';
import Challenges from './screens/Challenges.jsx';
import Stats from './screens/Stats.jsx';
import Profile from './screens/Profile.jsx';

const TABS = [
  ['timer', 'Timer', Icons.timer],
  ['challenges', 'Challenges', Icons.bolt],
  ['stats', 'Statistik', Icons.chart],
  ['profile', 'Profil', Icons.user],
];

export default function App() {
  const [uid, setUid] = useState(undefined);
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('timer');
  const [toastMsg, setToastMsg] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const loading = useRef(false);

  const toast = useCallback((m) => { setToastMsg(m); setTimeout(() => setToastMsg(null), 2800); }, []);

  useEffect(() => {
    api.getUserId().then(setUid);
    return api.onAuth((id) => { setUid(id); if (!id) setData(null); });
  }, []);

  const refresh = useCallback(async () => {
    if (!uid) return null;
    try {
      const d = await api.loadAll(uid);
      setData(d); setLoadError(null);
      return d;
    } catch (e) { setLoadError(e.message); return null; }
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    refresh();
    refreshPush();
    let t;
    const debounced = () => { clearTimeout(t); t = setTimeout(refresh, 400); };
    const unsub = api.subscribe(debounced);
    const onVis = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVis);
    const iv = setInterval(refresh, 60000);
    return () => { unsub(); document.removeEventListener('visibilitychange', onVis); clearInterval(iv); clearTimeout(t); };
  }, [uid, refresh]);

  const wins = useMemo(() => (data ? data.challenges.filter((c) => c.winner_id === uid).length : 0), [data, uid]);
  const level = useMemo(() => levelInfo(data ? xpFor(dailyMap(data.daily, uid), wins) : 0), [data, uid, wins]);

  if (uid === undefined) return <Splash />;
  if (!uid) return <div className="app"><Auth /></div>;
  if (!data) return loadError ? <Splash error={loadError} retry={refresh} /> : <Splash />;

  const props = { data, uid, refresh, toast, level, wins };
  return (
    <div className="app">
      {tab === 'timer' && <Timer {...props} />}
      {tab === 'challenges' && <Challenges {...props} goProfile={() => setTab('profile')} />}
      {tab === 'stats' && <Stats {...props} />}
      {tab === 'profile' && <Profile {...props} />}

      <nav className="tabbar">
        <div className="tabbar-inner">
          {TABS.map(([id, label, Icon]) => (
            <button key={id} className={`tab${tab === id ? ' on' : ''}`} onClick={() => { setTab(id); window.scrollTo(0, 0); }}>
              <Icon />{label}
            </button>
          ))}
        </div>
      </nav>
      {toastMsg && <div className="toast">{toastMsg}</div>}
    </div>
  );
}

function Splash({ error, retry }) {
  return (
    <div className="app" style={{ justifyContent: 'center', alignItems: 'center', gap: 12, padding: 24 }}>
      <Mascot size={110} mood={error ? 'meh' : 'happy'} />
      {error ? (
        <>
          <div className="muted center" style={{ fontWeight: 700 }}>Konnte nicht laden: {error}</div>
          <button className="btn sm" onClick={retry}>Nochmal</button>
        </>
      ) : <div className="muted" style={{ fontWeight: 800 }}>Lade …</div>}
    </div>
  );
}
