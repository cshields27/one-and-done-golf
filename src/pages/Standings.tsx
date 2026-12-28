import { useState } from 'react';
import { money } from '../domain/format';
import { standings } from '../domain/scoring';
import { golferName, memberName, useLeague } from '../league';
import { Score } from '../ui';

export function StandingsPage() {
  const { d } = useLeague();
  const [byMoney, setByMoney] = useState(false);
  const { rows, problems } = standings(d);
  const played = d.events.filter((e) => e.final).length;
  const over = played === d.events.length;
  if (byMoney) rows.sort((a, b) => b.weekly + b.season - (a.weekly + a.season));
  return (
    <section>
      <h1>
        {played ? `Standings after ${played} of ${d.events.length} events` : 'The season has not started'}
      </h1>
      {problems.map((p) => (
        <p className="warn" key={`${p.week}-${p.golfer}`}>
          Week {p.week} is missing a score for {golferName(d, p.golfer)}, so these totals are incomplete.
        </p>
      ))}
      <div className="seg">
        <button type="button" aria-pressed={!byMoney} onClick={() => setByMoney(false)}>
          Score
        </button>
        <button type="button" aria-pressed={byMoney} onClick={() => setByMoney(true)}>
          Money won
        </button>
      </div>
      {byMoney ? (
        <table>
          <thead>
            <tr>
              <th>Member</th>
              <th>Weekly</th>
              <th>{over ? 'Season' : 'Season, if it ended now'}</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.member} className={r.member === d.me ? 'me' : ''}>
                <th scope="row">{memberName(d, r.member)}</th>
                <td>{money(r.weekly)}</td>
                <td>{money(played ? r.season : 0)}</td>
                <td>
                  <b>{money(r.weekly + (played ? r.season : 0))}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Place</th>
              <th>Member</th>
              <th>Weeks won</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.member} className={r.member === d.me ? 'me' : ''}>
                <td>
                  {r.tied && 'T'}
                  {r.place}
                </td>
                <th scope="row">{memberName(d, r.member)}</th>
                <td>{r.wins}</td>
                <td>
                  <Score n={r.total} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
