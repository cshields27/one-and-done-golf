-- One-and-Done league: tables, rules and access control. See docs/claude-guide.md before changing anything here.

create table public.members (
  id int generated always as identity primary key,
  name text not null unique,
  active boolean not null default true
);
-- Emails, payments and the commissioner flag stay out of the table members can read.
create table public.member_private (
  member_id int primary key references public.members(id) on delete cascade,
  email text unique check (email = lower(trim(email))),
  is_admin boolean not null default false,
  paid boolean not null default false,
  notes text not null default ''
);
create table public.events (
  week int primary key check (week > 0),
  name text not null,
  deadline timestamptz,
  is_major boolean not null default false,
  has_cut boolean not null default true,
  pot numeric(10,2) not null default 0 check (pot >= 0),
  cut_line int,
  final boolean not null default false,
  starts_on date,
  espn_id text
);
create table public.golfers (
  id int generated always as identity primary key,
  name text not null unique,
  active boolean not null default true
);
create table public.event_field (
  week int references public.events(week) on delete cascade,
  golfer_id int references public.golfers(id) on delete cascade,
  tee_time timestamptz,
  primary key (week, golfer_id)
);
create table public.picks (
  member_id int references public.members(id),
  week int references public.events(week),
  golfer_id int not null references public.golfers(id),
  updated_at timestamptz not null default now(),
  primary key (member_id, week),
  constraint one_and_done unique (member_id, golfer_id)
);
create table public.pick_log (
  id bigint generated always as identity primary key,
  member_id int not null, week int not null,
  old_golfer int, new_golfer int,
  changed_by int, changed_at timestamptz not null default now()
);
create table public.results (
  week int references public.events(week),
  golfer_id int references public.golfers(id),
  score int not null check (score between -60 and 80),
  status text not null default 'made' check (status in ('made','cut','wd')),
  winner boolean not null default false,
  primary key (week, golfer_id)
);
create unique index one_winner on public.results(week) where winner;
create table public.adjustments (
  id int generated always as identity primary key,
  member_id int not null references public.members(id),
  week int not null references public.events(week),
  strokes int not null,
  reason text not null
);
create table public.settings (
  id int primary key default 1 check (id = 1),
  league_name text not null default 'One and Done',
  season int not null,
  entry_fee numeric(10,2) not null default 200,
  winner_bonus int not null default -5,
  major_multiplier int not null default 2,
  missed_pick int not null default 2,
  double_missed_in_majors boolean not null default false,
  tiebreak_wins boolean not null default true,
  lock_at_tee_time boolean not null default true,
  regular_pot numeric(10,2) not null default 50,
  target_members int not null default 25
);
create table public.season_payouts (
  place int primary key check (place > 0),
  amount numeric(10,2) not null check (amount >= 0)
);

create table public.records (
  id int generated always as identity primary key,
  title text not null,
  holder text not null default '',
  detail text not null default '',
  season text not null default ''
);

-- Who is calling. Only a Google-verified email that is on the roster counts.
create function public.my_member_id() returns int
language sql stable security definer set search_path = '' as $$
  select p.member_id
  from auth.identities i
  join public.member_private p on p.email = lower(i.identity_data->>'email')
  join public.members m on m.id = p.member_id and m.active
  where i.user_id = auth.uid() and i.provider = 'google'
  limit 1
$$;
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.member_private
                   where member_id = public.my_member_id()), false)
$$;
create function public.revealed(w int) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events
                 where week = w and (final or deadline <= now()))
$$;

-- When a pick of this golfer stops being changeable: his own tee time if we have it,
-- otherwise the event deadline (the first tee time).
create function public.pick_lock(p_week int, p_golfer int) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case when s.lock_at_tee_time then coalesce(f.tee_time, e.deadline) else e.deadline end
  from public.events e cross join public.settings s
  left join public.event_field f on f.week = e.week and f.golfer_id = p_golfer
  where e.week = p_week
$$;

create function public.submit_pick(p_week int, p_golfer int) returns void
language plpgsql security definer set search_path = '' as $$
declare me int := public.my_member_id(); e public.events; used int; cur int;
begin
  if me is null then raise exception 'Your email is not on the roster.'; end if;
  select * into e from public.events where week = p_week;
  if not found then raise exception 'No such week.'; end if;
  if e.deadline is null then raise exception 'Picks are not open for this event yet.'; end if;
  if e.final then raise exception 'This week is closed.'; end if;
  select golfer_id into cur from public.picks where member_id = me and week = p_week;
  if cur is not null and now() >= public.pick_lock(p_week, cur)
    then raise exception 'Your golfer has already teed off, so your pick is locked.'; end if;
  if not exists (select 1 from public.golfers where id = p_golfer and active)
    then raise exception 'That golfer is not available.'; end if;
  if exists (select 1 from public.event_field where week = p_week)
     and not exists (select 1 from public.event_field where week = p_week and golfer_id = p_golfer)
    then raise exception 'That golfer is not in this field.'; end if;
  if now() >= public.pick_lock(p_week, p_golfer)
    then raise exception 'That golfer has already teed off.'; end if;
  select week into used from public.picks
    where member_id = me and golfer_id = p_golfer and week <> p_week;
  if found then raise exception 'You already used that golfer in week %.', used; end if;
  insert into public.picks(member_id, week, golfer_id) values (me, p_week, p_golfer)
  on conflict (member_id, week) do update set golfer_id = excluded.golfer_id, updated_at = now();
