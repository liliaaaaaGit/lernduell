// Wird von Supabase (pg_cron) alle 20 Sekunden aufgerufen:
// schließt abgelaufene Sessions ab und schickt die Push-Nachricht.
// Benötigte Vercel-Umgebungsvariablen: SUPABASE_SERVICE_ROLE_KEY, VAPID_PRIVATE_KEY
import * as webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, VAPID_PUBLIC_KEY } from '../shared/config.js';

const message = (s) => {
  const what = s.label ? ` · ${s.label}` : '';
  if (s.kind === 'break') {
    return { title: 'Pause vorbei ⏰', body: `Runde ${s.round + 1} von ${s.rounds} wartet auf dich.`, tag: 'session' };
  }
  if (s.next_break) {
    return { title: `Runde ${s.round}/${s.rounds} geschafft 🎉`, body: `${s.minutes} Min${what}. Jetzt ${s.break_minutes} Min Pause.`, tag: 'session' };
  }
  return { title: 'Session geschafft 🎉', body: `${s.minutes} Min${what} – stark. +${s.minutes + 10} XP`, tag: 'session' };
};

export default async function handler(req, res) {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY;
  if (!serviceKey || !vapidPrivate) return res.status(500).json({ error: 'Umgebungsvariablen fehlen' });

  webpush.setVapidDetails('mailto:lernduell@example.com', VAPID_PUBLIC_KEY, vapidPrivate);
  const sb = createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false } });

  const { data: due, error } = await sb.rpc('complete_due_sessions');
  if (error) return res.status(500).json({ error: error.message });
  if (!due?.length) return res.status(200).json({ done: 0 });

  const userIds = [...new Set(due.map((d) => d.user_id))];
  const { data: subs } = await sb.from('push_subscriptions').select('*').in('user_id', userIds);

  let sent = 0;
  const dead = [];
  await Promise.all(due.flatMap((s) => (subs || []).filter((x) => x.user_id === s.user_id).map(async (sub) => {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(message(s)),
        { TTL: 3600, urgency: 'high' },
      );
      sent += 1;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) dead.push(sub.endpoint);
    }
  })));
  if (dead.length) await sb.from('push_subscriptions').delete().in('endpoint', dead);

  return res.status(200).json({ done: due.length, sent });
}
