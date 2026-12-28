import { useEffect, useState } from 'react';
import { nameKey, parsePar, toLocalInput, toPar, when } from '../domain/format';
import type { LeagueEvent, LiveBoard, ResultStatus } from '../domain/types';
import { golferName, hasStarted, memberName, useLeague } from '../league';
import { Confirm, Field, Form } from '../ui';

export function AdminWeek() {
  const { d } = useLeague();
  const [week, setWeek] = useState((d.events.find((e) => !e.final) ?? d.events.at(-1))?.week ?? 1);
  const e = d.events.find((x) => x.week === week);
  if (!e) return null;
  return (
    <>
      <section>
        <label className="field">
          <span>Event</span>
          <select value={week} onChange={(x) => setWeek(Number(x.target.value))}>
            {d.events.map((x) => (
              <option key={x.week} value={x.week}>
                Week {x.week}: {x.name}
                {x.final ? ' (final)' : ''}
              </option>
            ))}
          </select>
        </label>
      </section>
      <Setup key={`s${week}${e.deadline}`} e={e} />
      <Picks key={`p${week}`} e={e} />
      {hasStarted(e) && <Results key={`r${week}`} e={e} />}
      <Adjust key={`a${week}`} e={e} />
    </>
  );
}

function Setup({ e }: { e: LeagueEvent }) {
  const { d, api, run, busy } = useLeague();
  const field = d.field.filter((f) => f.week === e.week);
  const sync = d.fieldSync.find((s) => s.week === e.week);
  const hoursLeft = (new Date(e.deadline ?? 0).getTime() - Date.now()) / 3600000;
  const late = !hasStarted(e) && hoursLeft < 36 && !field.some((f) => f.tee_time);
  async function loadField() {
    if (!e.espn_id) throw new Error('Add the ESPN event ID first.');
    const board = await api.live(e.espn_id);
    if (!board.rows.length) throw new Error('ESPN has not posted this field yet.');
    const known = new Map(d.golfers.map((g) => [nameKey(g.name), g.id]));
    const fresh = board.rows.filter((r) => !known.has(nameKey(r.name)));
    if (fresh.length)
      for (const g of await api.insert(
        'golfers',
        fresh.map((r) => ({ name: r.name })),
      ))
        known.set(nameKey(String(g.name)), Number(g.id));
    await api.setField(
      e.week,
      board.rows
        .filter((r) => r.status !== 'wd')
        .map((r) => ({ golfer_id: known.get(nameKey(r.name)) as number, tee_time: r.tee_time })),
    );
  }
  return (
    <section>
      <h2>Before the event</h2>
      <p>
        {field.length
          ? `${field.length} golfers in the field, ${field.filter((f) => f.tee_time).length} with tee times.`
          : 'No field loaded, so members can pick from every golfer.'}{' '}
        The first tee time is {when(e.deadline)}.
      </p>
      {!hasStarted(e) && (
        <p>
          {e.auto_field
            ? 'The site checks ESPN every 20 minutes in the six days before the event, so there is nothing to do here.'
            : 'Automatic loading is off for this event, so load the field yourself.'}
          {sync && ` Last checked ${when(sync.checked_at)}: ${sync.message}`}
        </p>
      )}
      {(late || sync?.ok === false) && (
        <p className="warn">
          {late
            ? 'This event starts soon and has no tee times. Try loading them now. Without them, every pick locks at the time above.'
            : 'The last automatic check did not work. It will try again, or you can load the field now.'}
        </p>
      )}
      <Confirm
        disabled={busy || hasStarted(e)}
        label="Load it now"
        ask="Tap again to replace the field"
        onConfirm={() => run(loadField, 'Field and tee times loaded')}
      />
      <details>
        <summary>Event details</summary>
        <Form
          busy={busy}
          onSave={(f) =>
            run(
              () =>
                api.update(
                  'events',
                  { week: e.week },
                  {
                    name: f.get('name'),
                    espn_id: f.get('espn_id') || null,
                    pot: Number(f.get('pot')),
                    is_major: f.has('is_major'),
                    auto_field: f.has('auto_field'),
                    deadline: f.get('deadline') ? new Date(String(f.get('deadline'))).toISOString() : null,
                  },
                ),
              'Event saved',
            )
          }
        >
          <Field label="Name" name="name" required defaultValue={e.name} />
          <Field
            label="First tee time"
            name="deadline"
            type="datetime-local"
            defaultValue={toLocalInput(e.deadline)}
            hint="In your own time zone. Automatic loading replaces this once tee times are out."
          />
          <Field
            label="Weekly pot"
            name="pot"
            type="number"
            min="0"
            step="0.01"
            required
            defaultValue={e.pot}
          />
          <Field label="ESPN event ID" name="espn_id" inputMode="numeric" defaultValue={e.espn_id ?? ''} />
          <Field
            label="Load the field and tee times automatically"
            name="auto_field"
            type="checkbox"
            defaultChecked={e.auto_field}
          />
          <Field label="Major" name="is_major" type="checkbox" defaultChecked={e.is_major} />
        </Form>
      </details>
    </section>
  );
}

