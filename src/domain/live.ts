import { nameKey } from './format';
import type { League, LeagueEvent, LiveBoard, Result } from './types';

/** Overlays a live board on the league, so an unfinished week can be scored provisionally. */
export function withLive(
  d: League,
  e: LeagueEvent,
  board: LiveBoard,
): { event: LeagueEvent; league: League } {
  const byName = new Map(board.rows.map((r) => [nameKey(r.name), r]));
  const results: Result[] = [];
  for (const id of new Set(d.picks.filter((p) => p.week === e.week).map((p) => p.golfer_id))) {
    const row = byName.get(nameKey(d.golfers.find((g) => g.id === id)?.name ?? ''));
    if (row?.score != null)
      results.push({ week: e.week, golfer_id: id, score: row.score, status: row.status, winner: row.winner });
  }
  return {
    event: { ...e, cut_line: board.cut_line },
    league: { ...d, results: [...d.results.filter((r) => r.week !== e.week), ...results] },
  };
}
