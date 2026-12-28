// Sample league for local work and the public demo. Invented members, picks and scores.
import type { League, LiveBoard, Result } from '../domain/types';
import type { Api, Row, Table } from './api';

const EVENTS = [
  'The American Express',
  'The Sentry',
  'AT&T Pebble Beach Pro-Am',
  'WM Phoenix Open',
  'The Genesis Invitational',
  'Cognizant Classic',
  'Cadillac Championship',
  'The Players Championship',
  'Arnold Palmer Invitational',
  'Houston Open',
  'Valero Texas Open',
  'Masters Tournament',
  'RBC Heritage',
  'CJ Cup Byron Nelson',
  'Valspar Championship',
  'Truist Championship',
  'PGA Championship',
  'Charles Schwab Challenge',
  'Memorial Tournament',
  'RBC Canadian Open',
  'U.S. Open',
  'Travelers Championship',
  'John Deere Classic',
  'Genesis Scottish Open',
  'The Open Championship',
  '3M Open',
  'Sompo Championship',
  'GO by Raymond James',
  'FedEx St. Jude Championship',
  'BMW Championship',
  'TOUR Championship',
];
const GOLFERS = [
  'Ludvig Aberg',
  'Zach Bauchou',
  'Daniel Berger',
  'Christiaan Bezuidenhout',
  'Akshay Bhatia',
  'Zac Blair',
  'Chandler Blanchet',
  'Keegan Bradley',
  'Michael Brennan',
  'Jacob Bridgeman',
  'Blades Brown',
  'Sam Burns',
  'Patrick Cantlay',
  'Ricky Castillo',
  'Bud Cauley',
  'Adrien Dumont de Chassart',
  'Luke Clanton',
  'Wyndham Clark',
  'Eric Cole',
  'Corey Conners',
  'Pierceson Coody',
  'Trace Crowe',
  'Joel Dahmen',
  'Brad Dalke',
  'Jason Day',
  'Bryson DeChambeau',
  'Zecheng Dou',
  'Nico Echavarria',
  'Austin Eckroat',
  'Harris English',
  'A.J. Ewart',
  'Tony Finau',
  'Steven Fisk',
  'Alex Fitzpatrick',
  'Matt Fitzpatrick',
  'Tommy Fleetwood',
  'David Ford',
  'Rickie Fowler',
  'Ryan Fox',
  'Ryan Gerard',
  'Doug Ghim',
  'Lucas Glover',
  'Chris Gotterup',
  'Max Greyserman',
  'Ben Griffin',
  'Emiliano Grillo',
  'Harry Hall',
  'Brian Harman',
  'Tyrrell Hatton',
  'Russell Henley',
  'Ryo Hisatsune',
  'Lee Hodges',
  'Rico Hoey',
  'Tom Hoge',
  'Nicolai Hojgaard',
  'Rasmus Hojgaard',
  'Max Homa',
  'Billy Horschel',
  'Beau Hossler',
  'Viktor Hovland',
  'Mackenzie Hughes',
  'Sungjae Im',
  'Stephan Jaeger',
  'Ben James',
  'Casey Jarvis',
  'Johnny Keefer',
  'Michael Kim',
  'Si Woo Kim',
  'Tom Kim',
  'Chris Kirk',
  'Kurt Kitayama',
  'Jake Knapp',
  'Brooks Koepka',
  'Ben Kohles',
  'Jackson Koivun',
  'Min Woo Lee',
  'Haotong Li',
  'David Lipsky',
  'Shane Lowry',
  'Robert MacIntyre',
  'Hideki Matsuyama',
  'Denny McCarthy',
  'Matt McCarty',
  'Max McGreevy',
  'Rory McIlroy',
  'Maverick McNealy',
  'Mac Meissner',
  'Keith Mitchell',
  'Taylor Moore',
  'Collin Morikawa',
  'Rasmus Neergaard-Petersen',
  'Alex Noren',
  'Andrew Novak',
  'John Parry',
  'Matthieu Pavon',
  'Taylor Pendrith',
  'Marco Penge',
  'Chandler Phillips',
  'J.T. Poston',
  'Aldrich Potgieter',
  'Seamus Power',
  'Andrew Putnam',
  'Jon Rahm',
  'Aaron Rai',
  'Chad Ramey',
  'Patrick Reed',
  'Kristoffer Reitan',
  'Patrick Rodgers',
  'Justin Rose',
  'Kevin Roy',
  'Xander Schauffele',
  'Scottie Scheffler',
  'Adam Scott',
  'J.J. Spaun',
  'Jordan Spieth',
  'Sepp Straka',
  'Justin Thomas',
  'Cameron Young',
  'Will Zalatoris',
];
const MEMBERS = [
  'Sam',
  'Avery',
  'Blake',
  'Casey',
  'Drew',
  'Emery',
  'Frankie',
  'Gray',
  'Harper',
  'Indy',
  'Jules',
  'Kit',
];
const DAY = 86400000;

