// Demo-Modus: läuft komplett im Browser mit Beispieldaten (zum Ausprobieren ohne Supabase).
import { berlinDay, addDays, mondayOf } from './time.js';

const ME = { id: 'me', name: 'Lilia', emoji: '🦋', friend_code: 'LIL123' };
const FRIEND = { id: 'mia', name: 'Mia', emoji: '🐢', friend_code: 'MIA456' };

const listeners = new Set();
const emit = () => listeners.forEach((cb) => cb());

const today = berlinDay();
const sessions = [];
let seed = 7;
const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
for (let i = 40; i >= 1; i -= 1) {
  for (const u of [ME, FRIEND]) {
    if (rnd() < 0.35) continue;
    const n = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k += 1) {
      const mins = [25, 45, 60, 90][Math.floor(rnd() * 4)];
      sessions.push({ user_id: u.id, day: addDays(today, -i), seconds: mins * 60, status: 'done', kind: 'focus' });
    }
  }
}
sessions.push({ user_id: ME.id, day: today, seconds: 50 * 60, status: 'done', kind: 'focus' });
let running = [{
  id: 'r1', user_id: FRIEND.id, kind: 'focus', mode: 'timer', label: 'Statistik', planned_minutes: 45,
  started_at: new Date(Date.now() - 18 * 60000).toISOString(), ends_at: new Date(Date.now() + 27 * 60000).toISOString(),
  status: 'running', round: 1, rounds: 1,
}];
const challenges = [
  { id: 'c1', created_by: ME.id, title: 'Wer knackt zuerst 20h?', type: 'race', target_hours: 20, reward: '🍵 Matcha',
    weeks: null, starts_at: new Date(Date.now() - 9 * 86400000).toISOString(), winner_id: null, archived: false, members: [ME.id, FRIEND.id] },
  { id: 'c2', created_by: FRIEND.id, title: '12 Stunden pro Woche', type: 'weekly', target_hours: 12, reward: null,
    weeks: 8, starts_at: mondayOf(addDays(today, -21)) + 'T00:00:00+01:00', winner_id: null, archived: false, members: [ME.id, FRIEND.id] },
];

const daily = () => {
  const map = {};
  for (const s of sessions) {
    const k = s.user_id + s.day;
    map[k] ||= { user_id: s.user_id, day: s.day, seconds: 0, sessions: 0, sessions_done: 0 };
    map[k].seconds += s.seconds; map[k].sessions += 1; if (s.status === 'done') map[k].sessions_done += 1;
  }
  for (const r of running.filter((x) => x.kind === 'focus')) {
    const k = r.user_id + today;
    map[k] ||= { user_id: r.user_id, day: today, seconds: 0, sessions: 0, sessions_done: 0 };
    map[k].seconds += Math.floor((Math.min(Date.now(), +new Date(r.ends_at)) - +new Date(r.started_at)) / 1000);
    map[k].sessions += 1;
  }
  return Object.values(map);
};
const board = (c) => c.members.map((m) => {
  const d = daily().filter((r) => r.user_id === m);
  const since = c.starts_at.slice(0, 10);
  const wk = mondayOf(today);
  return {
    member: m,
    total_seconds: d.filter((r) => r.day >= since).reduce((a, r) => a + r.seconds, 0),
    week_seconds: d.filter((r) => r.day >= wk).reduce((a, r) => a + r.seconds, 0),
  };
});

const close = (s, cancel) => {
  running = running.filter((r) => r.id !== s.id);
  const end = Math.min(Date.now(), +new Date(s.ends_at));
  const status = cancel ? 'cancelled' : Date.now() >= +new Date(s.ends_at) ? 'done' : 'stopped';
  if (!cancel && s.kind === 'focus') sessions.push({ user_id: s.user_id, day: today, seconds: Math.floor((end - +new Date(s.started_at)) / 1000), status, kind: 'focus' });
  return { ...s, status, ended_at: new Date(end).toISOString(), duration_seconds: cancel ? 0 : Math.floor((end - +new Date(s.started_at)) / 1000) };
};
const start = (fields) => {
  running.filter((r) => r.user_id === ME.id).forEach((r) => close(r, false));
  const s = {
    id: 'd' + Math.random().toString(36).slice(2), user_id: ME.id, status: 'running', round: 1, rounds: 1, ...fields,
    started_at: new Date().toISOString(), ends_at: new Date(Date.now() + fields.planned_minutes * 60000).toISOString(),
  };
  running.push(s); emit(); return s;
};

export const demoApi = {
  demo: true,
  serverNow: () => Date.now(),
  async getUserId() { return ME.id; },
  onAuth() { return () => {}; },
  async signUp() { return { needsConfirm: false }; },
  async signIn() {},
  async signOut() { alert('Demo-Modus – Logout gibt es erst in der echten App.'); },
  async loadAll() {
    return {
      me: ME, friends: [FRIEND], daily: daily(), running: [...running],
      labels: ['Statistik', 'Biopsychologie', 'Methodenlehre'],
      challenges: challenges.map((c) => ({ ...c, board: c.archived ? [] : board(c) })),
    };
  },
  async startSession({ minutes, label, mode, breakMinutes, rounds, round }) {
    return start({ kind: 'focus', mode, label, planned_minutes: minutes, break_minutes: breakMinutes, rounds: rounds || 1, round: round || 1 });
  },
  async startBreak({ minutes, round, rounds, label }) {
    return start({ kind: 'break', mode: 'pomodoro', label, planned_minutes: minutes, break_minutes: minutes, rounds, round });
  },
  async finishSession(id, cancel) {
    const s = running.find((r) => r.id === id);
    const out = s ? close(s, cancel) : { id, status: 'done' };
    emit(); return out;
  },
  async addFriend() { throw new Error('Im Demo-Modus gibt es nur Mia 🐢'); },
  async removeFriend() {},
  async updateProfile(_uid, fields) { Object.assign(ME, fields); emit(); },
  async createChallenge({ title, type, targetHours, reward, weeks, members }) {
    const c = { id: 'c' + Date.now(), created_by: ME.id, title, type, target_hours: targetHours, reward, weeks,
      starts_at: type === 'weekly' ? mondayOf(today) + 'T00:00:00+01:00' : new Date().toISOString(),
      winner_id: null, archived: false, members: [ME.id, ...members] };
    challenges.unshift(c); emit(); return c;
  },
  async archiveChallenge(id) { const c = challenges.find((x) => x.id === id); if (c) c.archived = true; emit(); },
  async savePush() {},
  subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb); },
};
