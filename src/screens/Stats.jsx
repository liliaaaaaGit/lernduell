import { useState } from 'react';
import { berlinDay, addDays, mondayOf, monthStart, addMonths, daysInMonth, monthName, shortDate, WEEKDAYS, fmtDur, weekday } from '../lib/time.js';
import { dailyMap, sumRange, totals, streak } from '../lib/stats.js';
import { Avatar, Icons } from '../components/ui.jsx';

export default function Stats({ data, uid, level, wins }) {
  const [period, setPeriod] = useState('week');
  const [offset, setOffset] = useState(0);
  const [friendId, setFriendId] = useState(data.friends[0]?.id || null);
  const friend = data.friends.find((f) => f.id === friendId) || data.friends[0] || null;

  const today = berlinDay();
  let from, to, title, days;
  if (period === 'week') {
    from = addDays(mondayOf(today), offset * 7); to = addDays(from, 7);
    title = offset === 0 ? 'Diese Woche' : offset === -1 ? 'Letzte Woche' : `${shortDate(from)} – ${shortDate(addDays(to, -1))}`;
    days = 7;
  } else {
    from = addMonths(monthStart(today), offset); to = addMonths(from, 1);
    title = monthName(from); days = daysInMonth(from);
  }

  const meMap = dailyMap(data.daily, uid);
  const frMap = friend ? dailyMap(data.daily, friend.id) : {};
  const me = sumRange(meMap, from, to);
  const fr = friend ? sumRange(frMap, from, to) : null;
  const meAll = totals(meMap), frAll = totals(frMap);

  const series = Array.from({ length: days }, (_, i) => {
    const d = addDays(from, i);
    return { d, me: meMap[d]?.seconds || 0, fr: frMap[d]?.seconds || 0, future: d > today };
  });

  const rows = [
    ['⏱️ Lernzeit', me.seconds, fr?.seconds, fmtDur],
    ['📖 Sessions', me.sessions, fr?.sessions, String],
    ['📅 Lerntage', me.days, fr?.days, String],
    ['⌀ Session', me.avg, fr?.avg, fmtDur],
  ];

  return (
    <div className="screen">
      <h1>Statistik</h1>

      <div className="card stack" style={{ gap: 10 }}>
        <div className="row">
          <Avatar p={data.me} lg />
          <div className="grow">
            <div className="muted small" style={{ fontWeight: 800 }}>Level {level.level}</div>
            <h2>{level.title}</h2>
            <div className="muted small" style={{ fontWeight: 700 }}>{level.xp} XP · {wins} {wins === 1 ? 'Sieg' : 'Siege'}</div>
          </div>
        </div>
        <div className="bar xp"><div style={{ width: `${level.progress * 100}%` }} /></div>
        <div className="muted small" style={{ fontWeight: 700 }}>Noch {level.needed - level.into} XP bis Level {level.level + 1} · 1 Minute = 1 XP, +10 pro durchgezogener Session</div>
      </div>

      <div className="seg">
        <button className={period === 'week' ? 'on' : ''} onClick={() => { setPeriod('week'); setOffset(0); }}>Woche</button>
        <button className={period === 'month' ? 'on' : ''} onClick={() => { setPeriod('month'); setOffset(0); }}>Monat</button>
      </div>

      {data.friends.length > 1 && (
        <div className="chips">
          {data.friends.map((f) => (
            <button key={f.id} className={`chip${friend?.id === f.id ? ' on' : ''}`} onClick={() => setFriendId(f.id)}>{f.emoji} {f.name}</button>
          ))}
        </div>
      )}

      <div className="card stack">
        <div className="row between">
          <button className="avatar" style={{ background: '#eef4f9' }} onClick={() => setOffset(offset - 1)}><Icons.left width={20} /></button>
          <h2>{title}</h2>
          <button className="avatar" style={{ background: '#eef4f9', opacity: offset >= 0 ? 0.3 : 1 }} disabled={offset >= 0} onClick={() => setOffset(offset + 1)}><Icons.right width={20} /></button>
        </div>
        <Chart series={series} period={period} hasFriend={!!friend} />
        <div className="row" style={{ justifyContent: 'center', gap: 16 }}>
          <span className="row small" style={{ gap: 6, fontWeight: 800 }}><span className="dot" style={{ background: 'var(--me)' }} /> Du</span>
          {friend && <span className="row small" style={{ gap: 6, fontWeight: 800 }}><span className="dot" /> {friend.name}</span>}
        </div>
      </div>

      <div className="card">
        <table className="cmp">
          <tbody>
            <tr><td className="muted small" style={{ fontWeight: 800 }}>{title}</td><td className="num small">Du</td>{friend && <td className="num small">{friend.name}</td>}</tr>
            {rows.map(([k, a, b, f]) => (
              <tr key={k}>
                <td>{k}</td>
                <td className={`num${friend && a > b ? ' win' : ''}`}>{f(a)}{friend && a > b && a > 0 ? ' 👑' : ''}</td>
                {friend && <td className={`num${b > a ? ' win' : ''}`}>{f(b)}{b > a ? ' 👑' : ''}</td>}
              </tr>
            ))}
            <tr><td>🔥 Serie</td><td className="num">{streak(meMap)}</td>{friend && <td className="num">{streak(frMap)}</td>}</tr>
            <tr><td>∑ Insgesamt</td><td className="num">{fmtDur(meAll.seconds)}</td>{friend && <td className="num">{fmtDur(frAll.seconds)}</td>}</tr>
          </tbody>
        </table>
      </div>

      {!friend && <div className="banner info">Füg im Profil deine Freundin hinzu, dann seht ihr eure Statistiken nebeneinander.</div>}
    </div>
  );
}

