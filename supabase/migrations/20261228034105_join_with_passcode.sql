-- Members add themselves: sign in with Google, enter the league passcode once, choose a name.

create table public.join_code (
  id int primary key default 1 check (id = 1),
  code text check (length(trim(code)) >= 6)   -- null means joining is closed
);
insert into public.join_code(code) values (null);
create table public.join_failures (user_id uuid not null, at timestamptz not null default now());
create index on public.join_failures(user_id, at);

alter table public.join_code enable row level security;
alter table public.join_failures enable row level security;
revoke all on public.join_code, public.join_failures from anon, authenticated;
grant select, update on public.join_code to authenticated;
create policy admin_all on public.join_code for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create function public.my_google_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(identity_data->>'email') from auth.identities
  where user_id = auth.uid() and provider = 'google' limit 1
$$;

-- Returns what is wrong, or null. It returns rather than raises, so that failures stay recorded.
create function public.join_problem(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare want text;
begin
  if public.my_google_email() is null then return 'Sign in with Google first.'; end if;
  if public.my_member_id() is not null then return 'You have already joined.'; end if;
  if exists (select 1 from public.member_private where email = public.my_google_email())
    then return 'Your membership is turned off. Ask the commissioner.'; end if;
  if (select count(*) from public.join_failures
      where user_id = auth.uid() and at > now() - interval '1 hour') >= 8
    then return 'Too many tries. Wait an hour, or ask the commissioner.'; end if;
  select code into want from public.join_code;
  if want is null then return 'Joining is closed. Ask the commissioner.'; end if;
  if lower(trim(coalesce(p_code, ''))) <> lower(trim(want)) then
    insert into public.join_failures(user_id) values (auth.uid());
    return 'That passcode is not right.';
  end if;
  return null;
end $$;

-- Names nobody has claimed. Commissioner rows are left out, so nobody can claim their powers.
create function public.join_names(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare problem text := public.join_problem(p_code);
begin
  if problem is not null then return jsonb_build_object('error', problem); end if;
  return jsonb_build_object('names', coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name) order by m.name)
    from public.members m join public.member_private p on p.member_id = m.id
    where m.active and p.email is null and not p.is_admin), '[]'));
end $$;

-- Claim a name on the roster, or pass a new name to be added.
create function public.join_league(p_code text, p_member int, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare problem text := public.join_problem(p_code); mine int := p_member; clean text := trim(coalesce(p_name, ''));
begin
  if problem is not null then return jsonb_build_object('error', problem); end if;
  if mine is null then
    if length(clean) not between 2 and 30 then
      return jsonb_build_object('error', 'Enter a name of 2 to 30 letters.'); end if;
    if exists (select 1 from public.members where lower(name) = lower(clean)) then
      return jsonb_build_object('error', 'That name is taken. Add a last initial.'); end if;
    insert into public.members(name) values (clean) returning id into mine;
    insert into public.member_private(member_id) values (mine);
  end if;
  update public.member_private p set email = public.my_google_email()
    from public.members m
    where p.member_id = mine and m.id = mine and m.active and p.email is null and not p.is_admin;
  if not found then
    return jsonb_build_object('error', 'Someone has already claimed that name. Ask the commissioner.'); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.my_google_email(), public.join_problem(text), public.join_names(text),
  public.join_league(text,int,text) from public, anon, authenticated;
grant execute on function public.join_names(text), public.join_league(text,int,text) to authenticated;
