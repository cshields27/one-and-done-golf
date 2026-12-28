import type { WeekRow } from './domain/scoring';
import { golferName, memberName, useLeague } from './league';

const SLICES = 5;

/** Splits a week's picks by golfer. The five most popular get a slice each, and the rest share one. */
export function PickPie({ rows, closed }: { rows: WeekRow[]; closed: boolean }) {
  const { d } = useLeague();
  const by = new Map<number, number[]>();
  for (const r of rows) if (r.golfer != null) by.set(r.golfer, [...(by.get(r.golfer) ?? []), r.member]);
  const groups = [...by]
    .map(([golfer, members]) => ({ name: golferName(d, golfer), members }))
    .sort((a, b) => b.members.length - a.members.length || a.name.localeCompare(b.name));
  const total = groups.reduce((t, g) => t + g.members.length, 0);
  if (!total) return null;
  const top = groups.slice(0, SLICES);
  const others = total - top.reduce((t, g) => t + g.members.length, 0);
  const color = (i: number) => (i < SLICES ? `var(--s${i + 1})` : 'var(--other)');
  const parts = [...top.map((g) => g.members.length), others].filter((n) => n > 0);
  let from = 0;
  const xy = (f: number) =>
    `${(100 * Math.sin(f * 2 * Math.PI)).toFixed(2)} ${(-100 * Math.cos(f * 2 * Math.PI)).toFixed(2)}`;
  const slices = parts.map((n, i) => {
    const to = from + n / total;
    const key = groups[i]?.name ?? 'others';
    const shape =
      parts.length === 1
        ? 'M0 -100A100 100 0 1 1 0 100A100 100 0 1 1 0 -100Z'
        : `M0 0L${xy(from)}A100 100 0 ${to - from > 0.5 ? 1 : 0} 1 ${xy(to)}Z`;
    from = to;
    return <path key={key} d={shape} fill={i < top.length ? color(i) : color(SLICES)} />;
  });
  const missed = rows.length - total;
  return (
    <section>
      <h2>Who picked whom</h2>
      <div className="pie">
        <svg
          viewBox="-104 -104 208 208"
          role="img"
          aria-label="Share of picks by golfer. The list has the same numbers."
        >
          {slices}
        </svg>
        <ul>
          {groups.map((g, i) => (
            <li key={g.name}>
              <i style={{ background: color(i) }} />
              <span>
                <b>{g.name}</b>
                <small>{g.members.map((m) => memberName(d, m)).join(', ')}</small>
              </span>
              <span>
                {g.members.length} <small>{Math.round((100 * g.members.length) / total)}%</small>
              </span>
            </li>
          ))}
        </ul>
      </div>
      {others > 0 && <p>The gray slice is every golfer outside the five most picked.</p>}
      {missed > 0 && (
        <p>
          {missed} {missed === 1 ? 'member' : 'members'}{' '}
          {closed ? 'made no pick.' : 'not shown yet. Picks appear as golfers tee off.'}
        </p>
      )}
    </section>
  );
}
