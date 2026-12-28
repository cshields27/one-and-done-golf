import { useState } from 'react';
import type { Api } from '../data/api';
import { Field, Form } from '../ui';

/** Shown to someone signed in with Google who has not joined the league yet. */
export function Join({ api, email, onJoined }: { api: Api; email: string; onJoined: () => Promise<void> }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function join(f: FormData) {
    setBusy(true);
    setError('');
    try {
      await api.join(String(f.get('code')), String(f.get('name')));
      await onJoined();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }
  return (
    <>
      <p>You are signed in as {email}. You only need to do this once.</p>
      {error && (
        <p className="warn" role="alert">
          {error}
        </p>
      )}
      <Form busy={busy} button="Join the league" onSave={join}>
        <Field
          label="Your name"
          name="name"
          required
          minLength={2}
          maxLength={30}
          autoComplete="name"
          hint="This is what everyone sees in the standings."
        />
        <Field label="League passcode" name="code" required autoComplete="off" />
      </Form>
      <button type="button" onClick={() => api.signOut().then(() => location.reload())}>
        Use another account
      </button>
    </>
  );
}
