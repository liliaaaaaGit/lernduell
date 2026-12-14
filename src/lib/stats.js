import { berlinDay, addDays, mondayOf, diffDays } from './time.js';

// daily: [{ user_id, day: 'YYYY-MM-DD', seconds, sessions_done, sessions }]
export const dailyMap = (daily, userId) => {
  const map = {};
  for (const r of daily) if (r.user_id === userId) map[r.day] = r;
  return map;
};

export const sumRange = (map, from, toExclusive) => {
  let seconds = 0, sessions = 0, days = 0, done = 0;
  for (let d = from; d < toExclusive; d = addDays(d, 1)) {
    const r = map[d];
    if (r && r.seconds > 0) { seconds += r.seconds; sessions += r.sessions; done += r.sessions_done; days += 1; }
  }
  return { seconds, sessions, done, days, avg: sessions ? Math.round(seconds / sessions) : 0 };
};

export const totals = (map) => {
  let seconds = 0, done = 0, sessions = 0;
  for (const r of Object.values(map)) { seconds += r.seconds; done += r.sessions_done; sessions += r.sessions; }
  return { seconds, done, sessions };
};

// Tage am Stück mit mindestens 10 Minuten Lernzeit (heute darf noch fehlen)
export const streak = (map, today = berlinDay()) => {
  const ok = (d) => (map[d]?.seconds || 0) >= 600;
  let d = ok(today) ? today : addDays(today, -1);
  let n = 0;
  while (ok(d)) { n += 1; d = addDays(d, -1); }
  return n;
};

// Gamification: 1 XP pro Minute, +10 pro voll durchgezogener Session, +100 pro gewonnenem Wettrennen
export const xpFor = (map, wins = 0) => {
  const t = totals(map);
  return Math.floor(t.seconds / 60) + t.done * 10 + wins * 100;
};
const xpForLevel = (l) => 50 * l * (l - 1);
export const levelInfo = (xp) => {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level += 1;
  const base = xpForLevel(level), next = xpForLevel(level + 1);
  return { level, xp, into: xp - base, needed: next - base, progress: (xp - base) / (next - base), title: titleFor(level) };
};
const TITLES = [
  [1, 'Ersti'], [3, 'Bib-Gast'], [5, 'Karteikarten-Profi'], [8, 'Bib-Stammplatz'],
  [12, 'Prüfungs-Ninja'], [17, 'Koffein-Veteranin'], [25, 'Lern-Legende'],
];
const titleFor = (l) => TITLES.filter(([min]) => l >= min).pop()[1];

// Wochenziel-Challenge: welche Wochen geschafft?
export const weeklyHistory = (map, startDay, targetHours, weeks, today = berlinDay()) => {
  const start = mondayOf(startDay);
  const current = mondayOf(today);
  const out = [];
  for (let w = start, i = 0; w <= current && (!weeks || i < weeks); w = addDays(w, 7), i += 1) {
    const s = sumRange(map, w, addDays(w, 7)).seconds;
    out.push({ week: w, seconds: s, reached: s >= targetHours * 3600, current: w === current });
  }
  return out;
};

export const weeklyEnded = (startDay, weeks, today = berlinDay()) =>
  !!weeks && diffDays(mondayOf(today), mondayOf(startDay)) >= weeks * 7;
