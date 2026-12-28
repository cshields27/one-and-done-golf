import { createContext, useContext } from 'react';
import type { Api } from './data/api';
import type { League } from './domain/types';

export interface LeagueContext {
  d: League;
  api: Api;
  /** Runs a change, reloads the league and shows the outcome. Resolves to false if it failed. */
  run(change: () => Promise<unknown>, done: string): Promise<boolean>;
  busy: boolean;
}
export const Ctx = createContext<LeagueContext | null>(null);
export function useLeague(): LeagueContext {
  const c = useContext(Ctx);
  if (!c) throw new Error('useLeague outside the app');
  return c;
}
export const memberName = (d: League, id: number) => d.members.find((m) => m.id === id)?.name ?? 'Unknown';
export const golferName = (d: League, id: number | null) =>
  id == null ? 'No pick' : (d.golfers.find((g) => g.id === id)?.name ?? 'Unknown');
export const hasStarted = (e: { deadline: string | null; final: boolean }) =>
  e.final || (e.deadline != null && new Date(e.deadline) <= new Date());
