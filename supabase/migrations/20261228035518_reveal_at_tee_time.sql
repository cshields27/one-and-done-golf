-- Each pick is revealed when that golfer tees off, not all at once at the first tee time.

-- True once this golfer's pick can no longer change.
create function public.pick_revealed(p_week int, p_golfer int) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select final from public.events where week = p_week), false)
      or coalesce(public.pick_lock(p_week, p_golfer) <= now(), false)
$$;
-- True once nobody in the field is still to tee off.
create function public.week_closed(p_week int) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events e where e.week = p_week and (e.final or (e.deadline <= now()
    and not exists (select 1 from public.event_field f
                    where f.week = p_week and public.pick_lock(p_week, f.golfer_id) > now()))))
$$;

drop policy own_or_revealed on public.picks;
create policy own_or_revealed on public.picks for select to authenticated
  using (member_id = (select public.my_member_id())
         or ((select public.my_member_id()) is not null and public.pick_revealed(week, golfer_id)));
drop policy own_or_revealed on public.pick_log;
create policy own_or_closed on public.pick_log for select to authenticated
  using (member_id = (select public.my_member_id())
         or ((select public.is_admin()) and public.week_closed(week)));
drop function public.revealed(int);

revoke execute on function public.pick_revealed(int,int), public.week_closed(int) from public, anon, authenticated;
grant execute on function public.pick_revealed(int,int), public.week_closed(int) to authenticated;
