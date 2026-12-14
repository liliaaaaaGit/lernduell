import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../shared/config.js';
import { berlinDay, addDays } from './time.js';
import { demoApi } from './demo.js';

export const isDemo = !SUPABASE_URL || new URLSearchParams(location.search).has('demo');

const sb = isDemo ? null : createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

const MESSAGES = [
  [/invalid login credentials/i, 'E-Mail oder Passwort stimmt nicht.'],
  [/already registered/i, 'Diese E-Mail ist schon registriert – log dich ein.'],
  [/at least 6 characters/i, 'Das Passwort braucht mindestens 6 Zeichen.'],
  [/email not confirmed/i, 'Bitte bestätige erst die Mail, die dir Supabase geschickt hat.'],
  [/rate limit/i, 'Zu viele Versuche – warte kurz.'],
  [/failed to fetch|network/i, 'Keine Verbindung. Bist du online?'],
];
const nice = (msg = '') => (MESSAGES.find(([re]) => re.test(msg))?.[1]) || msg;
const unwrap = ({ data, error }) => { if (error) throw new Error(nice(error.message)); return data; };

let serverOffset = Number(localStorage.getItem('ld_offset') || 0);
const learnOffset = (serverIso, sentAt) => {
  const now = Date.now();
  const mid = (sentAt + now) / 2;
  serverOffset = new Date(serverIso).getTime() - mid;
  if (Math.abs(serverOffset) < 6 * 3600 * 1000) localStorage.setItem('ld_offset', String(serverOffset));
  else serverOffset = 0;
};

const realApi = {
  serverNow: () => Date.now() + serverOffset,

  async getUserId() {
    const { data } = await sb.auth.getSession();
    return data.session?.user.id ?? null;
  },
  onAuth(cb) {
    const { data } = sb.auth.onAuthStateChange((_e, s) => cb(s?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  },
  async signUp(name, email, password) {
    const data = unwrap(await sb.auth.signUp({ email, password, options: { data: { name } } }));
    return { needsConfirm: !data.session };
  },
  async signIn(email, password) { unwrap(await sb.auth.signInWithPassword({ email, password })); },
  async signOut() { await sb.auth.signOut(); },

  async loadAll(uid) {
    const since = addDays(berlinDay(), -400);
    const [profiles, daily, running, labels, challenges] = await Promise.all([
      sb.from('profiles').select('*').then(unwrap),
      sb.from('daily_focus').select('*').gte('day', since).limit(5000).then(unwrap),
      sb.from('sessions').select('*').eq('status', 'running').then(unwrap),
      sb.from('sessions').select('label').eq('user_id', uid).not('label', 'is', null)
        .order('started_at', { ascending: false }).limit(40).then(unwrap),
      sb.from('challenges').select('*, challenge_members(user_id)').order('created_at', { ascending: false }).then(unwrap),
    ]);
    const boards = await Promise.all(challenges.map((c) =>
      c.archived ? Promise.resolve([]) : sb.rpc('challenge_board', { p_id: c.id }).then(unwrap)));
    return {
      me: profiles.find((p) => p.id === uid) || null,
      friends: profiles.filter((p) => p.id !== uid).sort((a, b) => a.name.localeCompare(b.name)),
      daily,
      running,
      labels: [...new Set(labels.map((l) => l.label))].slice(0, 6),
      challenges: challenges.map((c, i) => ({
        ...c,
        members: c.challenge_members.map((m) => m.user_id),
        board: boards[i],
      })),
    };
  },

  async startSession({ minutes, label, mode, breakMinutes, rounds, round }) {
    const sent = Date.now();
    const s = unwrap(await sb.rpc('start_session', {
      p_minutes: minutes, p_label: label || null, p_mode: mode,
      p_break_minutes: breakMinutes ?? null, p_rounds: rounds ?? 1, p_round: round ?? 1,
    }));
    learnOffset(s.started_at, sent);
    return s;
  },
  async startBreak({ minutes, round, rounds, label }) {
    const sent = Date.now();
    const s = unwrap(await sb.rpc('start_break', { p_minutes: minutes, p_round: round, p_rounds: rounds, p_label: label || null }));
    learnOffset(s.started_at, sent);
    return s;
  },
  async finishSession(id, cancel = false) {
    return unwrap(await sb.rpc('finish_session', { p_id: id, p_cancel: cancel }));
  },

  async addFriend(code) { return unwrap(await sb.rpc('add_friend', { p_code: code })); },
  async removeFriend(id) { unwrap(await sb.rpc('remove_friend', { p_friend: id })); },
  async updateProfile(uid, fields) { unwrap(await sb.from('profiles').update(fields).eq('id', uid)); },

  async createChallenge({ title, type, targetHours, reward, weeks, members }) {
    return unwrap(await sb.rpc('create_challenge', {
      p_title: title, p_type: type, p_target_hours: targetHours,
      p_reward: reward || null, p_weeks: weeks || null, p_members: members,
    }));
  },
  async archiveChallenge(id) { unwrap(await sb.rpc('archive_challenge', { p_id: id })); },

  async savePush(sub) {
    const j = sub.toJSON();
    unwrap(await sb.rpc('save_push_subscription', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth }));
  },

  subscribe(cb) {
    const ch = sb.channel('lernduell')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sessions' }, cb)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'challenges' }, cb)
      .subscribe();
    return () => sb.removeChannel(ch);
  },
};

export const api = isDemo ? demoApi : realApi;
