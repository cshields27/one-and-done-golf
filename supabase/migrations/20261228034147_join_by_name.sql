-- Joining is one step: type a name and the passcode. There is no roster to choose from.
drop function public.join_league(text,int,text);
drop function public.join_names(text);

create function public.join_league(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare problem text := public.join_problem(p_code); mine int;
  clean text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if problem is not null then return jsonb_build_object('error', problem); end if;
  if length(clean) not between 2 and 30 then
    return jsonb_build_object('error', 'Enter a name of 2 to 30 letters.'); end if;
  select id into mine from public.members where lower(name) = lower(clean);
  if mine is null then
    insert into public.members(name) values (clean) returning id into mine;
    insert into public.member_private(member_id) values (mine);
  end if;
  -- A name the commissioner added ahead of time can be claimed once. Commissioner rows never can.
  update public.member_private p set email = public.my_google_email()
    from public.members m
    where p.member_id = mine and m.id = mine and m.active and p.email is null and not p.is_admin;
  if not found then
    return jsonb_build_object('error', 'That name is taken. Try adding a last initial.'); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.join_league(text,text) from public, anon, authenticated;
grant execute on function public.join_league(text,text) to authenticated;
