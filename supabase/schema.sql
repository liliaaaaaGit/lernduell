-- =============================================================
-- Lernduell – Datenbank-Setup
-- Einmal komplett im Supabase SQL Editor ausführen.
-- =============================================================

-- ---------- Profile ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  name        text not null,
  emoji       text not null default '📚',
  friend_code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  created_at  timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1)));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Freundschaften ----------
create table if not exists public.friendships (
  user_a     uuid not null references public.profiles on delete cascade,
  user_b     uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select a = b or exists (
    select 1 from public.friendships
    where user_a = least(a, b) and user_b = greatest(a, b)
  );
$$;

-- ---------- Lern-Sessions ----------
-- Start- und Endzeit setzt immer der Server (now()) -> Lernzeit lässt sich nicht faken.
create table if not exists public.sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles on delete cascade,
  kind             text not null default 'focus' check (kind in ('focus', 'break')),
  mode             text not null default 'timer' check (mode in ('timer', 'pomodoro')),
  label            text,
  planned_minutes  int  not null check (planned_minutes between 1 and 240),
  break_minutes    int,
  round            int  not null default 1,
  rounds           int  not null default 1,
  started_at       timestamptz not null default now(),
  ends_at          timestamptz not null,
  ended_at         timestamptz,
  duration_seconds int,
  status           text not null default 'running' check (status in ('running', 'done', 'stopped', 'cancelled')),
  notified         boolean not null default false
);
create index if not exists sessions_user_started on public.sessions (user_id, started_at);
create index if not exists sessions_running on public.sessions (ends_at) where status = 'running';

-- Gezählte Sekunden einer Session (laufende zählen live mit)
create or replace function public.counted_seconds(p_status text, p_started timestamptz, p_ends timestamptz, p_duration int)
returns int language sql stable as $$
  select case p_status
    when 'cancelled' then 0
    when 'running'   then greatest(0, extract(epoch from least(now(), p_ends) - p_started))::int
    else coalesce(p_duration, 0)
  end;
$$;

-- ---------- Challenges ----------
create table if not exists public.challenges (
  id           uuid primary key default gen_random_uuid(),
  created_by   uuid not null references public.profiles on delete cascade,
  title        text not null,
  type         text not null check (type in ('race', 'weekly')),
  target_hours numeric not null check (target_hours > 0 and target_hours <= 500),
  reward       text,
  weeks        int check (weeks is null or weeks between 1 and 52),
  starts_at    timestamptz not null default now(),
  winner_id    uuid references public.profiles on delete set null,
  finished_at  timestamptz,
  archived     boolean not null default false,
  created_at   timestamptz not null default now()
);

create table if not exists public.challenge_members (
  challenge_id uuid not null references public.challenges on delete cascade,
  user_id      uuid not null references public.profiles on delete cascade,
  primary key (challenge_id, user_id)
);

create or replace function public.is_member(p_challenge uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.challenge_members where challenge_id = p_challenge and user_id = auth.uid());
$$;

-- ---------- Push-Abos ----------
create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null references public.profiles on delete cascade,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);

-- =============================================================
-- Row Level Security: jede sieht sich selbst + ihre Freundinnen
-- Schreiben läuft nur über die Funktionen unten.
-- =============================================================
alter table public.profiles           enable row level security;
alter table public.friendships        enable row level security;
alter table public.sessions           enable row level security;
alter table public.challenges         enable row level security;
alter table public.challenge_members  enable row level security;
alter table public.push_subscriptions enable row level security;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated
  using (public.are_friends(auth.uid(), id));

drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "friendships read" on public.friendships;
create policy "friendships read" on public.friendships for select to authenticated
  using (auth.uid() in (user_a, user_b));

drop policy if exists "sessions read" on public.sessions;
create policy "sessions read" on public.sessions for select to authenticated
  using (public.are_friends(auth.uid(), user_id));

drop policy if exists "challenges read" on public.challenges;
create policy "challenges read" on public.challenges for select to authenticated
  using (public.is_member(id));

drop policy if exists "members read" on public.challenge_members;
create policy "members read" on public.challenge_members for select to authenticated
  using (public.is_member(challenge_id));

-- Profil: nur Name und Emoji dürfen geändert werden
revoke update on public.profiles from authenticated, anon;
grant update (name, emoji) on public.profiles to authenticated;

-- ---------- Tagesstatistik ----------
create or replace view public.daily_focus with (security_invoker = on) as
select
  user_id,
  (started_at at time zone 'Europe/Berlin')::date as day,
  sum(public.counted_seconds(status, started_at, ends_at, duration_seconds))::int as seconds,
  (count(*) filter (where status = 'done'))::int as sessions_done,
  count(*)::int as sessions
from public.sessions
where kind = 'focus' and status <> 'cancelled'
group by 1, 2;

-- =============================================================
-- Funktionen
-- =============================================================

