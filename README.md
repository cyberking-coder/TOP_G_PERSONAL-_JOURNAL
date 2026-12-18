# TOPG Journal

A trading journal built around one strategy, TOPG. Every trade is logged against
TOPG's own checklist, so the journal answers one question: how closely was TOPG
followed, and what did that earn?

This is the MVP from the product requirements document (Draft v1.0, 17 Dec 2026).

## Run it

```bash
npm install
cp .env.example .env.local   # optional: fill in for cloud mode, see below
npm run dev        # http://localhost:3000
npm test           # unit tests for the rules engine, grading, P&L and analytics
npm run build && npm start
```

Node 20 or later.

## What's in the MVP

| PRD area | Where |
| --- | --- |
| First-time setup (account, preloaded TOPG v1.0) | `/setup` |
| Daily rules gate, once per IST day, locks Add Trade | `src/components/RulesGate.tsx` |
| TOPG blueprint editor with versioning (profile, sessions, components, entry models, risk, rules, grading) | `/blueprint` |
| Add/edit trade, steps A–F, Executed / Missed setup / Rule-break, "Journal X% complete" | `src/components/TradeForm.tsx` |
| Auto session from entry time, override flagged | `src/lib/time.ts` |
| Setup grade A+/A/B (plus C when more than one Required item is missing) | `src/lib/grading.ts` |
| Rules compliance engine: auto checks, inline warnings, weighted score, badges | `src/lib/rules.ts` |
| Derived fields recalculated on every save (R:R, risk, P&L, R, completeness, compliance) | `src/lib/derive.ts` |
| Before/after screenshots: drag, paste, camera roll, TradingView link; WebP 1920 px + 400 px thumbs; side-by-side, overlay slider, full screen zoom/pan | `src/components/Screenshots.tsx`, `src/app/api/tv-snapshot` |
| Plan a trade: GO / NO-GO, then turn the plan into a trade | `/plan` |
| Journal list: tabs, filters, sort, search, right-side drawer | `/journal` |
| Dashboard: KPIs with 1D–All, equity curve, monthly P&L, calendar (P&L or compliance), Followed vs. broken, Cost of each rule, session / entry model / combination / grade / hour / weekday breakdowns, TOPG Edge card, missed setups, discipline challenge | `/` |
| CSV export of every field; single-trade PDF (print page) | `src/lib/csv.ts`, `/trades/print` |
| Dark theme by default, light toggle, installable PWA, 375 px layout | `src/app/globals.css`, `public/manifest.webmanifest` |

## Storage: cloud (Supabase) or this browser

The app runs in one of two modes, picked at build time:

| | Cloud mode | Local mode |
| --- | --- | --- |
| When | All three Supabase env vars are set | They're empty |
| Sign-in | Email and password, or Google | None |
| Data | Supabase Postgres + private Storage bucket, on every device | This browser's IndexedDB only |
| Calculated fields | Recalculated on the server (`/api/trades`); users can't write trades directly | Recalculated in the browser |

All reads and writes go through one interface (`src/lib/repo/types.ts`), with
`repo/supabase.ts` and `repo/local.ts` as the two implementations.

### Connect Supabase

1. **Create a project** at supabase.com.
2. **Create the schema.** Either paste `supabase/migrations/0001_init.sql` and
   then `supabase/migrations/0002_grants.sql` into the dashboard's SQL Editor and
   run each, or use the CLI:
   ```bash
   npx supabase link --project-ref <your-project-ref>
   ```
   ```bash
   npx supabase db push
   ```
   This creates the 16 tables, row-level security on every one, the
   `screenshots` Storage bucket (private, 10 MB, images only) and three functions:
   `bootstrap_account` (first-time setup), `create_strategy_version`
   (blueprint versions) and `upsert_trade` (server-only). `0002_grants.sql`
   gives the API roles access to those tables. Some projects don't grant it
   automatically, and without it every request fails with "permission denied".
   To confirm, run `supabase/verify.sql` in the SQL Editor: every row should show `true`.
