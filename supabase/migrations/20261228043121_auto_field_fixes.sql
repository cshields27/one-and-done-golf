-- The timeout option had the wrong name, so every automatic check failed.
create or replace function public.sync_fields() returns void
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
      perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '15000');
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

-- A misspelling from the original list. ESPN has him as Sami Välimäki.
update public.golfers set name = 'Sami Valimaki' where name = 'Sami Valimacki';
