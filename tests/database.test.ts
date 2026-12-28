// Runs the real migrations in an in-process Postgres and checks who can do what.
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const uid = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;
const ADMIN = 1,
  ANN = 2,
  BOB = 3,
  FAKE = 4,
  STRANGER = 5;

/** Runs SQL as a signed-in person, with row security on. */
async function as(who: number, sql: string) {
  await db.exec(`select set_config('test.uid', '${uid(who)}', false); set role authenticated;`);
  try {
    return (await db.query<Record<string, unknown>>(sql)).rows;
  } finally {
    await db.exec('reset role');
  }
}
const golfer = async (name: string) => {
  const [g] = (await db.query<{ id: number }>('select id from golfers where name = $1', [name])).rows;
  if (!g) throw new Error(`No golfer ${name}`);
  return g.id;
};
const deadline = (week: number, offset: string) =>
  db.exec(`update events set deadline = now() + interval '${offset}' where week = ${week}`);
let G: number, H: number;

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create table auth.identities (user_id uuid, provider text, identity_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;`);
  const dir = 'supabase/migrations/';
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(dir + f, 'utf8'));
  await db.exec(`
    update member_private set email = 'admin@x.com', is_admin = true where member_id = 1;
    update member_private set email = 'ann@x.com' where member_id = 2;
    update member_private set email = 'bob@x.com' where member_id = 3;
    insert into auth.identities values
      ('${uid(ADMIN)}', 'google', '{"email":"Admin@x.com"}'), ('${uid(ANN)}', 'google', '{"email":"ann@x.com"}'),
      ('${uid(BOB)}', 'google', '{"email":"bob@x.com"}'), ('${uid(FAKE)}', 'email', '{"email":"admin@x.com"}'),
      ('${uid(STRANGER)}', 'google', '{"email":"who@x.com"}');`);
  G = await golfer('Scottie Scheffler');
  H = await golfer('Rory McIlroy');
});
beforeEach(async () => {
  await db.exec(
    'update events set final = false; delete from picks; delete from results; delete from event_field; update settings set lock_at_tee_time = true;',
  );
  await deadline(1, '1 day');
  await deadline(2, '8 days');
});

it('seeds the 2027 season and money that adds up', async () => {
  const [r] = (
    await db.query(`select (select count(*)::int from members) members, count(*)::int events, count(distinct espn_id)::int ids,
    (sum(pot) + (select sum(amount) from season_payouts))::int money from events`)
  ).rows;
  expect(r).toEqual({ members: 31, events: 31, ids: 31, money: 5000 });
});
it('shows nothing to people off the roster or signed in without Google', async () => {
  for (const who of [STRANGER, FAKE]) {
    expect(await as(who, 'select * from members')).toEqual([]);
    expect(await as(who, 'select is_admin() a')).toEqual([{ a: false }]);
    await expect(as(who, `select submit_pick(1, ${G})`)).rejects.toThrow('not on the roster');
  }
});
it('keeps picks private until the event starts, even from the commissioner', async () => {
  await as(ANN, `select submit_pick(1, ${G})`);
  expect(await as(ANN, 'select golfer_id from picks')).toEqual([{ golfer_id: G }]);
  for (const who of [BOB, ADMIN]) {
    expect(await as(who, 'select * from picks')).toEqual([]);
    expect(await as(who, 'select * from pick_log')).toEqual([]);
  }
  expect(await as(ADMIN, 'select picked from pick_status(1) where member_id = 2')).toEqual([
    { picked: true },
  ]);
  await deadline(1, '-1 minute');
  expect(await as(BOB, 'select golfer_id from picks')).toEqual([{ golfer_id: G }]);
});
it('allows changes but never reuse', async () => {
  await as(ANN, `select submit_pick(1, ${G})`);
  await as(ANN, `select submit_pick(1, ${H})`);
  await as(ANN, `select submit_pick(2, ${G})`);
  await expect(as(ANN, `select submit_pick(1, ${G})`)).rejects.toThrow('already used that golfer in week 2');
  await expect(as(ADMIN, `select admin_set_pick(2, 1, ${G})`)).rejects.toThrow('already used');
});
it('blocks writes that skip the pick function', async () => {
  await expect(as(ANN, `insert into picks values (2, 1, ${G})`)).rejects.toThrow('permission denied');
  await expect(as(ADMIN, `insert into picks values (2, 1, ${G})`)).rejects.toThrow('permission denied');
  expect(
    await as(ANN, "update events set deadline = now() + interval '9 days' where week = 1 returning week"),
  ).toEqual([]);
  expect(
    await as(ANN, 'update member_private set is_admin = true where member_id = 2 returning member_id'),
  ).toEqual([]);
  await expect(as(ANN, `select admin_set_pick(2, 1, ${G})`)).rejects.toThrow('Commissioners only');
  await expect(as(ANN, "select set_field(1, '[]')")).rejects.toThrow('Commissioners only');
});
it('hides emails and payments from other members', async () => {
  expect(await as(ANN, 'select member_id from member_private')).toEqual([{ member_id: 2 }]);
  expect((await as(ADMIN, 'select member_id from member_private')).length).toBe(31);
});
it('locks each pick at that golfer’s tee time', async () => {
  const at = (m: number) => new Date(Date.now() + m * 60000).toISOString();
  await as(
    ADMIN,
    `select set_field(1, '[{"golfer_id":${G},"tee_time":"${at(60)}"},{"golfer_id":${H},"tee_time":"${at(120)}"}]')`,
  );
  const [e] = (
    await db.query<{ ok: boolean }>(
      "select deadline between now() + interval '59 min' and now() + interval '61 min' ok from events where week = 1",
    )
  ).rows;
  expect(e?.ok).toBe(true);
  await as(ANN, `select submit_pick(1, ${G})`);
  await as(BOB, `select submit_pick(1, ${H})`);
  // G tees off; H has not.
  await db.exec(`update event_field set tee_time = now() - interval '1 min' where golfer_id = ${G}`);
  await deadline(1, '-1 minute');
  await expect(as(ANN, `select submit_pick(1, ${H})`)).rejects.toThrow('your pick is locked');
  await expect(as(ANN, 'select clear_pick(1)')).rejects.toThrow('locked');
  await expect(as(BOB, `select submit_pick(1, ${G})`)).rejects.toThrow('already teed off');
  await as(BOB, 'select clear_pick(1)');
  await db.exec('update settings set lock_at_tee_time = false');
  await expect(as(BOB, `select submit_pick(1, ${H})`)).rejects.toThrow('already teed off');
});
it('reveals each pick only when that golfer tees off', async () => {
  const at = (m: number) => new Date(Date.now() + m * 60000).toISOString();
  await as(
    ADMIN,
    `select set_field(1, '[{"golfer_id":${G},"tee_time":"${at(60)}"},{"golfer_id":${H},"tee_time":"${at(120)}"}]')`,
  );
  await as(ANN, `select submit_pick(1, ${G})`);
  await as(BOB, `select submit_pick(1, ${H})`);
  await db.exec(`update event_field set tee_time = now() - interval '1 min' where golfer_id = ${G}`);
  await deadline(1, '-1 minute');
  // G is off, H is not: everyone sees Ann's pick, and only Bob sees his own.
  const seen = (who: number) => as(who, 'select member_id from picks where week = 1 order by member_id');
  expect(await seen(ADMIN)).toEqual([{ member_id: ANN }]);
  expect(await seen(ANN)).toEqual([{ member_id: ANN }]);
  expect(await seen(BOB)).toEqual([{ member_id: ANN }, { member_id: BOB }]);
  expect(await as(ADMIN, 'select * from pick_log where week = 1 and member_id = 3')).toEqual([]);
  await db.exec(`update event_field set tee_time = now() - interval '1 min' where golfer_id = ${H}`);
  expect(await seen(ANN)).toEqual([{ member_id: ANN }, { member_id: BOB }]);
});
it('only accepts golfers in the field once it is loaded', async () => {
  await as(ADMIN, `select set_field(1, '[{"golfer_id":${G}}]')`);
  await expect(as(ANN, `select submit_pick(1, ${H})`)).rejects.toThrow('not in this field');
});
it('will not make a week final until it can be scored', async () => {
  const final = () => as(ADMIN, 'update events set final = true where week = 1 returning week');
  await as(ANN, `select submit_pick(1, ${G})`);
  await expect(final()).rejects.toThrow('has not passed');
  await deadline(1, '-1 minute');
  await expect(final()).rejects.toThrow('cut line');
  await as(ADMIN, 'update events set cut_line = -1 where week = 1');
  await expect(final()).rejects.toThrow('Scottie Scheffler');
  await as(ADMIN, `insert into results values (1, ${G}, -9, 'made', true)`);
  expect(await final()).toEqual([{ week: 1 }]);
});
const join = async (who: number, code: string, name: string) => {
  const [row] = await as(who, `select join_league('${code}', '${name}') r`);
  return (row as { r: { ok?: boolean; error?: string } }).r;
};
it('lets someone join with a name and the passcode, once', async () => {
  expect((await join(STRANGER, 'birdie27', 'Pat')).error).toContain('closed');
  await as(ADMIN, "update join_code set code = 'Birdie27'");
  expect((await join(STRANGER, 'wrong1', 'Pat')).error).toContain('not right');
  expect((await join(FAKE, 'birdie27', 'Pat')).error).toContain('Google');
  expect((await join(STRANGER, 'birdie27', ' ')).error).toContain('2 to 30');
  expect(await join(STRANGER, ' birdie27 ', '  Pat   Q ')).toEqual({ ok: true });
  expect(await as(STRANGER, 'select name, is_admin() a from members where id = my_member_id()')).toEqual([
    { name: 'Pat Q', a: false },
  ]);
  expect((await join(STRANGER, 'birdie27', 'Other')).error).toContain('already joined');
  await db.exec("delete from members where name = 'Pat Q'");
});
it('will not hand over a taken name or a commissioner', async () => {
  const [ann] = (await db.query<{ name: string }>('select name from members where id = 2')).rows;
  expect((await join(STRANGER, 'birdie27', (ann?.name ?? '').toUpperCase())).error).toContain('taken');
  await db.exec(
    "insert into members(name) values ('Future Admin'); insert into member_private(member_id, is_admin) select id, true from members where name = 'Future Admin'",
  );
  expect((await join(STRANGER, 'birdie27', 'future admin')).error).toContain('taken');
  await db.exec("delete from members where name = 'Future Admin'");
});
it('hides the passcode and stops guessing', async () => {
  expect(await as(ANN, 'select * from join_code')).toEqual([]);
  expect(await as(ANN, "update join_code set code = 'mine-now' returning id")).toEqual([]);
  await expect(as(STRANGER, "select join_problem('x')")).rejects.toThrow('permission denied');
  for (let i = 0; i < 8; i++) await as(STRANGER, "select join_league('guess', 'Pat')");
  const [r] = await as(STRANGER, "select join_league('birdie27', 'Pat') r");
  expect((r as { r: { error: string } }).r.error).toContain('Too many tries');
});
it('lets members read past seasons and only commissioners change them', async () => {
  await as(ADMIN, "insert into past_standings(season, member, place, score) values (2026, 'Pat', 1, -200)");
  await as(
    ADMIN,
    "insert into past_results(season, week, event, member, golfer, score) values (2026, 1, 'Open', 'Pat', null, 2)",
  );
  expect(await as(ANN, 'select member, score from past_standings')).toEqual([{ member: 'Pat', score: -200 }]);
  expect(await as(STRANGER, 'select * from past_results')).toEqual([]);
  await expect(
    as(ANN, "insert into past_standings(season, member, place, score) values (2026, 'Ann', 1, -300)"),
  ).rejects.toThrow('row-level security');
  expect(await as(ANN, 'delete from past_results returning member')).toEqual([]);
});
const field = (n: number, tee: (i: number) => string | null, extra: object[] = []) =>
  JSON.stringify([
    ...Array.from({ length: n }, (_, i) => ({
      name: `Player ${'abcdefghijklmnopqrstuvwxyz'[i % 26]}${'abcdefghij'[Math.floor(i / 26)]}`,
      status: 'made',
      tee_time: tee(i),
    })),
    ...extra,
  ]);
const applyField = async (rows: string) =>
  (await db.query<{ m: string }>('select apply_field(1, $1::jsonb) m', [rows])).rows[0]?.m;
const mins = (m: number) => new Date(Date.now() + m * 60000).toISOString();
const tees = async () =>
  (
    await db.query<{ n: number; t: number }>(
      'select count(*)::int n, count(tee_time)::int t from event_field where week = 1',
    )
  ).rows[0];

it('loads a field, matches accents, adds new golfers and skips withdrawals', async () => {
  await db.exec('update events set starts_on = current_date where week = 1');
  const [aberg] = (await db.query<{ id: number }>("select id from golfers where name = 'Ludvig Aberg'")).rows;
  expect(await applyField(field(5, () => null))).toContain('not posted');
  // The field comes out before the tee times. Everyone sharing one time is a placeholder.
  expect(await applyField(field(30, () => mins(60)))).toBe('30 golfers, 0 with tee times.');
  const said = await applyField(
    field(30, (i) => mins(60 + i), [
      { name: 'Ludvig Åberg', status: 'made', tee_time: mins(100) },
      { name: 'Gone Home', status: 'wd', tee_time: mins(100) },
    ]),
  );
  expect(said).toBe('31 golfers, 31 with tee times.');
  expect(
    (await db.query('select 1 from event_field where week = 1 and golfer_id = $1', [aberg?.id])).rows.length,
  ).toBe(1);
  expect((await db.query("select 1 from golfers where name in ('Gone Home', 'Ludvig Åberg')")).rows).toEqual(
    [],
  );
  const [e] = (
    await db.query<{ ok: boolean }>(
      "select deadline between now() + interval '58 min' and now() + interval '61 min' ok from events where week = 1",
    )
  ).rows;
  expect(e?.ok).toBe(true);
});
it('keeps good data when ESPN sends a short list or drops the times', async () => {
  await applyField(field(60, (i) => mins(60 + i)));
  expect(await applyField(field(22, (i) => mins(60 + i)))).toContain('left alone');
  expect(await tees()).toEqual({ n: 60, t: 60 });
  await applyField(field(60, () => null));
  expect(await tees()).toEqual({ n: 60, t: 60 });
  await applyField(field(59, (i) => mins(60 + i)));
  expect(await tees()).toEqual({ n: 59, t: 59 });
});
it('never unlocks a golfer who has teed off, or removes anyone after the start', async () => {
  await applyField(field(30, (i) => mins(i * 10 - 5)));
  const locked = 'select count(*)::int c from event_field where week = 1 and tee_time <= now()';
  expect((await db.query(locked)).rows).toEqual([{ c: 1 }]);
  const deadlineSql = 'select deadline from events where week = 1';
  const before = (await db.query(deadlineSql)).rows;
  // A delay moves everyone back two hours, and one golfer drops out.
  await applyField(field(29, (i) => mins(i * 10 + 115)));
  expect((await db.query(locked)).rows).toEqual([{ c: 1 }]);
  expect(await tees()).toEqual({ n: 30, t: 30 });
  expect((await db.query(deadlineSql)).rows).toEqual(before);
  expect(
    (
      await db.query(
        "select count(*)::int c from event_field where week = 1 and tee_time > now() + interval '100 min'",
      )
    ).rows[0],
  ).toMatchObject({ c: 29 });
});
it('checks upcoming events on the timer, and records what went wrong', async () => {
  // Stand-ins for the http extension, which rejects option names it does not know.
  await db.exec(`create schema if not exists extensions;
    create or replace function extensions.http_set_curlopt(o text, v text) returns boolean language plpgsql as $$
      begin if o <> 'CURLOPT_TIMEOUT_MS' then raise exception 'curl option % is not available', o; end if; return true; end $$;
    create or replace function extensions.http_get(u text) returns table(status int, content text) language sql as
      $$ select current_setting('test.status')::int, current_setting('test.body') $$;
    update events set starts_on = current_date + 3 where week = 1; update events set starts_on = current_date + 60 where week = 2;`);
  const tick = async (status: number, rows: string) => {
    await db.query("select set_config('test.status', $1, false), set_config('test.body', $2, false)", [
      String(status),
      `{"rows":${rows}}`,
    ]);
    await db.exec('select sync_fields()');
    return as(ADMIN, 'select week, ok, message from field_sync');
  };
  expect(await tick(502, '[]')).toEqual([{ week: 1, ok: false, message: 'The score service answered 502.' }]);
  expect(
    await tick(
      200,
      field(30, (i) => new Date(Date.now() + 3 * 86400000 + i * 60000).toISOString()),
    ),
  ).toEqual([{ week: 1, ok: true, message: '30 golfers, 30 with tee times.' }]);
  await db.exec('update events set auto_field = false where week = 1; delete from field_sync');
  expect(await tick(200, '[]')).toEqual([]);
  await db.exec('update events set auto_field = true where week = 1');
});
it('keeps the automatic loader away from members', async () => {
  await expect(as(ADMIN, "select apply_field(1, '[]')")).rejects.toThrow('permission denied');
  await expect(as(ANN, 'select sync_fields()')).rejects.toThrow('permission denied');
  expect(await as(ANN, 'select * from field_sync')).toEqual([]);
});
it('gives signed-out visitors nothing', async () => {
  await db.exec('set role anon');
  await expect(db.query('select * from members')).rejects.toThrow('permission denied');
  await expect(db.query('select my_member_id()')).rejects.toThrow('permission denied');
  await expect(db.query("select join_league('birdie27', 'Pat')")).rejects.toThrow('permission denied');
  await db.exec('reset role');
});
