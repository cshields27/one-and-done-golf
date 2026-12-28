import { useEffect, useState } from 'react';
import { money, toPar, when } from '../domain/format';
import { withLive } from '../domain/live';
import { scoreWeek } from '../domain/scoring';
import type { LiveBoard, Pick } from '../domain/types';
import { allTeedOff, golferName, hasStarted, memberName, useLeague } from '../league';
import { PickPie } from '../PickPie';

export function WeeksPage() {
  const { d, api } = useLeague();
  const started = d.events.filter(hasStarted);
  const [week, setWeek] = useState(started.at(-1)?.week ?? 1);
  const [live, setLive] = useState<{ week: number; board?: LiveBoard; picks?: Pick[]; error?: string }>();
  const e = d.events.find((x) => x.week === week);
  const watch = e && !e.final && hasStarted(e) ? e.espn_id : null;

  useEffect(() => {
    if (!watch) return;
    let on = true;
    const get = () => {
      if (document.hidden) return;
      // Picks are fetched again too, because more of them are revealed as golfers tee off.
      Promise.allSettled([api.live(watch), api.weekPicks(week)]).then(([board, picks]) => {
        if (!on) return;
        setLive({
          week,
          board: board.status === 'fulfilled' ? board.value : undefined,
          error: board.status === 'rejected' ? board.reason.message : undefined,
          picks: picks.status === 'fulfilled' ? picks.value : undefined,
        });
      });
    };
    get();
    const t = setInterval(get, 90000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [api, watch, week]);

  if (!e) return null;
  const fresh = watch && live?.week === week ? live.picks : undefined;
  const now = fresh ? { ...d, picks: [...d.picks.filter((p) => p.week !== week), ...fresh] } : d;
  const closed = allTeedOff(d, e);
  const board = watch && live?.week === week ? live.board : undefined;
  const shown = board ? withLive(now, e, board) : { event: e, league: now };
  // Until everyone has teed off, a missing pick may just be hidden, so it gets no score yet.
  const rows = scoreWeek(shown.event, shown.league)
    .map((r) => (r.golfer == null && !closed ? { ...r, score: null } : r))
    .sort((a, b) => (a.score ?? 999) - (b.score ?? 999));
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
              : `Each pick stays hidden until that golfer tees off. The first tee time is ${when(e.deadline)}.`}{' '}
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
                const name = r.golfer == null && !closed ? 'Not teed off yet' : golferName(d, r.golfer);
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
      {hasStarted(e) && <PickPie rows={rows} closed={closed} />}
    </>
  );
}
