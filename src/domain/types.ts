// Mirrors supabase/migrations. Change both together.
export interface Member {
  id: number;
  name: string;
  active: boolean;
}
export interface MemberPrivate {
  member_id: number;
  email: string | null;
  is_admin: boolean;
  paid: boolean;
  notes: string;
}
export interface LeagueEvent {
  week: number;
  name: string;
  deadline: string | null;
  is_major: boolean;
  has_cut: boolean;
  pot: number;
  cut_line: number | null;
  final: boolean;
  starts_on: string | null;
  espn_id: string | null;
  /** Load the field and tee times by itself. */
  auto_field: boolean;
}
export interface FieldSync {
  week: number;
  checked_at: string;
  ok: boolean;
  message: string;
}
export interface Golfer {
  id: number;
  name: string;
  active: boolean;
}
export interface FieldRow {
  week: number;
  golfer_id: number;
  tee_time: string | null;
}
export interface Pick {
  member_id: number;
  week: number;
  golfer_id: number;
  updated_at?: string;
}
export type ResultStatus = 'made' | 'cut' | 'wd';
export interface Result {
  week: number;
  golfer_id: number;
  score: number;
  status: ResultStatus;
  winner: boolean;
}
export interface Adjustment {
  id: number;
  member_id: number;
  week: number;
  strokes: number;
  reason: string;
}
export interface Settings {
  id: number;
  league_name: string;
  season: number;
  entry_fee: number;
  winner_bonus: number;
  major_multiplier: number;
  missed_pick: number;
  double_missed_in_majors: boolean;
  tiebreak_wins: boolean;
  lock_at_tee_time: boolean;
  regular_pot: number;
  target_members: number;
}
export interface Payout {
  place: number;
  amount: number;
}
export interface LeagueRecord {
  id: number;
  title: string;
  holder: string;
  detail: string;
  season: string;
}

export interface League {
  me: number;
  admin: boolean;
  members: Member[];
  events: LeagueEvent[];
  golfers: Golfer[];
  field: FieldRow[];
  picks: Pick[];
  results: Result[];
  adjustments: Adjustment[];
  settings: Settings;
  payouts: Payout[];
  records: LeagueRecord[];
  /** The passcode for joining. Null when joining is closed or the caller is not a commissioner. */
  joinCode: string | null;
  /** The last automatic field check for each week. Empty unless the caller is a commissioner. */
  fieldSync: FieldSync[];
  /** Emails and payments. Empty unless the caller is a commissioner. */
  priv: MemberPrivate[];
}

export interface LiveRow {
  name: string;
  score: number | null;
  status: ResultStatus;
  winner: boolean;
  position: string;
  thru: string;
  tee_time: string | null;
}
export interface LiveBoard {
  state: 'pre' | 'in' | 'post';
  cut_line: number | null;
  cut_made: boolean;
  rows: LiveRow[];
}
