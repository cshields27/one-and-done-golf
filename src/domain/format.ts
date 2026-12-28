export const toPar = (n: number | null | undefined) =>
  n == null ? '–' : n === 0 ? 'E' : n > 0 ? `+${n}` : `−${-n}`;

export function parsePar(text: string): number | null {
  const t = text.trim().replace('−', '-');
  if (/^e$/i.test(t)) return 0;
  return /^[+-]?\d{1,2}$/.test(t) ? Number(t) : null;
}

export const money = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

export const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZoneName: 'short',
      })
    : 'Not set';

/** For <input type="datetime-local">, in the viewer's own time zone. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

/** Matches golfer names across sources: "Ludvig Åberg" and "Ludvig Aberg" are the same person. */
export const nameKey = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/ł/g, 'l')
    .replace(/[^a-z]/g, '');
