import { money, toPar } from '../domain/format';
import { useLeague } from '../league';

export function RulesPage() {
  const { d } = useLeague();
  const s = d.settings;
  const total = d.payouts.reduce((t, p) => t + p.amount, 0) + d.events.reduce((t, e) => t + e.pot, 0);
  const place = ['1st', '2nd', '3rd', '4th', '5th'];
  return (
    <>
      <section>
        <h1>Rules</h1>
        <h2>Picks</h2>
        <ul>
          <li>Pick one golfer each week. You can use each golfer once a season.</li>
          <li>
            {s.lock_at_tee_time
              ? 'You can change your pick until your golfer tees off.'
              : 'You can change your pick until the first tee time of the event.'}
          </li>
          <li>
            {s.lock_at_tee_time
              ? 'Your pick stays hidden until your golfer tees off.'
              : 'Picks stay hidden until the first tee time of the event.'}
          </li>
          <li>With no pick in time, you take {toPar(s.missed_pick)} for the week and use no golfer.</li>
          <li>If two events share a week, we use the one with the better field.</li>
        </ul>
        <h2>Scoring</h2>
        <ul>
          <li>Your score is your golfer’s score to par. The lowest season total wins.</li>
          <li>If he makes the cut, his worst possible score is the cut line.</li>
          <li>If he misses the cut, you take his two-day score.</li>
          <li>
            If he withdraws in the first two days, contact the commissioner. You can switch to a golfer at the
            same score or worse.
          </li>
          <li>Majors count {s.major_multiplier === 2 ? 'double' : `${s.major_multiplier} times`}.</li>
          <li>
            If he wins the event, take off another {Math.abs(s.winner_bonus)} strokes, after any doubling.
          </li>
        </ul>
      </section>
      <section>
        <h2>Payouts</h2>
        <p>
          The buy-in is {money(s.entry_fee)}. Payouts add up to {money(total)}.
        </p>
        <table>
          <thead>
            <tr>
              <th>Prize</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {d.payouts.map((p) => (
              <tr key={p.place}>
                <th scope="row">{place[p.place - 1] ?? `${p.place}th`} for the season</th>
                <td>{money(p.amount)}</td>
              </tr>
            ))}
            {[false, true].map((major) => {
              const pots = [...new Set(d.events.filter((e) => e.is_major === major).map((e) => e.pot))];
              return (
                <tr key={String(major)}>
                  <th scope="row">Weekly winner, {major ? 'majors' : 'regular events'}</th>
                  <td>{pots.map(money).join(' or ')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p>
          Tied weekly winners split the pot.{' '}
          {s.tiebreak_wins
            ? 'Season ties go to whoever won more weeks. If that is also level, the prizes are split.'
            : 'Season ties split the prizes.'}
        </p>
      </section>
    </>
  );
}
