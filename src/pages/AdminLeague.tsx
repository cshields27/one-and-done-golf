import { useState } from 'react';
import { money } from '../domain/format';
import { planPots } from '../domain/scoring';
import { useLeague } from '../league';
import { Confirm, Field, Form } from '../ui';

export function AdminLeague() {
  const { d, api, run, busy } = useLeague();
  const s = d.settings;
  const [count, setCount] = useState(s.target_members);
  const plan = planPots(d.events, d.payouts, s, count);
  const [copied, setCopied] = useState('');
  return (
    <>
      <section>
        <h2>Weekly pots</h2>
        <p>
          Regular events pay {money(plan.regular)}. Everything left after the season payouts goes to the
          majors.
        </p>
        <label className="field">
          <span>Paying members</span>
          <input
            type="number"
            id="count"
            min="1"
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          />
        </label>
        <p>
          {plan.short ? (
            'That is not enough to cover the payouts and regular pots.'
          ) : (
            <>
              <b>{money(count * s.entry_fee)}</b> collected makes each remaining major worth{' '}
              <b>{money(plan.major)}</b>.{plan.unallocated > 0 && ` ${money(plan.unallocated)} is left over.`}
            </>
          )}
        </p>
        <Confirm
          className="main"
          disabled={busy || plan.short}
          label="Apply these pots"
          ask="Tap again to change the pots"
          onConfirm={() =>
            run(async () => {
              await api.update('settings', { id: 1 }, { target_members: count });
              for (const major of [true, false])
                if (d.events.some((e) => !e.final && e.is_major === major))
                  await api.update(
                    'events',
                    { final: false, is_major: major },
                    { pot: major ? plan.major : plan.regular },
                  );
            }, 'Pots updated')
          }
        />
      </section>
      <section>
        <h2>Payouts and rules</h2>
        <Form
          busy={busy}
          onSave={(f) =>
            run(async () => {
              const n = (k: string) => Number(f.get(k));
              await api.upsert(
                'season_payouts',
                d.payouts.map((p) => ({ place: p.place, amount: n(`place${p.place}`) })),
              );
              await api.update(
                'settings',
                { id: 1 },
                {
                  league_name: f.get('league_name'),
                  entry_fee: n('entry_fee'),
                  regular_pot: n('regular_pot'),
                  missed_pick: n('missed_pick'),
                  winner_bonus: -Math.abs(n('winner_bonus')),
                  lock_at_tee_time: f.has('lock_at_tee_time'),
                  tiebreak_wins: f.has('tiebreak_wins'),
                  double_missed_in_majors: f.has('double_missed_in_majors'),
                },
              );
            }, 'Settings saved')
          }
        >
          <Field label="League name" name="league_name" required defaultValue={s.league_name} />
          <Field label="Buy-in" name="entry_fee" type="number" min="0" required defaultValue={s.entry_fee} />
          {d.payouts.map((p) => (
            <Field
              key={p.place}
              label={`Season place ${p.place}`}
              name={`place${p.place}`}
              type="number"
              min="0"
              step="0.01"
              required
              defaultValue={p.amount}
            />
          ))}
          <Field
            label="Regular weekly pot"
            name="regular_pot"
            type="number"
            min="0"
            step="0.01"
            required
            defaultValue={s.regular_pot}
          />
          <Field
            label="Missed-pick penalty"
            name="missed_pick"
            type="number"
            required
            defaultValue={s.missed_pick}
          />
          <Field
            label="Strokes off for picking the winner"
            name="winner_bonus"
            type="number"
            min="0"
            required
            defaultValue={-s.winner_bonus}
          />
          <Field
            label="Lock each pick at that golfer’s tee time"
            name="lock_at_tee_time"
            type="checkbox"
            defaultChecked={s.lock_at_tee_time}
            hint="Off means everyone locks at the first tee time"
          />
          <Field
            label="Break season ties by weeks won"
            name="tiebreak_wins"
            type="checkbox"
            defaultChecked={s.tiebreak_wins}
          />
          <Field
            label="Double the missed-pick penalty in majors"
            name="double_missed_in_majors"
            type="checkbox"
            defaultChecked={s.double_missed_in_majors}
          />
        </Form>
      </section>
      <section>
        <h2>Backup</h2>
        <p>Copies the league as JSON, with revealed picks plus your own, and no emails.</p>
        <button
          type="button"
          onClick={() =>
            navigator.clipboard.writeText(JSON.stringify({ ...d, priv: undefined }, null, 1)).then(
              () => setCopied('Copied.'),
              () => setCopied('Your browser blocked copying.'),
            )
          }
        >
          Copy backup
        </button>{' '}
        {copied}
      </section>
    </>
  );
}
