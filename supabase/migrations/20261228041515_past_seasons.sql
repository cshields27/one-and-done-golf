-- Finished seasons from before this site. Scores are stored as they were paid out, bonuses and doubling included,
-- so nothing here goes through the current scoring rules. Members are names, not links to today's roster.

create table public.past_standings (
  season int not null check (season between 2000 and 2100),
  member text not null check (member = trim(member) and member <> ''),
  place int not null check (place > 0),
  score int not null,
  winnings numeric(10,2) not null default 0 check (winnings >= 0),
  note text not null default '',
  primary key (season, member)
);
create table public.past_results (
  season int not null check (season between 2000 and 2100),
  week int not null check (week > 0),
  event text not null,
  member text not null check (member = trim(member) and member <> ''),
  golfer text,                                   -- null means no pick
  score int not null,
  winnings numeric(10,2) not null default 0 check (winnings >= 0),
  note text not null default '',
  primary key (season, week, member)
);

do $$ declare t text; begin
  foreach t in array array['past_standings','past_results'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy member_read on public.%I for select to authenticated
                    using ((select public.my_member_id()) is not null)', t);
    execute format('create policy admin_all on public.%I for all to authenticated
                    using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end $$;
