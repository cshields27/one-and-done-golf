import { createClient } from '@supabase/supabase-js';
import type { League } from '../domain/types';
import type { Api, Row } from './api';

export function supabaseApi(url: string, key: string): Api {
  const sb = createClient(url, key, { auth: { flowType: 'pkce' } });
  function ok<T>({ data, error }: { data: T; error: { message: string } | null }): T {
    if (error) throw new Error(error.message);
    return data;
  }
  const rpc = async <T>(fn: string, args?: Row) => ok(await sb.rpc(fn, args)) as T;
  // The API returns at most 1,000 rows a call, and a season of fields is larger than that.
  async function all<T>(table: string, ...order: string[]): Promise<T[]> {
    const out: T[] = [];
    for (let at = 0; ; at += 1000) {
      let q = sb.from(table).select('*');
      for (const o of order) q = q.order(o);
      const rows = ok(await q.range(at, at + 999)) as T[];
      out.push(...rows);
      if (rows.length < 1000) return out;
    }
  }
  return {
    demo: false,
    async email() {
      return (await sb.auth.getSession()).data.session?.user.email ?? null;
    },
    async signIn() {
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: location.origin, queryParams: { prompt: 'select_account' } },
      });
      if (error) throw new Error(error.message);
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async load() {
      const me = await rpc<number | null>('my_member_id');
      if (me == null) return null;
      const admin = await rpc<boolean>('is_admin');
      const [
        members,
        events,
        golfers,
        field,
        picks,
        results,
        adjustments,
        settings,
        payouts,
        records,
        priv,
        code,
        fieldSync,
      ] = await Promise.all([
        all<League['members'][0]>('members', 'name'),
        all<League['events'][0]>('events', 'week'),
        all<League['golfers'][0]>('golfers', 'name'),
        all<League['field'][0]>('event_field', 'week', 'golfer_id'),
        all<League['picks'][0]>('picks', 'week', 'member_id'),
        all<League['results'][0]>('results', 'week', 'golfer_id'),
        all<League['adjustments'][0]>('adjustments', 'id'),
        all<League['settings']>('settings', 'id'),
        all<League['payouts'][0]>('season_payouts', 'place'),
        all<League['records'][0]>('records', 'id'),
        admin ? all<League['priv'][0]>('member_private', 'member_id') : [],
        admin ? all<{ code: string | null }>('join_code', 'id') : [],
        admin ? all<League['fieldSync'][0]>('field_sync', 'week') : [],
      ]);
      if (!settings[0]) throw new Error('The season data has not been loaded.');
      return {
        me,
        admin,
        members,
        events,
        golfers,
        field,
        picks,
        results,
        adjustments,
        settings: settings[0],
        payouts,
        records,
        priv,
        joinCode: code[0]?.code ?? null,
        fieldSync,
      };
    },
    async join(code, name) {
      const r = await rpc<{ error?: string }>('join_league', { p_code: code, p_name: name });
      if (r.error) throw new Error(r.error);
    },
    submitPick: (week, golfer) => rpc('submit_pick', { p_week: week, p_golfer: golfer }),
    clearPick: (week) => rpc('clear_pick', { p_week: week }),
    adminSetPick: (member, week, golfer) =>
      rpc('admin_set_pick', { p_member: member, p_week: week, p_golfer: golfer }),
    pickStatus: (week) => rpc('pick_status', { p_week: week }),
    setField: (week, rows) => rpc('set_field', { p_week: week, p_rows: rows }),
    weekPicks: async (week) => ok(await sb.from('picks').select('*').eq('week', week)) as League['picks'],
    async live(id) {
      const r = await fetch(`/api/live?event=${encodeURIComponent(id)}`);
      const body = await r.json().catch(() => ({ error: 'Live scores are not available right now.' }));
      if (!r.ok) throw new Error(body.error);
      return body;
    },
    insert: async (t, rows) => ok(await sb.from(t).insert(rows).select()) as Row[],
    async upsert(t, rows) {
      ok(await sb.from(t).upsert(rows));
    },
    async update(t, match, patch) {
      const rows = ok(await sb.from(t).update(patch).match(match).select());
      if (!rows?.length) throw new Error('Nothing was changed.');
    },
    async remove(t, match) {
      ok(await sb.from(t).delete().match(match));
    },
  };
}
