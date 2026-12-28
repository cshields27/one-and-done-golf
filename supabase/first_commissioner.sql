-- Change BOTH values, then run. The name must match the roster exactly.
-- Everyone else's email is added on the site: Commissioner > Roster.
update public.member_private
set email = lower('your.name@gmail.com'), is_admin = true
where member_id = (select id from public.members where name = 'YOUR ROSTER NAME')
returning member_id, email, is_admin;   -- should return exactly one row
