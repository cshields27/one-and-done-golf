import { useEffect, useRef, useState } from 'react';
import { money, toPar } from './domain/format';
import type { StandingRow } from './domain/scoring';
import type { League, LeagueEvent } from './domain/types';
import { memberName } from './league';
import type { View } from './pages/Standings';

const TITLE = { score: 'Season score by week', money: 'Money won by week', cuts: 'Cuts made by week' };
const H = 300;
const PAD = { top: 14, right: 14, bottom: 28, left: 50 };

/** Everyone is drawn in gray, and up to four chosen members in color. */
export function SeasonChart({
  d,
  weeks,
  view,
  setView,
  picked,
  value,
}: {
  d: League;
  weeks: { event: LeagueEvent; rows: StandingRow[] }[];
  view: View;
  setView: (v: View) => void;
  picked: (number | null)[];
  value: (r: StandingRow) => number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(358);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.max(280, e.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const show = (n: number) =>
    view === 'score' ? toPar(n) : view === 'money' ? money(Math.round(n)) : String(n);
  const series = new Map(
    d.members.map((m) => {
      const line = weeks.map(({ rows }) => {
        const r = rows.find((x) => x.member === m.id);
        return r ? value(r) : 0;
      });
      return [m.id, [0, ...line]];
    }),
  );
  const all = [...series.values()].flat();
  const lo = Math.min(0, ...all);
  const hi = Math.max(0, ...all);
  const raw = (hi - lo || 1) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((k) => k * mag).find((k) => k >= raw) ?? raw);
  const from = Math.floor(lo / step) * step;
  const to = Math.max(from + step, Math.ceil(hi / step) * step);
  const ticks: number[] = [];
  for (let t = from; t <= to; t += step) ticks.push(t);

  const n = weeks.length;
  const x = (i: number) => PAD.left + (i / n) * (w - PAD.left - PAD.right);
  const y = (v: number) => {
    const up = (v - from) / (to - from);
    // The lowest score is the best, so scores run upwards as they fall.
    return PAD.top + (view === 'score' ? up : 1 - up) * (H - PAD.top - PAD.bottom);
  };
  const path = (id: number) =>
    (series.get(id) ?? []).map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const chosen = picked.flatMap((id, slot) => (id == null ? [] : [{ id, color: `var(--s${slot + 1})` }]));
  const i = Math.min(at ?? n, n);
  const every = Math.ceil(n / Math.floor((w - 60) / 34));
  const point = (clientX: number, left: number) =>
    setAt(
      Math.max(1, Math.min(n, Math.round(((clientX - left - PAD.left) / (w - PAD.left - PAD.right)) * n))),
    );

  return (
    <section>
      <h2>{TITLE[view]}</h2>
      <p>
        {view === 'score' && 'Lower scores are higher on the chart. '}Tap up to four names on the board to
        color their lines.
      </p>
      <div className="seg">
        {(['score', 'money', 'cuts'] as const).map((v) => (
          <button type="button" key={v} aria-pressed={v === view} onClick={() => setView(v)}>
            {v === 'score' ? 'Score' : v === 'money' ? 'Money' : 'Cuts'}
          </button>
        ))}
      </div>
      <div className="read" aria-live="polite">
        <b>
          Week {i}, {weeks[i - 1]?.event.name}
        </b>
        {chosen.map((c) => (
          <span key={c.id}>
            <i style={{ background: c.color }} />
            {memberName(d, c.id)} <b>{show(series.get(c.id)?.[i] ?? 0)}</b>
          </span>
        ))}
      </div>
      <div ref={box} className="plot">
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={`${TITLE[view]}. The board above has the current numbers.`}
          onPointerMove={(e) => point(e.clientX, e.currentTarget.getBoundingClientRect().left)}
          onPointerDown={(e) => point(e.clientX, e.currentTarget.getBoundingClientRect().left)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={w - PAD.right}
                y1={y(t)}
                y2={y(t)}
                className={t === 0 ? 'zero' : 'grid'}
              />
              <text x={PAD.left - 8} y={y(t) + 5} textAnchor="end">
                {show(t)}
              </text>
            </g>
          ))}
          {weeks.map((k, j) =>
            (j + 1) % every === 0 ? (
              <text key={k.event.week} x={x(j + 1)} y={H - 6} textAnchor="middle">
                {k.event.week}
              </text>
            ) : null,
          )}
          <text x={PAD.left - 8} y={H - 6} textAnchor="end">
            Week
          </text>
          {d.members
            .filter((m) => !picked.includes(m.id))
            .map((m) => (
              <path key={m.id} d={path(m.id)} className="rest" />
            ))}
          <line x1={x(i)} x2={x(i)} y1={PAD.top} y2={H - PAD.bottom} className="cross" />
          {chosen.map((c) => (
            <g key={c.id}>
              <path d={path(c.id)} stroke={c.color} className="lead" />
              <circle cx={x(i)} cy={y(series.get(c.id)?.[i] ?? 0)} r="5" fill={c.color} className="dot" />
            </g>
          ))}
        </svg>
      </div>
      <label className="field">
        <span>Look back to week {i}</span>
        <input
          type="range"
          id="week"
          min="1"
          max={n}
          value={i}
          onChange={(e) => setAt(Number(e.target.value))}
        />
      </label>
    </section>
  );
}
