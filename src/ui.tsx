import { useEffect, useState } from 'react';
import { toPar } from './domain/format';

export function Score({ n }: { n: number | null }) {
  return <span className={`score ${n != null && n < 0 ? 'under' : ''}`}>{toPar(n)}</span>;
}

/** Asks for a second tap before doing something hard to undo. */
export function Confirm({
  label,
  ask,
  onConfirm,
  disabled,
  className = '',
}: {
  label: string;
  ask: string;
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      className={`${className} ${armed ? 'danger' : ''}`}
      disabled={disabled}
      onClick={() => {
        if (armed) onConfirm();
        setArmed(!armed);
      }}
    >
      {armed ? ask : label}
    </button>
  );
}

/** A labelled input for forms read with FormData. */
export function Field({
  label,
  name,
  hint,
  ...rest
}: { label: string; name: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  if (rest.type === 'checkbox')
    return (
      <label className="check">
        <input name={name} {...rest} />{' '}
        <span>
          {label}
          {hint && <small>{hint}</small>}
        </span>
      </label>
    );
  return (
    <label className="field">
      <span>{label}</span>
      <input name={name} {...rest} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Form({
  onSave,
  button = 'Save',
  busy,
  children,
}: {
  onSave: (f: FormData, form: HTMLFormElement) => void;
  button?: string;
  busy: boolean;
  children: React.ReactNode;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(new FormData(e.currentTarget), e.currentTarget);
      }}
    >
      {children}
      <button type="submit" className="main" disabled={busy}>
        {button}
      </button>
    </form>
  );
}
