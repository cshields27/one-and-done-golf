# PGA Golf League

A hobby project: the site for a one-and-done golf league among friends. The code is public so league members can
help build it.

It isn't a business. There are no ads, fees or subscriptions, and the site doesn't handle payments. It isn't
affiliated with the PGA Tour, the PGA of America or ESPN.

Run `npm install && npm run dev` to open the demo league. No accounts are needed.

- **Want to help, or need access?** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Running the league?** [docs/commissioners.md](docs/commissioners.md)
- **Working on it with Claude?** [docs/claude-guide.md](docs/claude-guide.md)

## Where it runs
- Live site: https://pgagolfleague.vercel.app (also one-and-done-golf-ecru.vercel.app; Vercel deploys every push to `main`)
- Database: Supabase project `mxlpgwhzncbqykzackvm`, US East
- Practice league: add `?demo` to the address. Sample data, nothing saved. Good for trying commissioner tools.
- Preview deployments have no Supabase settings, so they show the demo and never touch the live league.

## Set it up from scratch
1. **Supabase.** Create a project, then from this folder:
   `npx supabase login`, `npx supabase link --project-ref <ref>`, `npx supabase db push`.
2. **Google sign-in.** In Google Cloud, set up the consent screen (External) and publish it to production.
   Create an OAuth client of type Web application with the redirect URI
   `https://<ref>.supabase.co/auth/v1/callback`. In Supabase, under Authentication > Providers, turn Google on,
   paste in the client ID and secret, and turn the Email provider off.
3. **First commissioner.** Put your roster name and Google email in `supabase/first_commissioner.sql`
   and run it in the Supabase SQL editor. Do not commit your edit.
4. **Vercel.** Import the GitHub repo. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then deploy.
5. **Redirects.** In Supabase, under Authentication > URL configuration, set the Site URL to the Vercel address,
   and add `http://localhost:5173` as a redirect URL for local work.
6. **Members.** Sign in and set a passcode under Commissioner > Roster. Share it with the site link. Members sign in
   with Google, then enter their name and the passcode once, so nobody has to collect emails.

Keep preview deployments away from the live league: give Vercel's Preview environment no Supabase
variables, and it will show the demo.

## Each week (commissioner)
1. When tee times are out, usually Tuesday or Wednesday: Commissioner > Week > **Load field and tee times**.
   Until then, picks lock at an early placeholder time.
2. After the event: **Load scores from ESPN**, check them, **Save results**, then **Make this week final**.

If ESPN is down, every number can be typed in. Before the season, run a practice week with a few members.
