import { useMemo, useState } from 'react';
import { money, toPar } from '../domain/format';
import { history, moneyWon, type StandingRow, standings } from '../domain/scoring';
import { golferName, memberName, useLeague } from '../league';
import { SeasonChart } from '../SeasonChart';

export type View = 'score' | 'money' | 'cuts';
const MAX = 4;

export function StandingsPage() {
  const { d } = useLeague();
  const [view, setView] = useState<View>('score');
  const { rows, problems } = useMemo(() => standings(d), [d]);
  const weeks = useMemo(() => history(d), [d]);
  // Each slot is a chart color, so removing one member never recolors the others.
  const [picked, setPicked] = useState<(number | null)[]>(() => {
    const leader = rows.find((r) => r.member !== d.me)?.member ?? null;
    return [d.me, leader, null, null];
  });
  const played = weeks.length;
  const over = played > 0 && played === d.events.length;
  const value = (r: StandingRow) =>
    view === 'score' ? r.total : view === 'money' ? moneyWon(r, over) : r.cuts;
  const better = (a: number, b: number) => (view === 'score' ? a < b : a > b);
  const sorted = view === 'score' ? rows : [...rows].sort((a, b) => value(b) - value(a) || a.total - b.total);
  const place = (r: StandingRow) =>
    view === 'score' ? r.place : 1 + rows.filter((x) => better(value(x), value(r))).length;
  const toggle = (id: number) =>
    setPicked((now) => {
      if (now.includes(id)) return now.map((x) => (x === id ? null : x));
      const free = now.indexOf(null);
      return now.map((x, i) => (i === (free < 0 ? MAX - 1 : free) ? id : x));
    });
  const heads: [View, string][] = [
    ['score', 'Score'],
    ['money', 'Won'],
    ['cuts', 'Cuts'],
  ];

  if (!played)
    return (
      <section>
        <h1>The season has not started</h1>
        <p>Standings appear once the first event is final.</p>
      </section>
    );
  return (
    <>
      <section>
        <h1 className="sr">Standings</h1>
        {problems.map((p) => (
          <p className="warn" key={`${p.week}-${p.golfer}`}>
            Week {p.week} is missing a score for {golferName(d, p.golfer)}, so these totals are incomplete.
          </p>
        ))}
        <table className="tv">
          <caption>
            <strong>Season standings</strong>
            <span>
              After {played} of {d.events.length} events <span>Tap to sort</span>
            </span>
          </caption>
          <thead>
            <tr>
              <th>
                <span className="sr">Place</span>
              </th>
              <th>Member</th>
              {heads.map(([v, label]) => (
                <th
                  key={v}
                  className={v === view ? 'hot' : ''}
                  aria-sort={v === view ? (v === 'score' ? 'ascending' : 'descending') : 'none'}
                >
                  <button type="button" onClick={() => setView(v)}>
                    {label}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, i) => {
              const at = place(r);
              const prev = sorted[i - 1];
              const slot = picked.indexOf(r.member);
              const cell = (v: View) => (v === view ? 'hot' : '');
              return (
                <tr key={r.member} className={r.member === d.me ? 'me' : ''}>
                  <td>{prev && place(prev) === at ? <span className="sr">{at}</span> : at}</td>
                  <th scope="row">
                    <button type="button" aria-pressed={slot >= 0} onClick={() => toggle(r.member)}>
                      <i style={slot >= 0 ? { background: `var(--s${slot + 1})` } : undefined} />
                      {memberName(d, r.member)}
                    </button>
                  </th>
                  <td className={cell('score')}>{toPar(r.total)}</td>
                  <td className={cell('money')}>{money(Math.round(moneyWon(r, over)))}</td>
                  <td className={cell('cuts')}>
                    {r.cuts}/{r.weeks}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p>
          <small>
            {over
              ? 'Winnings include season prizes.'
              : 'Winnings are weekly pots so far. Season prizes are added after the last event.'}{' '}
            A pick that plays a no-cut event counts as a cut made.
          </small>
        </p>
      </section>
      <SeasonChart d={d} weeks={weeks} view={view} setView={setView} picked={picked} value={value} />
      {!over && (
        <section>
          <h2>If the season ended today</h2>
          <table>
            <thead>
              <tr>
                <th>Member</th>
                <th>Weekly pots</th>
                <th>Season prize</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {rows
                .filter((r) => r.season > 0)
                .map((r) => (
                  <tr key={r.member}>
                    <th scope="row">{memberName(d, r.member)}</th>
                    <td>{money(r.weekly)}</td>
                    <td>{money(r.season)}</td>
                    <td>
                      <b>{money(r.weekly + r.season)}</b>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
