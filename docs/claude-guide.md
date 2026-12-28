# Working on this project with Claude

A private league site: about 31 members, one golfer a week, season-long score to par, real prize money.
Wrong scores, leaked picks and late picks are the bugs that matter. Setup steps are in README.md, and the
reasons behind choices are in docs/decisions.md.

## Commands
- `npm run dev`: runs the site. With no `.env.local` it uses the demo league, so UI work needs no accounts.
- `npm run check`: lint, types, tests and build. **Must pass before every commit.** CI runs the same thing.
- `npm run fix`: formats and fixes lint. Never hand-format.
- `npx vite build --mode single`: writes the one-file shareable demo to `dist-demo/`.

## Map
- `supabase/migrations/`: tables, access rules and pick functions. **The security boundary.**
- `src/domain/`: pure logic. `scoring.ts` has every scoring and money rule, `espn.ts` parses the score feed.
- `src/data/`: `api.ts` is the interface, `supabase.ts` the real one, `demo.ts` the sample one. Keep both working.
- `src/pages/`: screens. They decide what to show, never what is allowed.
- `api/live.ts`: the only server code. A cached proxy to ESPN, with no secrets.

## Rules for changes
1. A rule about who may see or do something goes in SQL, with a test in `tests/database.test.ts`.
2. A scoring or money change starts with a failing case in `tests/scoring.test.ts`. Update the Rules page too.
3. **Migrations run on the live database as soon as they reach `main`.** Never edit one that has been applied. Add a new one: `npx supabase migration new <name>`.
   New tables need row security, a policy and explicit grants; copy the pattern in the first migration.
4. When a table changes, update `src/domain/types.ts` and `src/data/demo.ts` in the same commit.
5. Picks are written only through `submit_pick`, `clear_pick` and `admin_set_pick`. Never grant writes on `picks`.
6. ESPN's feed is unofficial. Treat every field as optional, and never let it finalize a week by itself.
7. No service-role or secret key in this repo, in `VITE_*` variables or in the browser.
8. Relative imports reachable from `api/` need a `.js` ending, because Vercel runs them as native ES modules.
9. Prefer no new dependency. If one is needed, say why in docs/decisions.md.

## Working style
Small branches and pull requests, one concern each. Say what you could not test, especially anything that
needs a real Google sign-in, a live tournament or the production database. Ask before touching production data.