function Chart({ series, period, hasFriend }) {
  const W = 340, H = 170, padL = 30, padB = 22, padT = 8;
  const maxS = Math.max(3600, ...series.map((s) => Math.max(s.me, s.fr)));
  const maxH = Math.ceil(maxS / 3600);
  const step = maxH <= 4 ? 1 : maxH <= 8 ? 2 : maxH <= 16 ? 4 : 6;
  const top = Math.ceil(maxH / step) * step;
  const y = (sec) => padT + (H - padT - padB) * (1 - sec / (top * 3600));
  const n = series.length, gw = (W - padL) / n;
  const bw = hasFriend ? Math.min(14, gw * (period === 'week' ? 0.3 : 0.38)) : Math.min(22, gw * 0.55);
  const r = Math.min(4, bw / 2);
  const bar = (x, sec, color) => {
    if (sec <= 0) return null;
    const yy = y(sec), h = Math.max(2, H - padB - yy);
    return <rect x={x} y={H - padB - h} width={bw} height={h} rx={r} fill={color} />;
  };
  const today = berlinDay();
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      {Array.from({ length: top / step + 1 }, (_, i) => i * step).map((h) => (
        <g key={h}>
          <line x1={padL} x2={W} y1={y(h * 3600)} y2={y(h * 3600)} stroke="#e8f0f6" strokeWidth="1" />
          <text x={padL - 6} y={y(h * 3600) + 4} textAnchor="end" fontSize="10" fill="#8aa0b4" fontWeight="700">{h}h</text>
        </g>
      ))}
      {series.map((s, i) => {
        const cx = padL + gw * i + gw / 2;
        const showLabel = period === 'week' || (i + 1) % 5 === 0 || i === 0;
        return (
          <g key={s.d}>
            {hasFriend ? (<>{bar(cx - bw - 1, s.me, '#5f9fe6')}{bar(cx + 1, s.fr, '#35bfae')}</>) : bar(cx - bw / 2, s.me, '#5f9fe6')}
            {showLabel && (
              <text x={cx} y={H - 6} textAnchor="middle" fontSize="10" fontWeight={s.d === today ? 900 : 700} fill={s.d === today ? '#23938e' : s.future ? '#c3d0db' : '#8aa0b4'}>
                {period === 'week' ? WEEKDAYS[weekday(s.d)] : Number(s.d.slice(8))}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
