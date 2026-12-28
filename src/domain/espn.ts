// Turns ESPN's leaderboard into the few fields we use. The feed is unofficial and can change without
// notice, so everything is treated as optional and the commissioner reviews results before they count.
import type { LiveBoard, LiveRow } from './types';

export const espnUrl = (id: string) =>
  `https://site.web.api.espn.com/apis/site/v2/sports/golf/leaderboard?league=pga&event=${id}`;

interface EspnPlayer {
  athlete?: { displayName?: string };
  score?: { displayValue?: string };
  linescores?: { period?: number; teeTime?: string }[];
  status?: {
    displayValue?: string;
    displayThru?: string;
    teeTime?: string;
    type?: { name?: string; description?: string; state?: string };
    position?: { displayName?: string };
  };
}
export interface EspnResponse {
  events?: {
    status?: { type?: { state?: string; completed?: boolean } };
    tournament?: { cutScore?: number; cutRound?: number };
    competitions?: { competitors?: EspnPlayer[] }[];
  }[];
}

const par = (t: string | undefined) => (t === 'E' ? 0 : t && /^[+-]?\d+$/.test(t) ? Number(t) : null);

export function readBoard(json: EspnResponse): LiveBoard {
  const e = json.events?.[0];
  const done = e?.status?.type?.completed === true;
  const state = e?.status?.type?.state;
  const rows: LiveRow[] = (e?.competitions?.[0]?.competitors ?? []).flatMap((p) => {
    const name = p.athlete?.displayName;
    if (!name) return [];
    const type = p.status?.type;
    // ESPN files withdrawals under STATUS_CUT too, so the description has to be read first.
    const status = /withdr|disq/i.test(type?.description ?? '')
      ? 'wd'
      : type?.name === 'STATUS_CUT'
        ? 'cut'
        : 'made';
    const position = p.status?.position?.displayName ?? '';
    return [
      {
        name,
        status,
        position,
        score: par(p.score?.displayValue),
        winner: done && status === 'made' && position === '1',
        thru: p.status?.displayThru ?? '',
        tee_time:
          p.linescores?.find((l) => l.period === 1)?.teeTime ??
          (state === 'pre' ? p.status?.teeTime : null) ??
          null,
      },
    ];
  });
  const cut_made = rows.some((r) => r.status === 'cut');
  return {
    state: state === 'in' || state === 'post' ? state : 'pre',
    cut_made,
    cut_line: cut_made && e?.tournament?.cutRound ? (e.tournament.cutScore ?? null) : null,
    rows,
  };
}
