import { useState } from 'react';
import { nameKey, when } from '../domain/format';
import { golferName, hasStarted, useLeague } from '../league';

export function PickPage() {
  const { d, api, run, busy } = useLeague();
  const open = d.events.filter((e) => !e.final && e.deadline);
  const next = open.find((e) => !hasStarted(e)) ?? open.at(-1);
  const [week, setWeek] = useState(next?.week);
  const [find, setFind] = useState('');
  const e = d.events.find((x) => x.week === week);
  if (!e)
    return (
      <section>
        <h1>No events are open for picks</h1>
        <p>Check back once the commissioner sets the next deadline.</p>
      </section>
    );

  const mine = d.picks.filter((p) => p.member_id === d.me);
  const pick = mine.find((p) => p.week === e.week);
  const used = new Map(mine.filter((p) => p.week !== e.week).map((p) => [p.golfer_id, p.week]));
  const field = new Map(d.field.filter((f) => f.week === e.week).map((f) => [f.golfer_id, f.tee_time]));
  // The database enforces all of this too. Here it only decides what to show.
  const lock = (g: number) => (d.settings.lock_at_tee_time ? field.get(g) : null) ?? e.deadline;
  const gone = (g: number) => new Date(lock(g) ?? 0) <= new Date();
  const locked = pick ? gone(pick.golfer_id) : false;
  const list = d.golfers.filter(
    (g) =>
      g.active &&
      (!field.size || field.has(g.id)) &&
      !used.has(g.id) &&
      nameKey(g.name).includes(nameKey(find)),
  );

  return (
    <>
      <section className="board">
        <label className="field">
          <span>Event</span>
          <select value={week} onChange={(x) => setWeek(Number(x.target.value))}>
            {open.map((x) => (
              <option key={x.week} value={x.week}>
                Week {x.week}: {x.name}
              </option>
            ))}
          </select>
        </label>
        <p className="mine">{pick ? golferName(d, pick.golfer_id) : 'No pick yet'}</p>
        <p>
          {locked
            ? 'Your pick is locked.'
            : pick
              ? `You can change this until ${when(lock(pick.golfer_id))}.`
              : `First tee time is ${when(e.deadline)}. No pick costs +${d.settings.missed_pick}.`}
          {e.is_major && ' Majors count double.'}
        </p>
        {pick && !field.has(pick.golfer_id) && field.size > 0 && (
          <p className="warn">He is not in the current field. Choose someone else.</p>
        )}
        {pick && !locked && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => api.clearPick(e.week), 'Pick cleared')}
          >
            Clear pick
          </button>
        )}
      </section>
      {!locked && (
        <section>
          <h2>{pick ? 'Change your pick' : 'Choose a golfer'}</h2>
          <p>
            {field.size
              ? 'This week’s field, without the golfers you have used.'
              : 'The field is not posted yet, so this is everyone you have not used.'}
          </p>
          <label className="field">
            <span>Search</span>
            <input type="search" id="find" value={find} onChange={(x) => setFind(x.target.value)} />
          </label>
          <ul className="golfers">
            {list.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  aria-pressed={pick?.golfer_id === g.id}
                  disabled={busy || gone(g.id)}
                  onClick={() =>
                    run(() => api.submitPick(e.week, g.id), `${g.name} is your week ${e.week} pick`)
                  }
                >
                  <span>{g.name}</span>
                  <small>
                    {gone(g.id)
                      ? 'Teed off'
                      : pick?.golfer_id === g.id
                        ? 'Your pick'
                        : field.get(g.id)
                          ? when(field.get(g.id) ?? null)
                          : ''}
                  </small>
                </button>
              </li>
            ))}
          </ul>
          {!list.length && <p>No available golfer matches that search.</p>}
        </section>
      )}
      <section>
        <h2>Golfers you have used</h2>
        {used.size ? (
          <ol className="used">
            {[...used]
              .sort((a, b) => a[1] - b[1])
              .map(([g, w]) => (
                <li key={g}>
                  <span>Week {w}</span> {golferName(d, g)}
                </li>
              ))}
          </ol>
        ) : (
          <p>None yet.</p>
        )}
      </section>
    </>
  );
}
