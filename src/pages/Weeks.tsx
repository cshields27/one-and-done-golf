import { useEffect, useState } from 'react';
import { money, toPar, when } from '../domain/format';
import { withLive } from '../domain/live';
import { scoreWeek } from '../domain/scoring';
import type { LiveBoard } from '../domain/types';
import { golferName, hasStarted, memberName, useLeague } from '../league';
import { PickPie } from '../PickPie';

export function WeeksPage() {
  const { d, api } = useLeague();
  const started = d.events.filter(hasStarted);
  const [week, setWeek] = useState(started.at(-1)?.week ?? 1);
  const [live, setLive] = useState<{ week: number; board?: LiveBoard; error?: string }>();
  const e = d.events.find((x) => x.week === week);
  const watch = e && !e.final && hasStarted(e) ? e.espn_id : null;

  useEffect(() => {
    if (!watch) return;
    let on = true;
    const get = () => {
      if (document.hidden) return;
      api.live(watch).then(
        (board) => on && setLive({ week, board }),
        (x) => on && setLive({ week, error: x.message }),
      );
    };
    get();
    const t = setInterval(get, 90000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [api, watch, week]);

  if (!e) return null;
  const board = watch && live?.week === week ? live.board : undefined;
  const shown = board ? withLive(d, e, board) : { event: e, league: d };
  const rows = scoreWeek(shown.event, shown.league);
  const info = new Map(board?.rows.map((r) => [r.name, r]));
  return (
    <>
      <section>
        <label className="field">
          <span>Event</span>
          <select value={week} onChange={(x) => setWeek(Number(x.target.value))}>
            {d.events.map((x) => (
              <option key={x.week} value={x.week}>
                Week {x.week}: {x.name}
              </option>
            ))}
          </select>
        </label>
        {!hasStarted(e) && <h1>{e.name}</h1>}
        <p>
          {e.final
            ? 'Final.'
            : hasStarted(e)
              ? 'In progress. Scores are provisional until the commissioner makes them final.'
              : `Picks stay private until ${when(e.deadline)}.`}{' '}
          Weekly winner gets {money(e.pot)}.{e.is_major && ' Majors count double.'}
          {shown.event.cut_line != null && ` Cut line ${toPar(shown.event.cut_line)}.`}
        </p>
        {watch && live?.week === week && live.error && <p className="warn">{live.error}</p>}
        {hasStarted(e) && (
          <table className="tv">
            <caption>
              <strong>{e.name}</strong>
              <span>
                Week {e.week} <span>{e.final ? 'Final' : 'Live'}</span>
              </span>
            </caption>
            <thead>
              <tr>
                <th>Member</th>
                <th>Golfer</th>
                <th>{e.final ? 'Won' : 'Thru'}</th>
                <th className="hot">Score</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const name = golferName(d, r.golfer);
                const tag = [
                  r.result?.status === 'cut' && 'missed cut',
                  r.result?.status === 'wd' && 'withdrew',
                  r.result?.winner && 'won event',
                  r.adj !== 0 && `adjusted ${toPar(r.adj)}`,
                ]
                  .filter(Boolean)
                  .join(', ');
                return (
                  <tr key={r.member} className={r.member === d.me ? 'me' : ''}>
                    <th scope="row">{memberName(d, r.member)}</th>
                    <td>
                      {name}
                      {tag && <small>{tag}</small>}
                    </td>
                    <td>{e.final ? (r.money ? money(r.money) : '') : (info.get(name)?.thru ?? '')}</td>
                    <td className="hot">{toPar(r.score)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
      {hasStarted(e) && <PickPie rows={rows} />}
    </>
  );
}
