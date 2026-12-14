-- =============================================================
-- Lernduell – Push-Timer (NACH dem ersten Vercel-Deploy ausführen)
-- Adresse: lernduell.vercel.app
-- Ruft alle 20 Sekunden /api/tick auf: schließt abgelaufene
-- Sessions ab und verschickt die Push-Nachrichten.
-- =============================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('lernduell-tick') where exists (select 1 from cron.job where jobname = 'lernduell-tick');

select cron.schedule(
  'lernduell-tick',
  '20 seconds',
  $$ select net.http_get(url := 'https://lernduell.vercel.app/api/tick', timeout_milliseconds := 10000); $$
);