function Picks({ e }: { e: LeagueEvent }) {
  const { d, api, run, busy } = useLeague();
  const [status, setStatus] = useState<{ member_id: number; picked: boolean }[]>([]);
  useEffect(() => {
    let on = true;
    api.pickStatus(e.week).then(
      (s) => on && setStatus(s),
      () => {},
    );
    return () => {
      on = false;
    };
  }, [api, e.week, d]);
  const waiting = status.filter((s) => !s.picked).map((s) => memberName(d, s.member_id));
  const inField = new Set(d.field.filter((f) => f.week === e.week).map((f) => f.golfer_id));
  return (
    <section>
      <h2>Picks</h2>
      <p>
        {status.length - waiting.length} of {status.length} are in.
        {waiting.length > 0 && ` Waiting on ${waiting.join(', ')}.`}
      </p>
      <details>
        <summary>Enter or change a pick</summary>
        <p>
          For texted picks and for golfers who withdraw. This works after the deadline and is logged. A golfer
          who is replaced becomes available to that member again.
        </p>
        <Form
          busy={busy}
          button="Save pick"
          onSave={(f) => {
            const g = Number(f.get('golfer')) || null;
            void run(
              () => api.adminSetPick(Number(f.get('member')), e.week, g),
              g ? 'Pick saved' : 'Pick removed',
            );
          }}
        >
          <label className="field">
            <span>Member</span>
            <select name="member" required defaultValue="">
              <option value="" disabled>
                Choose
              </option>
              {d.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Golfer</span>
            <select name="golfer">
              <option value="">No pick</option>
              {d.golfers
                .filter((g) => !inField.size || inField.has(g.id))
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
            </select>
          </label>
        </Form>
      </details>
    </section>
  );
}

function Results({ e }: { e: LeagueEvent }) {
  const { d, api, run, busy } = useLeague();
  const [board, setBoard] = useState<LiveBoard>();
  const [note, setNote] = useState('');
  const picked = [...new Set(d.picks.filter((p) => p.week === e.week).map((p) => p.golfer_id))].sort((a, b) =>
    golferName(d, a).localeCompare(golferName(d, b)),
  );
  const live = new Map(board?.rows.map((r) => [nameKey(r.name), r]));
  async function fetchBoard() {
    setNote('');
    try {
      if (!e.espn_id) throw new Error('Add the ESPN event ID first.');
      const b = await api.live(e.espn_id);
      const names = new Set(b.rows.map((r) => nameKey(r.name)));
      const lost = picked.map((g) => golferName(d, g)).filter((n) => !names.has(nameKey(n)));
      setBoard(b);
      setNote(
        [
          b.state === 'post'
            ? 'Loaded from ESPN. Check them, then save.'
            : 'The event is not over, so these will change.',
          lost.length ? `Not found: ${lost.join(', ')}.` : '',
        ].join(' '),
      );
    } catch (x) {
      setNote((x as Error).message);
    }
  }
  function save(f: FormData) {
    void run(async () => {
      const text = String(f.get('cut_line'));
      const cut = text ? parsePar(text) : null;
      if (text && cut == null) throw new Error('Enter the cut line as E, +2 or -1.');
      const winner = Number(f.get('winner'));
      const rows = picked.flatMap((g) => {
        const t = String(f.get(`score${g}`));
        if (!t.trim()) return [];
        const score = parsePar(t);
        if (score == null) throw new Error(`Enter ${golferName(d, g)}’s score as E, +2 or -1.`);
        return [{ week: e.week, golfer_id: g, score, status: f.get(`status${g}`), winner: g === winner }];
      });
      await api.update('events', { week: e.week }, { has_cut: f.has('has_cut'), cut_line: cut });
      // Only one winner is allowed at a time, so the old one is cleared before the new one is set.
      if (rows.length)
        await api.upsert(
          'results',
          rows.sort((a, b) => Number(a.winner) - Number(b.winner)),
        );
    }, 'Results saved');
  }
  const cutLine = board?.cut_line ?? e.cut_line;
  const liveWinner = picked.find((g) => live.get(nameKey(golferName(d, g)))?.winner);
  return (
    <section>
      <h2>Results</h2>
      <p>Enter plain scores to par. The site applies the cut line, majors and the winner bonus.</p>
      <button type="button" className="main" disabled={busy} onClick={fetchBoard}>
        Load scores from ESPN
      </button>
      {note && <p className="warn">{note}</p>}
      <Form key={board ? 'live' : 'saved'} busy={busy} button="Save results" onSave={save}>
        <Field
          label="Cut line"
          name="cut_line"
          defaultValue={cutLine == null ? '' : toPar(cutLine)}
          hint="Such as −1, E or +3"
        />
        <Field
          label="This event has a cut"
          name="has_cut"
          type="checkbox"
          defaultChecked={board?.state === 'post' ? board.cut_made : e.has_cut}
        />
        <table>
          <thead>
            <tr>
              <th>Golfer</th>
              <th>Score</th>
              <th>Finish</th>
            </tr>
          </thead>
          <tbody>
            {picked.map((g) => {
              const name = golferName(d, g);
              const r =
                live.get(nameKey(name)) ?? d.results.find((x) => x.week === e.week && x.golfer_id === g);
              const status: ResultStatus = r?.status ?? 'made';
              return (
                <tr key={g}>
                  <th scope="row">{name}</th>
                  <td>
                    <input
                      name={`score${g}`}
                      aria-label={`${name} score`}
                      defaultValue={r?.score == null ? '' : toPar(r.score)}
                    />
                  </td>
                  <td>
                    <select name={`status${g}`} aria-label={`${name} finish`} defaultValue={status}>
                      <option value="made">Made cut</option>
                      <option value="cut">Missed cut</option>
                      <option value="wd">Withdrew</option>
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <label className="field">
          <span>Event winner</span>
          <select
            name="winner"
            defaultValue={liveWinner ?? d.results.find((r) => r.week === e.week && r.winner)?.golfer_id ?? ''}
          >
            <option value="">Nobody picked him</option>
            {picked.map((g) => (
              <option key={g} value={g}>
                {golferName(d, g)}
              </option>
            ))}
          </select>
        </label>
      </Form>
      <Confirm
        disabled={busy}
        label={e.final ? 'Reopen this week' : 'Make this week final'}
        ask={e.final ? 'Tap again to reopen' : 'Tap again: it will count in the standings'}
        onConfirm={() =>
          run(
            () => api.update('events', { week: e.week }, { final: !e.final }),
            e.final ? 'Week reopened' : 'Week is final',
          )
        }
      />
    </section>
  );
}

function Adjust({ e }: { e: LeagueEvent }) {
  const { d, api, run, busy } = useLeague();
  return (
    <section>
      <h2>Stroke adjustments</h2>
      <p>For one-off rulings. These count for the week and the season. Keep side pots off the site.</p>
      <ul>
        {d.adjustments
          .filter((a) => a.week === e.week)
          .map((a) => (
            <li key={a.id}>
              {memberName(d, a.member_id)}: {toPar(a.strokes)}, {a.reason}{' '}
              <Confirm
                label="Remove"
                ask="Tap again to remove"
                disabled={busy}
                onConfirm={() => run(() => api.remove('adjustments', { id: a.id }), 'Adjustment removed')}
              />
            </li>
          ))}
      </ul>
      <details>
        <summary>Add an adjustment</summary>
        <Form
          busy={busy}
          button="Add adjustment"
          onSave={(f) =>
            run(async () => {
              const strokes = parsePar(String(f.get('strokes')));
              if (!strokes) throw new Error('Enter strokes as +2 or -1.');
              await api.insert('adjustments', [
                { member_id: Number(f.get('member')), week: e.week, strokes, reason: f.get('reason') },
              ]);
            }, 'Adjustment added')
          }
        >
          <label className="field">
            <span>Member</span>
            <select name="member">
              {d.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <Field label="Strokes" name="strokes" required hint="Such as +2 or -1" />
          <Field label="Reason" name="reason" required />
        </Form>
      </details>
    </section>
  );
}
