import { money } from '../domain/format';
import { useLeague } from '../league';
import { Confirm, Field, Form } from '../ui';

export function AdminRoster() {
  const { d, api, run, busy } = useLeague();
  const priv = new Map(d.priv.map((p) => [p.member_id, p]));
  const active = d.members.filter((m) => m.active);
  const paid = active.filter((m) => priv.get(m.id)?.paid).length;
  const noEmail = active.filter((m) => !priv.get(m.id)?.email).length;
  const detail = (f: FormData) => ({
    email: String(f.get('email')).trim().toLowerCase() || null,
    paid: f.has('paid'),
    is_admin: f.has('is_admin'),
    notes: f.get('notes'),
  });
  return (
    <section>
      <h2>{active.length} active members</h2>
      <p>
        {paid} paid, {money(paid * d.settings.entry_fee)} collected,{' '}
        {money((active.length - paid) * d.settings.entry_fee)} outstanding.
        {noEmail > 0 && ` ${noEmail} have not joined yet.`}
      </p>
      <ul className="roster">
        {d.members.map((m) => {
          const p = priv.get(m.id);
          return (
            <li key={m.id}>
              <details>
                <summary>
                  <b>{m.name}</b>{' '}
                  <small>
                    {[
                      !m.active && 'inactive',
                      p?.is_admin && 'commissioner',
                      p?.paid ? 'paid' : 'not paid',
                      !p?.email && 'not joined',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </small>
                </summary>
                <Form
                  busy={busy}
                  onSave={(f) =>
                    run(async () => {
                      if (m.id === d.me && (!f.has('is_admin') || !f.has('active')))
                        throw new Error('Ask another commissioner to remove your own access.');
                      await api.update(
                        'members',
                        { id: m.id },
                        { name: f.get('name'), active: f.has('active') },
                      );
                      await api.upsert('member_private', [{ member_id: m.id, ...detail(f) }]);
                    }, `${m.name} saved`)
                  }
                >
                  <Field label="Name" name="name" required defaultValue={m.name} />
                  <Field
                    label="Google email"
                    name="email"
                    type="email"
                    defaultValue={p?.email ?? ''}
                    hint="Filled in when they join. Clear it to free up the name."
                  />
                  <Field label="Notes" name="notes" defaultValue={p?.notes} />
                  <Field label="Paid" name="paid" type="checkbox" defaultChecked={p?.paid} />
                  <Field
                    label="Active"
                    name="active"
                    type="checkbox"
                    defaultChecked={m.active}
                    hint="Turn this off if someone leaves after making picks"
                  />
                  <Field label="Commissioner" name="is_admin" type="checkbox" defaultChecked={p?.is_admin} />
                </Form>
                {m.id !== d.me && (
                  <Confirm
                    label="Delete"
                    ask="Tap again to delete"
                    disabled={busy}
                    onConfirm={() => run(() => api.remove('members', { id: m.id }), `${m.name} deleted`)}
                  />
                )}
              </details>
            </li>
          );
        })}
      </ul>
      <h2>Let members join</h2>
      <p>
        {d.joinCode
          ? 'Share the site link and this passcode. Each person signs in with Google, then enters their name and the passcode once.'
          : 'Joining is closed. Set a passcode to open it.'}
      </p>
      <Form
        key={d.joinCode ?? ''}
        busy={busy}
        button={d.joinCode ? 'Change passcode' : 'Open joining'}
        onSave={(f) =>
          run(async () => {
            const code = String(f.get('code')).trim();
            if (code.length < 6) throw new Error('Use at least 6 characters.');
            await api.update('join_code', { id: 1 }, { code });
          }, 'Passcode saved')
        }
      >
        <Field
          label="League passcode"
          name="code"
          required
          minLength={6}
          autoComplete="off"
          defaultValue={d.joinCode ?? ''}
          hint="At least 6 characters. Capitals do not matter."
        />
      </Form>
      {d.joinCode && (
        <Confirm
          label="Close joining"
          ask="Tap again to close"
          disabled={busy}
          onConfirm={() => run(() => api.update('join_code', { id: 1 }, { code: null }), 'Joining is closed')}
        />
      )}
      <h2>Add a member</h2>
      <p>Someone who joins late takes the missed-pick penalty for earlier weeks.</p>
      <Form
        busy={busy}
        button="Add member"
        onSave={(f, form) =>
          run(async () => {
            const [m] = await api.insert('members', [{ name: f.get('name') }]);
            await api.upsert('member_private', [{ member_id: m?.id, ...detail(f), notes: '' }]);
            form.reset();
          }, 'Member added')
        }
      >
        <Field label="Name" name="name" required />
        <Field label="Google email" name="email" type="email" />
      </Form>
    </section>
  );
}
