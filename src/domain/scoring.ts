// All scoring and money rules. Pure functions, no I/O. Every rule here has a test in tests/scoring.test.ts.
import type { League, LeagueEvent, Payout, Result, Settings } from './types';

const cents = (n: number) => Math.round(n * 100) / 100;

export function golferScore(
  e: LeagueEvent,
  r: Pick<Result, 'score' | 'status' | 'winner'>,
  s: Settings,
): number {
  let n = r.score;
  if (r.status === 'made' && e.has_cut && e.cut_line != null) n = Math.min(n, e.cut_line);
  if (e.is_major) n *= s.major_multiplier;
  return r.winner ? n + s.winner_bonus : n;
}

export interface WeekRow {
  member: number;
  golfer: number | null;
  result: Result | null;
  adj: number;
  /** null when the picked golfer has no result yet. */
  score: number | null;
  money: number;
  won: boolean;
}

type ScoreInput = Pick<League, 'members' | 'picks' | 'results' | 'adjustments' | 'settings'>;

export function scoreWeek(e: LeagueEvent, d: ScoreInput): WeekRow[] {
  const picks = new Map(d.picks.filter((p) => p.week === e.week).map((p) => [p.member_id, p.golfer_id]));
  const results = new Map(d.results.filter((r) => r.week === e.week).map((r) => [r.golfer_id, r]));
  const s = d.settings;
  const missed = s.missed_pick * (e.is_major && s.double_missed_in_majors ? s.major_multiplier : 1);
  const rows: WeekRow[] = d.members.map((m) => {
    const golfer = picks.get(m.id) ?? null;
    const result = golfer == null ? null : (results.get(golfer) ?? null);
    const adj = d.adjustments
      .filter((a) => a.week === e.week && a.member_id === m.id)
      .reduce((t, a) => t + a.strokes, 0);
    const base = golfer == null ? missed : result && golferScore(e, result, s);
    return {
      member: m.id,
      golfer,
      result,
      adj,
      score: base == null ? null : base + adj,
      money: 0,
      won: false,
    };
  });
  if (e.final && rows.length && rows.every((r) => r.score != null)) {
    const low = Math.min(...rows.map((r) => r.score as number));
    const winners = rows.filter((r) => r.score === low);
    for (const w of winners) {
      w.won = true;
      w.money = cents(e.pot / winners.length);
    }
  }
  return rows.sort((a, b) => (a.score ?? 999) - (b.score ?? 999));
}

export interface StandingRow {
  member: number;
  total: number;
  wins: number;
  weekly: number;
  season: number;
  place: number;
  tied: boolean;
  /** Weeks the pick made the cut. Playing a no-cut event counts, and withdrawing does not. */
  cuts: number;
  weeks: number;
}

/** Season table, from final weeks only. `season` is what each place would pay if the season ended now. */
export function standings(d: League): { rows: StandingRow[]; problems: { week: number; golfer: number }[] } {
  const table = new Map<number, StandingRow>(
    d.members.map((m) => [
      m.id,
      { member: m.id, total: 0, wins: 0, weekly: 0, season: 0, place: 0, tied: false, cuts: 0, weeks: 0 },
    ]),
  );
  const problems: { week: number; golfer: number }[] = [];
  for (const e of d.events.filter((e) => e.final)) {
    for (const r of scoreWeek(e, d)) {
      const t = table.get(r.member);
      if (!t) continue;
      if (r.score == null) {
        problems.push({ week: e.week, golfer: r.golfer ?? 0 });
        continue;
      }
      t.total += r.score;
      t.weeks++;
      t.cuts += r.result?.status === 'made' ? 1 : 0;
      t.wins += r.won ? 1 : 0;
      t.weekly = cents(t.weekly + r.money);
    }
  }
  const tiebreak = d.settings.tiebreak_wins;
  const rows = [...table.values()].sort((a, b) => a.total - b.total || (tiebreak ? b.wins - a.wins : 0));
  const pay = new Map(d.payouts.map((p) => [p.place, p.amount]));
  let i = 0;
  while (i < rows.length) {
    const first = rows[i] as StandingRow;
    const group = rows.filter((r) => r.total === first.total && (!tiebreak || r.wins === first.wins));
    let sum = 0;
    for (let place = i + 1; place <= i + group.length; place++) sum += pay.get(place) ?? 0;
    for (const r of group) {
      r.place = i + 1;
      r.tied = group.length > 1;
      r.season = cents(sum / group.length);
    }
    i += group.length;
  }
  return { rows, problems };
}

/** Weekly winnings, plus the season prize once every event is final. */
export const moneyWon = (r: StandingRow, over: boolean) => cents(r.weekly + (over ? r.season : 0));

/** The season table as it stood after each final week, oldest first. */
export function history(d: League): { event: LeagueEvent; rows: StandingRow[] }[] {
  const done = d.events.filter((e) => e.final);
  return done.map((event, i) => ({ event, rows: standings({ ...d, events: done.slice(0, i + 1) }).rows }));
}

/** The regular pot is fixed and whatever is left goes to the majors. Finished weeks keep the pot they paid. */
export function planPots(events: LeagueEvent[], payouts: Payout[], s: Settings, members: number) {
  const open = events.filter((e) => !e.final);
  const majors = open.filter((e) => e.is_major).length;
  const regular = open.length - majors;
  const left =
    members * s.entry_fee -
    payouts.reduce((t, p) => t + p.amount, 0) -
    events.filter((e) => e.final).reduce((t, e) => t + e.pot, 0) -
    regular * s.regular_pot;
  const major = majors ? Math.floor((left / majors) * 100) / 100 : 0;
  return { regular: s.regular_pot, major, short: left < 0, unallocated: cents(left - major * majors) };
}
