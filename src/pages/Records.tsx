import { useState } from 'react';
import type { LeagueRecord } from '../domain/types';
import { useLeague } from '../league';
import { Confirm, Field, Form } from '../ui';

export function RecordsPage() {
  const { d, api, run, busy } = useLeague();
  const [edit, setEdit] = useState<number | 'new' | null>(null);
  const form = (r?: LeagueRecord) => (
    <Form
      key={r?.id ?? 'new'}
      busy={busy}
      button="Save record"
      onSave={async (f) => {
        const row = Object.fromEntries(f) as Record<string, string>;
        if (
          await run(
            () => (r ? api.update('records', { id: r.id }, row) : api.insert('records', [row])),
            'Record saved',
          )
        )
          setEdit(null);
      }}
    >
      <Field label="Record" name="title" required defaultValue={r?.title} />
      <Field label="Holder" name="holder" defaultValue={r?.holder} />
      <Field label="Mark" name="detail" defaultValue={r?.detail} />
      <Field label="Season" name="season" defaultValue={r?.season} />
      <button type="button" onClick={() => setEdit(null)}>
        Cancel
      </button>
    </Form>
  );
  return (
    <section>
      <h1>All-time records</h1>
      {!d.records.length && <p>No records yet.</p>}
      <ul className="records">
        {d.records.map((r) =>
          edit === r.id ? (
            <li key={r.id}>{form(r)}</li>
          ) : (
            <li key={r.id}>
              <h2>{r.title}</h2>
              <p className="mark">{r.detail}</p>
              <p>{[r.holder, r.season].filter(Boolean).join(', ')}</p>
              {d.admin && (
                <div className="row">
                  <button type="button" onClick={() => setEdit(r.id)}>
                    Edit
                  </button>
                  <Confirm
                    label="Delete"
                    ask="Tap again to delete"
                    disabled={busy}
                    onConfirm={() => run(() => api.remove('records', { id: r.id }), 'Record deleted')}
                  />
                </div>
              )}
            </li>
          ),
        )}
      </ul>
      {d.admin &&
        (edit === 'new' ? (
          form()
        ) : (
          <button type="button" className="main" onClick={() => setEdit('new')}>
            Add a record
          </button>
        ))}
    </section>
  );
}