-- Race-Challenges prüfen: wer zuerst das Ziel erreicht, gewinnt
create or replace function public._check_races(p_uid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  c record;
  secs int;
begin
  for c in
    select ch.id, ch.starts_at, ch.target_hours
    from public.challenges ch
    join public.challenge_members m on m.challenge_id = ch.id
    where m.user_id = p_uid and ch.type = 'race' and ch.winner_id is null and not ch.archived
  loop
    select coalesce(sum(public.counted_seconds(s.status, s.started_at, s.ends_at, s.duration_seconds)), 0)
      into secs
      from public.sessions s
      where s.user_id = p_uid and s.kind = 'focus'
        and s.status in ('done', 'stopped') and s.started_at >= c.starts_at;
    if secs >= c.target_hours * 3600 then
      update public.challenges set winner_id = p_uid, finished_at = now()
      where id = c.id and winner_id is null;
    end if;
  end loop;
end $$;

-- Session beenden (intern)
create or replace function public._close_session(p_id uuid, p_cancel boolean)
returns public.sessions language plpgsql security definer set search_path = public as $$
declare
  s public.sessions;
begin
  update public.sessions set
    ended_at         = least(now(), ends_at),
    duration_seconds = case when p_cancel then 0
                            else greatest(0, extract(epoch from least(now(), ends_at) - started_at))::int end,
    status           = case when p_cancel then 'cancelled'
                            when now() >= ends_at then 'done'
                            else 'stopped' end,
    notified         = true
  where id = p_id and status = 'running'
  returning * into s;

  if s.id is not null and s.kind = 'focus' and s.status in ('done', 'stopped') then
    perform public._check_races(s.user_id);
  end if;
  return s;
end $$;

-- Fokus-Session starten
create or replace function public.start_session(
  p_minutes int,
  p_label text default null,
  p_mode text default 'timer',
  p_break_minutes int default null,
  p_rounds int default 1,
  p_round int default 1
) returns public.sessions language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  s public.sessions;
begin
  if uid is null then raise exception 'Nicht eingeloggt'; end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 240 then
    raise exception 'Dauer muss zwischen 1 und 240 Minuten liegen';
  end if;
  if p_mode not in ('timer', 'pomodoro') then raise exception 'Unbekannter Modus'; end if;

  perform public._close_session(id, false) from public.sessions where user_id = uid and status = 'running';

  insert into public.sessions (user_id, kind, mode, label, planned_minutes, ends_at, break_minutes, rounds, round)
  values (uid, 'focus', p_mode, nullif(left(trim(coalesce(p_label, '')), 80), ''), p_minutes,
          now() + make_interval(mins => p_minutes),
          case when p_mode = 'pomodoro' then least(greatest(coalesce(p_break_minutes, 5), 1), 60) end,
          least(greatest(coalesce(p_rounds, 1), 1), 12),
          least(greatest(coalesce(p_round, 1), 1), 12))
  returning * into s;
  return s;
end $$;

-- Pomodoro-Pause starten (zählt nicht als Lernzeit)
create or replace function public.start_break(p_minutes int, p_round int, p_rounds int, p_label text default null)
returns public.sessions language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  s public.sessions;
begin
  if uid is null then raise exception 'Nicht eingeloggt'; end if;
  perform public._close_session(id, false) from public.sessions where user_id = uid and status = 'running';
  insert into public.sessions (user_id, kind, mode, label, planned_minutes, ends_at, break_minutes, rounds, round)
  values (uid, 'break', 'pomodoro', p_label, least(greatest(p_minutes, 1), 60),
          now() + make_interval(mins => least(greatest(p_minutes, 1), 60)),
          least(greatest(p_minutes, 1), 60), least(greatest(p_rounds, 1), 12), least(greatest(p_round, 1), 12))
  returning * into s;
  return s;
end $$;

-- Eigene Session beenden: stoppen (Zeit zählt) oder abbrechen (zählt nicht)
create or replace function public.finish_session(p_id uuid, p_cancel boolean default false)
returns public.sessions language plpgsql security definer set search_path = public as $$
declare
  s public.sessions;
begin
  if not exists (select 1 from public.sessions where id = p_id and user_id = auth.uid()) then
    raise exception 'Session nicht gefunden';
  end if;
  s := public._close_session(p_id, p_cancel);
  if s.id is null then
    select * into s from public.sessions where id = p_id;
  end if;
  return s;
end $$;

-- Freundin per Code hinzufügen
create or replace function public.add_friend(p_code text)
returns public.profiles language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  f public.profiles;
begin
  select * into f from public.profiles where friend_code = upper(trim(p_code));
  if f.id is null then raise exception 'Code nicht gefunden'; end if;
  if f.id = uid then raise exception 'Das ist dein eigener Code'; end if;
  insert into public.friendships (user_a, user_b)
  values (least(uid, f.id), greatest(uid, f.id))
  on conflict do nothing;
  return f;
end $$;

create or replace function public.remove_friend(p_friend uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.friendships
  where user_a = least(auth.uid(), p_friend) and user_b = greatest(auth.uid(), p_friend);
$$;

-- Challenge erstellen
create or replace function public.create_challenge(
  p_title text,
  p_type text,
  p_target_hours numeric,
  p_reward text default null,
  p_weeks int default null,
  p_members uuid[] default '{}'
) returns public.challenges language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  c public.challenges;
  m uuid;
begin
  if uid is null then raise exception 'Nicht eingeloggt'; end if;
  if p_type not in ('race', 'weekly') then raise exception 'Unbekannter Challenge-Typ'; end if;
  foreach m in array coalesce(p_members, '{}') loop
    if not public.are_friends(uid, m) then raise exception 'Nur Freundinnen können eingeladen werden'; end if;
  end loop;

  insert into public.challenges (created_by, title, type, target_hours, reward, weeks, starts_at)
  values (uid, left(trim(p_title), 60), p_type, p_target_hours, nullif(left(trim(coalesce(p_reward, '')), 60), ''),
          case when p_type = 'weekly' then p_weeks end,
          case when p_type = 'weekly'
               then date_trunc('week', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin'
               else now() end)
  returning * into c;

  insert into public.challenge_members (challenge_id, user_id) values (c.id, uid);
  insert into public.challenge_members (challenge_id, user_id)
    select c.id, x from unnest(coalesce(p_members, '{}')) as x where x <> uid
    on conflict do nothing;
  return c;
end $$;

create or replace function public.archive_challenge(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_member(p_id) then raise exception 'Keine Berechtigung'; end if;
  update public.challenges set archived = true where id = p_id;
end $$;

-- Punktestand einer Challenge (live, inkl. laufender Sessions)
create or replace function public.challenge_board(p_id uuid)
returns table (member uuid, total_seconds int, week_seconds int)
language sql stable security definer set search_path = public as $$
  select
    m.user_id,
    coalesce(sum(public.counted_seconds(s.status, s.started_at, s.ends_at, s.duration_seconds))
             filter (where s.started_at >= c.starts_at), 0)::int,
    coalesce(sum(public.counted_seconds(s.status, s.started_at, s.ends_at, s.duration_seconds))
             filter (where s.started_at >= (date_trunc('week', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin')), 0)::int
  from public.challenges c
  join public.challenge_members m on m.challenge_id = c.id
  left join public.sessions s on s.user_id = m.user_id and s.kind = 'focus' and s.status <> 'cancelled'
  where c.id = p_id and public.is_member(p_id)
  group by m.user_id;
$$;

-- Push-Abo speichern
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language sql security definer set search_path = public as $$
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
$$;

-- Fällige Sessions abschließen (ruft nur der Server-Cron auf).
-- Bei Pomodoro startet automatisch die Pause.
create or replace function public.complete_due_sessions()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  due record;
  s public.sessions;
  next_break boolean;
  result jsonb := '[]'::jsonb;
begin
  for due in
    select id from public.sessions
    where status = 'running' and ends_at <= now()
    for update skip locked
  loop
    s := public._close_session(due.id, false);
    continue when s.id is null;
    next_break := false;
    if s.kind = 'focus' and s.mode = 'pomodoro' and coalesce(s.break_minutes, 0) > 0 and s.round < s.rounds then
      insert into public.sessions (user_id, kind, mode, label, planned_minutes, started_at, ends_at, break_minutes, rounds, round)
      values (s.user_id, 'break', 'pomodoro', s.label, s.break_minutes, s.ends_at,
              s.ends_at + make_interval(mins => s.break_minutes), s.break_minutes, s.rounds, s.round);
      next_break := true;
    end if;
    result := result || jsonb_build_object(
      'user_id', s.user_id, 'kind', s.kind, 'mode', s.mode, 'label', s.label,
      'minutes', s.planned_minutes, 'break_minutes', s.break_minutes,
      'round', s.round, 'rounds', s.rounds, 'next_break', next_break);
  end loop;
  return result;
end $$;

-- ---------- Rechte ----------
revoke execute on function public._check_races(uuid)            from public, anon, authenticated;
revoke execute on function public._close_session(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.complete_due_sessions()        from public, anon, authenticated;
grant  execute on function public.complete_due_sessions()        to service_role;
revoke execute on function public.handle_new_user()             from public, anon, authenticated;

revoke execute on function public.start_session(int, text, text, int, int, int)              from anon;
revoke execute on function public.start_break(int, int, int, text)                            from anon;
revoke execute on function public.finish_session(uuid, boolean)                               from anon;
revoke execute on function public.add_friend(text)                                            from anon;
revoke execute on function public.remove_friend(uuid)                                         from anon;
revoke execute on function public.create_challenge(text, text, numeric, text, int, uuid[])    from anon;
revoke execute on function public.archive_challenge(uuid)                                     from anon;
revoke execute on function public.save_push_subscription(text, text, text)                    from anon;

-- ---------- Live-Updates (Freundin startet Session etc.) ----------
do $$
begin
  begin alter publication supabase_realtime add table public.sessions;   exception when others then null; end;
  begin alter publication supabase_realtime add table public.challenges; exception when others then null; end;
end $$;
