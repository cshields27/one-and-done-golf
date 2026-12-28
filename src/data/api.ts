import type { League, LiveBoard } from '../domain/types';

export type Table =
  | 'members'
  | 'member_private'
  | 'events'
  | 'golfers'
  | 'results'
  | 'adjustments'
  | 'settings'
  | 'season_payouts'
  | 'records'
  | 'join_code';
export type Row = Record<string, unknown>;

/** Everything the screens may do. Two implementations: supabase.ts (real) and demo.ts (sample data). */
export interface Api {
  demo: boolean;
  email(): Promise<string | null>;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** null when the signed-in email is not on the roster. */
  load(): Promise<League | null>;
  /** Adds the signed-in person under this name, if the passcode is right. */
  join(code: string, name: string): Promise<void>;
  submitPick(week: number, golfer: number): Promise<void>;
  clearPick(week: number): Promise<void>;
  adminSetPick(member: number, week: number, golfer: number | null): Promise<void>;
  pickStatus(week: number): Promise<{ member_id: number; picked: boolean }[]>;
  setField(week: number, rows: { golfer_id: number; tee_time: string | null }[]): Promise<void>;
  /** The picks of one week that this person may see right now. */
  weekPicks(week: number): Promise<League['picks']>;
  live(espnId: string): Promise<LiveBoard>;
  insert(table: Table, rows: Row[]): Promise<Row[]>;
  upsert(table: Table, rows: Row[]): Promise<void>;
  update(table: Table, match: Row, patch: Row): Promise<void>;
  remove(table: Table, match: Row): Promise<void>;
}
