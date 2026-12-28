# Helping with the league site

Live site: https://pgagolfleague.vercel.app
Practice league: https://pgagolfleague.vercel.app/?demo (made-up data, nothing is saved)

## What access do I need?

| I want to | Ask Connor for |
|---|---|
| Make picks | The site link and passcode |
| Run the league: picks, results, roster, payouts, records | Commissioner on the site. See [docs/commissioners.md](docs/commissioners.md) |
| Change how the site looks or works | Collaborator on this GitHub repo |
| Load past seasons, or change the database | The Developer role in the Supabase organization |

Most people need only the first or second. Nobody needs Vercel: it updates the site from GitHub.
Google sign-in settings stay with Connor.

**Supabase shows everyone's hidden picks and email addresses.** If you have access, do not look at picks before
they are revealed, and do not share emails.

## Change the site

1. Install [Node](https://nodejs.org) 22 or newer, then:
   ```
   git clone https://github.com/cshields27/one-and-done-golf
   cd one-and-done-golf
   npm install
   npm run dev
   ```
   This opens the practice league. You need no accounts or keys.
2. Make a branch: `git checkout -b my-change`.
3. Make the change. Using Claude? Tell it to read `docs/claude-guide.md` first.
4. Run `npm run check`. It must pass.
5. Push the branch and open a pull request. Say what changed, and add a screenshot if it is visible.
6. Once the check passes and someone has looked at it, merge it. The live site updates in about a minute.

Collaborators may push small, checked changes straight to `main`, but remember that it is the live site. Use a pull
request for anything that touches scoring, money, sign-in, who can see picks, or the database.

## Change the database

The live database holds real picks and money, and has no automatic backups on our plan.

- Before changing anything, copy the tables you will touch (Table Editor > Export), or ask Connor.
- Changes to tables or rules go in a new file in `supabase/migrations/`, with a test. Merging does **not** apply it.
  Agree on who will, then run `npx supabase db push`.
- Never edit picks or results in the Supabase dashboard. Use the Commissioner tab, which checks the rules.
- Never edit a migration that has already been applied.

## This repo is meant to be public

Do not commit passcodes, keys, emails, payment details or spreadsheets with people's names.

## Something is broken

Open an issue with what you did, what you expected and a screenshot. If it affects picks or scores before a
deadline, text Connor instead.
