import { describe, expect, it } from 'vitest';
import { demoApi } from '../src/data/demo';
import { nameKey, parsePar } from '../src/domain/format';
import { golferScore, history, moneyWon, planPots, scoreWeek, standings } from '../src/domain/scoring';
import type { League, LeagueEvent, Result } from '../src/domain/types';

const base = async () => (await demoApi().load()) as League;
const event = (o: Partial<LeagueEvent> = {}): LeagueEvent => ({
  week: 1,
  name: 'Test',
  deadline: null,
  is_major: false,
  has_cut: true,
  pot: 50,
  cut_line: 1,
  final: true,
  starts_on: null,
  espn_id: null,
  auto_field: true,
  ...o,
});
const res = (score: number, status: Result['status'] = 'made', winner = false) => ({ score, status, winner });

describe('golfer score', async () => {
  const s = (await base()).settings;
  it.each([
    ['made the cut', event(), res(-8), -8],
    ['made the cut then faded: capped at the cut line', event(), res(9), 1],
    ['missed the cut: two-day score, no cap', event(), res(6, 'cut'), 6],
    ['withdrew: score as entered, no cap', event(), res(4, 'wd'), 4],
    ['no cut, so no cap', event({ has_cut: false, cut_line: null }), res(9), 9],
    ['won: five off', event(), res(-18, 'made', true), -23],
    ['major doubles', event({ is_major: true }), res(-4), -8],
    ['major is capped before doubling', event({ is_major: true, cut_line: 3 }), res(10), 6],
    ['major winner doubles, then takes five off', event({ is_major: true }), res(-12, 'made', true), -29],
  ])('%s', (_, e, r, want) => expect(golferScore(e, r, s)).toBe(want));
});

async function league(over: Partial<League>): Promise<League> {
  const d = await base();
  const members = [1, 2, 3].map((id) => ({ id, name: `M${id}`, active: true }));
  return { ...d, members, events: [event()], picks: [], results: [], adjustments: [], ...over };
}

describe('weeks and season', () => {
  it('splits a tied weekly pot to the cent and charges a missed pick', async () => {
    const d = await league({
      picks: [
        { member_id: 1, week: 1, golfer_id: 9 },
        { member_id: 2, week: 1, golfer_id: 9 },
      ],
      results: [{ week: 1, golfer_id: 9, ...res(-3) }],
      events: [event({ pot: 75.01 })],
    });
    const rows = scoreWeek(d.events[0] as LeagueEvent, d);
    expect(rows.map((r) => [r.score, r.money])).toEqual([
      [-3, 37.51],
      [-3, 37.51],
      [2, 0],
    ]);
  });
  it('does not pay out while a score is missing, and reports it', async () => {
    const d = await league({ picks: [{ member_id: 1, week: 1, golfer_id: 9 }] });
    expect(scoreWeek(d.events[0] as LeagueEvent, d).every((r) => r.money === 0)).toBe(true);
    expect(standings(d).problems).toEqual([{ week: 1, golfer: 9 }]);
  });
  it('breaks season ties by weeks won, or splits the prizes', async () => {
    const picks = [
      { member_id: 1, week: 1, golfer_id: 1 },
      { member_id: 2, week: 1, golfer_id: 2 },
      { member_id: 3, week: 1, golfer_id: 3 },
      { member_id: 1, week: 2, golfer_id: 4 },
      { member_id: 2, week: 2, golfer_id: 5 },
      { member_id: 3, week: 2, golfer_id: 6 },
    ];
    // M1: -10, 0. M2: -5, -5. M3: 0, -9. M1 and M2 tie on -10, and M1 won a week.
    const results = [
      [1, 1, -10],
      [1, 2, -5],
      [1, 3, 0],
      [2, 4, 0],
      [2, 5, -5],
      [2, 6, -9],
    ].map(([week, golfer_id, score]) => ({ week, golfer_id, ...res(score as number) })) as Result[];
    const d = await league({
      picks,
      results,
      events: [event(), event({ week: 2 })],
      payouts: [
        { place: 1, amount: 100 },
        { place: 2, amount: 50 },
      ],
    });
    expect(standings(d).rows.map((r) => [r.member, r.place, r.season])).toEqual([
      [1, 1, 100],
      [2, 2, 50],
      [3, 3, 0],
    ]);
    const split = standings({ ...d, settings: { ...d.settings, tiebreak_wins: false } }).rows;
    expect(split.slice(0, 2).map((r) => [r.place, r.tied, r.season])).toEqual([
      [1, true, 75],
      [1, true, 75],
    ]);
  });
  it('pays exactly the pool in the demo season', async () => {
    const d = await base();
    const paid = standings(d).rows.reduce((t, r) => t + r.weekly, 0);
    expect(paid).toBeCloseTo(200, 0);
  });
});

it('puts extra money into the majors', async () => {
  const d = await base();
  const events = Array.from({ length: 31 }, (_, i) =>
    event({ week: i + 1, is_major: i < 4, final: false, pot: 0 }),
  );
  const payouts = [1000, 750, 500, 300, 200].map((amount, i) => ({ place: i + 1, amount }));
  const s = { ...d.settings, regular_pot: 50 };
  expect(planPots(events, payouts, s, 25)).toEqual({ regular: 50, major: 225, short: false, unallocated: 0 });
  expect(planPots(events, payouts, s, 31).major).toBe(525);
  expect(planPots(events, payouts, s, 10).short).toBe(true);
});

it('reads scores and matches names', () => {
  expect(['E', '+3', '-12', '−4', 'x', ''].map(parsePar)).toEqual([0, 3, -12, -4, null, null]);
  expect(nameKey('Ludvig Åberg')).toBe(nameKey('Ludvig Aberg'));
  expect(nameKey('Nicolai Højgaard')).toBe(nameKey('Nicolai Hojgaard'));
  expect(nameKey('J.J. Spaun')).toBe(nameKey('JJ Spaun'));
});

it('counts cuts made, and adds the season prize only once the season is over', async () => {
  const d = await league({
    picks: [1, 2, 3].map((id) => ({ member_id: id, week: 1, golfer_id: id })),
    results: [
      { week: 1, golfer_id: 1, ...res(-3) },
      { week: 1, golfer_id: 2, ...res(5, 'cut') },
      { week: 1, golfer_id: 3, ...res(1, 'wd') },
    ],
    payouts: [{ place: 1, amount: 100 }],
  });
  const [first, ...rest] = standings(d).rows;
  expect([first?.cuts, ...rest.map((r) => r.cuts)]).toEqual([1, 0, 0]);
  expect(first && [moneyWon(first, false), moneyWon(first, true)]).toEqual([50, 150]);
});
it('ends the history on the current standings', async () => {
  const d = await base();
  const h = history(d);
  expect(h.length).toBe(d.events.filter((e) => e.final).length);
  expect(h.at(-1)?.rows).toEqual(standings(d).rows);
});