function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a * 1103515245 + 12345) % 2147483648;
    return a / 2147483648;
  };
}

function build(): { league: League; board: LiveBoard } {
  const rand = rng(42);
  const day = new Date();
  day.setHours(7, 0, 0, 0);
  const tee = (week: number) => new Date(day.getTime() + (week - 12) * 7 * DAY + 5 * DAY);
  const members = MEMBERS.map((name, i) => ({ id: i + 1, name, active: true }));
  const golfers = GOLFERS.map((name, i) => ({ id: i + 1, name, active: true }));
  const events = EVENTS.map((name, i) => {
    const week = i + 1;
    const is_major = [12, 17, 21, 25].includes(week);
    return {
      week,
      name,
      is_major,
      deadline: tee(week).toISOString(),
      has_cut: true,
      pot: is_major ? 100 : 20,
      cut_line: week <= 10 ? ([-3, -1, 1, 0, 2, -2, 1, 3, 0, -1][i] ?? 0) : null,
      final: week <= 10,
      starts_on: tee(week).toISOString().slice(0, 10),
      espn_id: String(week),
      auto_field: true,
    };
  });
  const picks: League['picks'] = [];
  const results = new Map<string, Result>();
  const board: LiveBoard = { state: 'in', cut_line: null, cut_made: false, rows: [] };
  for (let week = 1; week <= 11; week++) {
    let best = { id: 0, score: 99 };
    for (const m of members) {
      if ((week === 2 && m.id === 7) || (week === 8 && m.id === 3)) continue; // a missed pick
      const free = golfers.filter((g) => !picks.some((p) => p.member_id === m.id && p.golfer_id === g.id));
      const g = free[Math.floor(rand() * (rand() < 0.65 ? 4 : free.length))] ?? free[0];
      if (!g) continue;
      picks.push({ member_id: m.id, week, golfer_id: g.id });
      const key = `${week}-${g.id}`;
      if (results.has(key) || board.rows.some((r) => week === 11 && r.name === g.name)) continue;
      const score = Math.round(rand() * 20 - 15);
      if (week === 11) {
        board.rows.push({
          name: g.name,
          score: Math.round(score / 2),
          status: 'made',
          winner: false,
          position: '',
          thru: String(Math.ceil(rand() * 18)),
          tee_time: null,
        });
        continue;
      }
      const cut = score > (events[week - 1]?.cut_line ?? 0) + 1;
      results.set(key, { week, golfer_id: g.id, score, status: cut ? 'cut' : 'made', winner: false });
      if (!cut && score < best.score) best = { id: g.id, score };
    }
    const top = results.get(`${week}-${best.id}`);
    if (top && week % 3 === 0) top.winner = true;
  }
  const settings = {
    id: 1,
    league_name: 'PGA Golf League',
    season: 2027,
    entry_fee: 200,
    winner_bonus: -5,
    major_multiplier: 2,
    missed_pick: 2,
    double_missed_in_majors: false,
    tiebreak_wins: true,
    lock_at_tee_time: true,
    regular_pot: 20,
    target_members: 12,
  };
  const league: League = {
    me: 1,
    admin: true,
    members,
    events,
    golfers,
    picks,
    results: [...results.values()],
    settings,
    field: golfers.map((g, i) => ({
      week: 12,
      golfer_id: g.id,
      tee_time: new Date(tee(12).getTime() + (i % 40) * 660000).toISOString(),
    })),
    adjustments: [],
    payouts: [600, 400, 250, 150, 60].map((amount, i) => ({ place: i + 1, amount })),
    joinCode: 'sample-code',
    fieldSync: [
      {
        week: 12,
        checked_at: new Date(Date.now() - 480000).toISOString(),
        ok: true,
        message: `${golfers.length} golfers, ${golfers.length} with tee times.`,
      },
    ],
    records: [
      { id: 1, title: 'Lowest season total', holder: 'Avery', detail: '−214', season: '2025' },
      { id: 2, title: 'Most weekly wins in a season', holder: 'Drew', detail: '5 wins', season: '2026' },
      { id: 3, title: 'Best single week', holder: 'Kit', detail: '−41 at a major', season: '2024' },
    ],
    priv: members.map((m) => ({
      member_id: m.id,
      email: `${m.name.toLowerCase()}@example.com`,
      is_admin: m.id === 1,
      paid: m.id % 4 !== 0,
      notes: '',
    })),
  };
  return { league, board };
}