3. **Set the environment variables** from Project Settings → API, in `.env.local`
   for development and in Vercel for production (see `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: the anon/publishable key
   - `SUPABASE_SERVICE_ROLE_KEY`: the service-role/secret key. **Server only.**
     Never add `NEXT_PUBLIC_` to it and never commit it.
4. **Configure Auth** (Authentication → URL Configuration): set the Site URL to
   your deployed address, such as `https://topg-journal.vercel.app`, and add
   `http://localhost:3000` to the Redirect URLs for development.
5. **Optional, Google sign-in:** Authentication → Providers → Google. Enter an
   OAuth client ID and secret from Google Cloud Console; the authorised redirect
   URI is `https://<project-ref>.supabase.co/auth/v1/callback`. Without this,
   the "Continue with Google" button shows an error and email sign-in still works.
6. **Redeploy.** The first sign-up creates the account and the TOPG v1.0
   blueprint. If you used local mode before, open Data & settings in the
   same browser and use **Copy to cloud**, or import a backup file.

### Run Supabase locally (optional, needs Docker)

```bash
npx supabase start
```

It prints a local API URL and keys; put them in `.env.local`, then run
`npm run dev`. Use `npx supabase db reset` to re-apply the migration.

### Security model

- Every table has row-level security limited to the owner's rows.
- Trades and their child rows (components, rule checks, partials, tags,
  screenshots) are read-only to signed-in users. Only `/api/trades`, which
  checks the user's token and account ownership, can write them, and it
  recalculates grade, R, P&L, risk, completeness and compliance on every save.
- A blueprint version can't be edited after it's created; editing makes a new one.
- Screenshots live under `<user id>/<trade id>/` in the private bucket and are
  read with the user's own session. Deleting a trade deletes its files.
- **Delete my account** (Data & settings) removes every file, every row and the sign-in.
- In local mode, the journal belongs to whoever uses the browser. Back it up
  from Data & settings.

## TOPG defaults

The default blueprint follows the TopG-Forex playbook only (no SMT or Fib items). All of it is editable in the blueprint:

- **Session windows (IST):** Asia 05:30–09:30 (allowed), London 12:30–16:30
  (blocked), New York 18:30–22:30 (allowed). Rule 2 checks the allowed windows;
  rule 3 checks the derived session isn't blocked.
- **Components:** MTA Daily → 4H → 1H, Structure confirmed (2CR) and LTF
  confirmation are Required. CHOCH, A++ level (QML), TJL 2, DB / DT, supply &
  demand and ISS levels are Bonus. RBS / SBR, engulfing and double CHOCH are Optional.
  An entry model's own components also count as Required for that trade.
- **Entry models:** TJL, QML, DT, DB, M15 A+, EXT A+, M15, M5, M5 A+, ISS L4 A+, H1 A+.
  A trade or plan can combine several (e.g. QML + M15 A+): every chosen model's
  components count, and Analysis groups the combination as its own setup. In
  cloud mode this needs `supabase/migrations/0004_model_combos.sql` (run it once
  in the Supabase SQL editor).
- **Daily Plan:** four steps (market, setup, checklist, critical rules) with a live
  GO / NO-GO verdict. The plan is kept for the day and carries into Add trade.
- **Your own rules come first:** max 2 trades a day and none after the first win;
  London stays blocked.
- **Older accounts** that still have SMT / Fib items are upgraded automatically to a new
  blueprint version on the next load. Your own rules, sessions and numbers are kept.
  Trades logged on the old version are moved to the TOPG checklist when you journal them.
- **Logging a trade is 3 steps, each saved on its own:**
  1. **Trade:** date, time, instrument, session, entry model, lot size, long / short.
  2. **Journal:** result (prices, exit), setup checklist, rules followed / broken,
     emotions, mistakes, screenshots.
  3. **Review:** what you did right and wrong against the playbook, a 1–10 process score
     (rules 4, setup 3, execution 1.5, psychology 1.5; not P&L), and the pre-trade
     analysis, post-trade review and lessons written for you from the journal.
- **Commission** is fixed at −0.25 per trade.
- **Badges:** Clean = 100%; Rules broken = any Critical breach; Minor slips = any
  other breach (the PRD doesn't place Major-only breaches, so they count as Minor slips).
- **Rule 12 (lot size):** a lot at or below 0.06 per position counts as followed
  ("split the risk when unsure").
- **P&L:** calculated from prices × lots × positions × contract size (100 oz per
  lot, set in the blueprint), including partials, commission and swap. A P&L typed from
  the broker statement takes priority.
- **Minimum R:R** shows as an inline warning. Add a rule using the "Planned R:R ≥
  minimum" auto check if it should count toward compliance.
- **Rich text** fields are plain multi-line text for now.
