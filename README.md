# AHHHHH (Repo: lernduell)

Lern-Challenges für zwei (oder mehr): Timer & Pomodoro, Wettrennen („wer zuerst X Stunden“) und Wochenziele, Statistiken nebeneinander, XP & Level, Push-Nachricht am Session-Ende.

**Stack:** Vite + React (PWA) · Supabase (Auth, Postgres, Realtime, pg_cron) · Vercel (Hosting + `/api/tick` für Push)

## Anti-Cheat
Start- und Endzeit setzt der Datenbank-Server (`now()`), nicht das Handy. Sessions starten/enden nur über Datenbankfunktionen, die Tabellen sind für direkte Schreibzugriffe gesperrt (Row Level Security).

## Setup
1. **Supabase → SQL Editor:** `supabase/schema.sql` komplett ausführen.
2. **Supabase → Authentication → Sign In / Providers → Email:** „Confirm email“ ausschalten (sonst muss jede erst eine Mail bestätigen).
3. **Vercel:** Repo importieren (Framework: Vite). Umgebungsvariablen:
   - `SUPABASE_SERVICE_ROLE_KEY` – Supabase → Project Settings → API Keys → *secret / service_role*
   - `VAPID_PRIVATE_KEY` – privater Push-Schlüssel
4. **Supabase → SQL Editor:** `supabase/cron.sql` mit der echten Vercel-URL ausführen.
5. Auf dem iPhone in Safari öffnen → Teilen → „Zum Home-Bildschirm“ → von dort öffnen → Benachrichtigungen aktivieren.

Öffentliche Werte (Supabase-URL, publishable Key, VAPID Public Key) stehen in `shared/config.js`.
Demo mit Beispieldaten: `/?demo` an die URL hängen.