export function demoApi(): Api {
  const { league: d, board } = build();
  const rows = (t: Table): Row[] =>
    (t === 'join_code'
      ? []
      : t === 'settings'
        ? [d.settings]
        : t === 'member_private'
          ? d.priv
          : t === 'season_payouts'
            ? d.payouts
            : d[t]) as unknown as Row[];
  const KEY: Record<Table, string[]> = {
    members: ['id'],
    member_private: ['member_id'],
    events: ['week'],
    golfers: ['id'],
    results: ['week', 'golfer_id'],
    adjustments: ['id'],
    settings: ['id'],
    season_payouts: ['place'],
    records: ['id'],
    join_code: ['id'],
  };
  const matches = (r: Row, m: Row) => Object.entries(m).every(([k, v]) => r[k] === v);
  const lock = (week: number, golfer: number) =>
    d.field.find((f) => f.week === week && f.golfer_id === golfer)?.tee_time ??
    d.events.find((e) => e.week === week)?.deadline ??
    '';
  const setPick = (member_id: number, week: number, golfer_id: number | null) => {
    const used = d.picks.find(
      (p) => p.member_id === member_id && p.golfer_id === golfer_id && p.week !== week,
    );
    if (used) throw new Error(`Already used that golfer in week ${used.week}.`);
    d.picks = d.picks.filter((p) => !(p.member_id === member_id && p.week === week));
    if (golfer_id != null) d.picks.push({ member_id, week, golfer_id });
  };
  return {
    demo: true,
    email: async () => 'demo',
    signIn: async () => {},
    signOut: async () => {
      throw new Error('This is the demo, so there is no account to sign out of.');
    },
    load: async () => structuredClone(d),
    join: async () => {},
    async submitPick(week, golfer) {
      const cur = d.picks.find((p) => p.member_id === d.me && p.week === week);
      if (new Date(lock(week, cur?.golfer_id ?? golfer)) <= new Date())
        throw new Error('That pick is locked.');
      setPick(d.me, week, golfer);
    },
    async clearPick(week) {
      setPick(d.me, week, null);
    },
    async adminSetPick(member, week, golfer) {
      setPick(member, week, golfer);
    },
    pickStatus: async (week) =>
      d.members.map((m) => ({
        member_id: m.id,
        picked:
          d.picks.some((p) => p.week === week && p.member_id === m.id) || (week === 12 && m.id % 3 === 0),
      })),
    async setField(week, list) {
      d.field = [...d.field.filter((f) => f.week !== week), ...list.map((r) => ({ ...r, week }))];
    },
    weekPicks: async (week) => structuredClone(d.picks.filter((p) => p.week === week)),
    async live(id) {
      if (id === '11') return structuredClone(board);
      const tee = new Map(d.field.map((f) => [f.golfer_id, f.tee_time]));
      return {
        state: 'pre',
        cut_line: null,
        cut_made: false,
        rows: d.golfers.map((g) => ({
          name: g.name,
          score: null,
          status: 'made',
          winner: false,
          position: '',
          thru: '',
          tee_time: tee.get(g.id) ?? null,
        })),
      };
    },
    async insert(t, list) {
      const made = list.map((r, i) => ({
        id: Math.max(0, ...rows(t).map((x) => Number(x.id) || 0)) + 1 + i,
        active: true,
        ...r,
      }));
      rows(t).push(...made);
      return made;
    },
    async upsert(t, list) {
      for (const r of list) {
        const key = Object.fromEntries(KEY[t].map((k) => [k, r[k]]));
        const old = rows(t).find((x) => matches(x, key));
        if (old) Object.assign(old, r);
        else rows(t).push({ ...r });
      }
    },
    async update(t, match, patch) {
      const event = t === 'events' && d.events.find((e) => e.week === match.week);
      if (event && patch.final && event.has_cut && event.cut_line == null)
        throw new Error('Enter the cut line, or mark the event as having no cut.');
      if (t === 'join_code') d.joinCode = (patch.code as string | null) ?? null;
      for (const r of rows(t)) if (matches(r, match)) Object.assign(r, patch);
    },
    async remove(t, match) {
      const list = rows(t);
      for (let i = list.length - 1; i >= 0; i--) if (matches(list[i] ?? {}, match)) list.splice(i, 1);
    },
  };
}
