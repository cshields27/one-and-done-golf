-- Loads each event's field and tee times by itself. Every 20 minutes the database reads our own /api/live
-- (ESPN, already tidied up) for events that start within six days, until everyone has teed off.

alter table public.events add column auto_field boolean not null default true;

create table public.field_sync (
  week int primary key references public.events(week) on delete cascade,
  checked_at timestamptz not null default now(),
  ok boolean not null,
  message text not null
);
alter table public.field_sync enable row level security;
revoke all on public.field_sync from anon, authenticated;
grant select on public.field_sync to authenticated;
create policy admin_read on public.field_sync for select to authenticated using ((select public.is_admin()));

-- The same matching rule as nameKey() in src/domain/format.ts. Keep them in step.
create function public.name_key(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(normalize(replace(replace(replace(lower(p), 'ø', 'o'), 'æ', 'ae'), 'ł', 'l'), nfd), '[^a-z]', '', 'g')
$$;

-- Applies one leaderboard to a week's field. Returns what happened, for commissioners to read.
create function public.apply_field(p_week int, p_rows jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.events; n int; have int; timed int; started boolean; first_tee timestamptz;
begin
  select * into e from public.events where week = p_week for update;
  if not found or e.final then return 'This week is closed.'; end if;

  drop table if exists pg_temp.board;
  create temp table board on commit drop as
    select distinct on (k) k, name, tee from (
      select public.name_key(r->>'name') k, trim(r->>'name') name, (r->>'tee_time')::timestamptz tee
      from jsonb_array_elements(p_rows) r where r->>'status' is distinct from 'wd') x
    where k <> '' order by k, tee nulls last;
  select count(*) into n from pg_temp.board;
  select count(*) into have from public.event_field where week = p_week;
  if n < 20 then return 'ESPN has not posted the field yet.'; end if;
  if n < have / 2 then return format('ESPN listed only %s golfers, so the field was left alone.', n); end if;

  -- Ignore placeholder times: ones on the wrong days, or the same few for everybody.
  update pg_temp.board set tee = null
    where tee < e.starts_on - interval '1 day' or tee > e.starts_on + interval '3 days';
  select count(distinct tee) into timed from pg_temp.board;
  if timed < 5 then update pg_temp.board set tee = null; end if;

  insert into public.golfers(name)
    select b.name from pg_temp.board b
    where not exists (select 1 from public.golfers g where public.name_key(g.name) = b.k);
  alter table pg_temp.board add column id int;
  update pg_temp.board b set id = (select min(g.id) from public.golfers g where public.name_key(g.name) = b.k);

  select exists (select 1 from public.event_field where week = p_week and tee_time <= now()) into started;
  if not started then
    delete from public.event_field f where f.week = p_week
      and not exists (select 1 from pg_temp.board b where b.id = f.golfer_id);
  end if;
  -- Once a golfer has teed off his time is fixed, so a locked pick can never unlock. After the first tee time
  -- nobody is removed either: a late withdrawal keeps his slot, and the member can switch until then.
  insert into public.event_field as f (week, golfer_id, tee_time)
    select p_week, id, tee from pg_temp.board
    on conflict (week, golfer_id) do update set tee_time = coalesce(excluded.tee_time, f.tee_time)
    where f.tee_time is null or f.tee_time > now();

  select count(tee_time), min(tee_time) into timed, first_tee from public.event_field where week = p_week;
  if not started and first_tee is not null then
    update public.events set deadline = first_tee where week = p_week and deadline is distinct from first_tee;
  end if;
  return format('%s golfers, %s with tee times.', (select count(*) from public.event_field where week = p_week), timed);
end $$;

create function public.sync_fields() returns void
language plpgsql security definer set search_path = '' as $$
declare e record; got record; body jsonb; said text; good boolean;
begin
  for e in select week, espn_id from public.events
           where auto_field and not final and espn_id is not null
             and now() between starts_on - interval '6 days' and starts_on + interval '2 days'
             and not public.week_closed(week)
           union
           -- A placeholder deadline can pass before the real tee times arrive.
           select ev.week, ev.espn_id from public.events ev
           where ev.auto_field and not ev.final and ev.espn_id is not null
             and now() between ev.starts_on - interval '6 days' and ev.starts_on + interval '2 days'
             and not exists (select 1 from public.event_field f where f.week = ev.week and f.tee_time is not null)
  loop
    begin
      perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MSEC', '15000');
      select status, content into got
        from extensions.http_get('https://pgagolfleague.vercel.app/api/live?event=' || e.espn_id);
      if got.status <> 200 then raise exception 'The score service answered %.', got.status; end if;
      body := got.content::jsonb;
      said := public.apply_field(e.week, body->'rows');
      good := true;
    exception when others then
      said := left(sqlerrm, 200);
      good := false;
    end;
    insert into public.field_sync(week, checked_at, ok, message) values (e.week, now(), good, said)
      on conflict (week) do update set checked_at = excluded.checked_at, ok = excluded.ok, message = excluded.message;
  end loop;
end $$;

revoke execute on function public.name_key(text), public.apply_field(int,jsonb), public.sync_fields()
  from public, anon, authenticated;

-- The timer. Skipped in tests, where these extensions do not exist.
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'http') then
    create extension if not exists http with schema extensions;
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('sync-fields', '*/20 * * * *', 'select public.sync_fields()');
  end if;
end $$;