end $$;

create function public.clear_pick(p_week int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.picks p where p.member_id = public.my_member_id() and p.week = p_week
    and now() < public.pick_lock(p.week, p.golfer_id)
    and not (select final from public.events where week = p_week);
  if not found then raise exception 'That pick is locked.'; end if;
end $$;

-- Commissioner override, for withdrawals and texted-in picks. Reuse is still blocked.
create function public.admin_set_pick(p_member int, p_week int, p_golfer int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Commissioners only.'; end if;
  if p_golfer is null then
    delete from public.picks where member_id = p_member and week = p_week;
  else
    insert into public.picks(member_id, week, golfer_id) values (p_member, p_week, p_golfer)
    on conflict (member_id, week) do update set golfer_id = excluded.golfer_id, updated_at = now();
  end if;
exception when unique_violation then
  raise exception 'That member has already used that golfer.';
end $$;

-- Replace a week's field and tee times together. The first tee time becomes the deadline.
create function public.set_field(p_week int, p_rows jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Commissioners only.'; end if;
  if jsonb_array_length(p_rows) = 0 then raise exception 'The field is empty.'; end if;
  delete from public.event_field where week = p_week;
  insert into public.event_field(week, golfer_id, tee_time)
    select p_week, (r->>'golfer_id')::int, (r->>'tee_time')::timestamptz from jsonb_array_elements(p_rows) r;
  update public.events set deadline = coalesce(
    (select min(tee_time) from public.event_field where week = p_week), deadline) where week = p_week;
end $$;

-- Who has picked, without saying whom, so even the commissioner cannot peek in the app.
create function public.pick_status(p_week int) returns table(member_id int, picked boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Commissioners only.'; end if;
  return query select m.id, exists (select 1 from public.picks p
    where p.member_id = m.id and p.week = p_week) from public.members m where m.active;
end $$;

create function public.log_pick() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.pick_log(member_id, week, old_golfer, new_golfer, changed_by)
  values (coalesce(new.member_id, old.member_id), coalesce(new.week, old.week),
          case when tg_op <> 'INSERT' then old.golfer_id end,
          case when tg_op <> 'DELETE' then new.golfer_id end, public.my_member_id());
  return null;
end $$;
create trigger picks_log after insert or update or delete on public.picks
  for each row execute function public.log_pick();

-- A week cannot be made final until its scoring can be worked out for everyone.
create function public.check_final() returns trigger
language plpgsql security definer set search_path = '' as $$
declare missing text;
begin
  if new.final and not old.final then
    if new.deadline is null or new.deadline > now() then
      raise exception 'The pick deadline has not passed.'; end if;
    if new.has_cut and new.cut_line is null then
      raise exception 'Enter the cut line, or mark the event as having no cut.'; end if;
    select string_agg(distinct g.name, ', ') into missing
      from public.picks p join public.golfers g on g.id = p.golfer_id
      left join public.results r on r.week = p.week and r.golfer_id = p.golfer_id
      where p.week = new.week and r.week is null;
    if missing is not null then raise exception 'Scores missing for: %', missing; end if;
  end if;
  return new;
end $$;
create trigger events_final before update on public.events
  for each row execute function public.check_final();

-- Access rules
do $$ declare t text; begin
  foreach t in array array['members','member_private','events','golfers','event_field','picks',
                           'pick_log','results','adjustments','settings','season_payouts','records'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  foreach t in array array['members','events','golfers','event_field','results','adjustments',
                           'settings','season_payouts','records'] loop
    execute format('create policy member_read on public.%I for select to authenticated
                    using ((select public.my_member_id()) is not null)', t);
  end loop;
  foreach t in array array['members','member_private','events','golfers','event_field','results',
                           'adjustments','settings','season_payouts','records'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy admin_all on public.%I for all to authenticated
                    using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end $$;
create policy own_row on public.member_private for select to authenticated
  using (member_id = (select public.my_member_id()));
create policy own_or_revealed on public.picks for select to authenticated
  using (member_id = (select public.my_member_id())
         or ((select public.my_member_id()) is not null and public.revealed(week)));
create policy own_or_revealed on public.pick_log for select to authenticated
  using (member_id = (select public.my_member_id())
         or ((select public.is_admin()) and public.revealed(week)));

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.my_member_id(), public.is_admin(), public.revealed(int),
  public.submit_pick(int,int), public.clear_pick(int), public.admin_set_pick(int,int,int),
  public.pick_status(int),
  public.pick_lock(int,int), public.set_field(int,jsonb) to authenticated;
