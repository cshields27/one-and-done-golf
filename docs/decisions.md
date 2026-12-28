# Decisions

**Browser app plus Postgres rules, no backend of our own.** Row security and a few SQL functions enforce
privacy, deadlines and reuse. There is one place to audit, and it is tested against real Postgres in CI.

**Google sign-in only, matched on the Google identity.** Access checks `auth.identities` for a Google login, not
just the email on the session, so an email and password account made with a member's address gets nothing.

**ESPN instead of Slash Golf.** It has tee times, cut score, statuses and live scores with no key or quota.
It is unofficial, so live scores are provisional and a commissioner reviews and finalizes every week.

**Each pick locks, and is revealed, at that golfer's tee time.** Someone with a later golfer can see earlier picks, but
those golfers have already teed off, so there is nothing left to copy. Settings can lock and reveal everything at the
first tee time instead.

**A replaced golfer is released.** When the commissioner swaps a withdrawn golfer, the member can use him later.

**Commissioners cannot see hidden picks in the app.** Whoever owns the Supabase project still can, in its dashboard.
A commissioner can also move a deadline, which reveals picks early.

**Season payouts are fixed; extra buy-ins go to the majors.** Regular pots are $50. At 25 members, majors pay $225.

**Winnings are weekly pots until the season ends.** Season prizes are shown separately as "if the season ended
today", so nobody's total includes money that is not theirs yet.

**The board looks like a TV leaderboard but uses our own colors.** No network or PGA logos.

**Members join by typing a name and the passcode.** There is no fixed roster, and nobody collects emails. A name can be used once,
wrong passcodes are limited to eight an hour per account, and names marked as commissioner cannot be taken.

**The database loads fields on a timer (pg_cron), through our own `/api/live`.** It needs no key and no extra service, and
ESPN's format is handled in one place. It never removes a golfer or changes a tee time that has passed, so a locked pick
cannot unlock, and it ignores short lists and placeholder times. The site address is written into `sync_fields()`: if the
address changes, add a migration.
