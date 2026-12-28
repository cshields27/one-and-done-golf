import { expect, it } from 'vitest';
import { readBoard } from '../src/domain/espn';

// Trimmed from ESPN's 2026 Masters leaderboard (event 401811941). The withdrawal's shape is from another event.
const masters = {
  events: [
    {
      status: { type: { state: 'post', completed: true } },
      tournament: { cutScore: 4, cutRound: 2 },
      competitions: [
        {
          competitors: [
            {
              athlete: { displayName: 'Rory McIlroy' },
              score: { displayValue: '-12' },
              linescores: [{ period: 1, teeTime: '2026-04-09T14:31Z' }],
              status: {
                displayThru: '18',
                type: { name: 'STATUS_FINISH', description: 'Finish' },
                position: { displayName: '1' },
              },
            },
            {
              athlete: { displayName: 'Bryson DeChambeau' },
              score: { displayValue: '+6' },
              status: {
                type: { name: 'STATUS_CUT', description: 'Missed Cut' },
                position: { displayName: '-' },
              },
            },
            {
              athlete: { displayName: 'Withdrawn Example' },
              score: { displayValue: 'E' },
              status: {
                type: { name: 'STATUS_CUT', description: 'Withdrawn' },
                position: { displayName: '-' },
              },
            },
          ],
        },
      ],
    },
  ],
};

it('reads the winner, cut line, missed cuts and withdrawals', () => {
  const b = readBoard(masters);
  expect([b.state, b.cut_line, b.cut_made]).toEqual(['post', 4, true]);
  expect(b.rows.map((r) => [r.name, r.score, r.status, r.winner])).toEqual([
    ['Rory McIlroy', -12, 'made', true],
    ['Bryson DeChambeau', 6, 'cut', false],
    ['Withdrawn Example', 0, 'wd', false],
  ]);
  expect(b.rows[0]?.tee_time).toBe('2026-04-09T14:31Z');
});
it('names no winner before the event is complete, and survives an empty answer', () => {
  const live = structuredClone(masters);
  for (const e of live.events) e.status.type = { state: 'in', completed: false };
  expect(readBoard(live).rows.some((r) => r.winner)).toBe(false);
  expect(readBoard({})).toEqual({ state: 'pre', cut_made: false, cut_line: null, rows: [] });
});
