# TOPG Journal

A trading journal built around one strategy, TOPG. Every trade is logged against
TOPG's own checklist, so the journal answers one question: how closely was TOPG
followed, and what did that earn?

This is the MVP from the product requirements document (Draft v1.0, 17 Dec 2026).

## Run it

```bash
npm install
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

## Storage: local first, Supabase ready

There are no Supabase credentials yet, so the app stores everything in the
browser's IndexedDB: the account, blueprint versions, trades and screenshots. All
reads and writes go through `src/lib/db.ts`, and the domain types in
`src/lib/types.ts` mirror the Postgres schema, so moving to Supabase means
re-implementing that one module.

- `supabase/migrations/0001_init.sql` holds the 16-table schema from the PRD, with
  row-level security on every table and a private `screenshots` bucket.
- **Back up regularly:** Data & settings → *Download full backup* saves a JSON
  file with screenshots included, and *Restore backup* loads it on any device. Clearing
  browser data deletes the journal.
- Sign-in (email or Google) arrives with the Supabase move. In local mode the
  journal belongs to whoever uses the browser.

## Decisions the PRD left open

These are placeholders, all editable in the blueprint (see the PRD's Open questions):

- **Session windows (IST):** Asia 05:30–09:30 (allowed), London 12:30–16:30
  (blocked), New York 18:30–22:30 (allowed). Rule 2 ("SMT timings") checks the
  allowed windows; rule 3 checks the derived session isn't blocked.
- **Component types:** MTA trend, SMT divergence, 0.5 Fib entry and 1.5 Fib SL are
  Required; TJL, QML and Double Top/Bottom are Bonus; 2-candle retracement is
  Optional. An entry model's own components also count as Required for that trade.
- **Entry models:** SMT + QML, SMT + Double Top/Bottom, SMT + TJL, 2-candle retracement.
- **Badges:** Clean = 100%; Rules broken = any Critical breach; Minor slips = any
  other breach (the PRD doesn't place Major-only breaches, so they count as Minor slips).
- **Rule 8 (lot size):** a lot at or below 0.06 per position counts as followed
  ("split the risk when unsure").
- **P&L:** calculated from prices × lots × positions × contract size (100 oz per
  lot, set in the blueprint), including partials, commission and swap. A P&L typed from
  the broker statement takes priority.
- **Minimum R:R** shows as an inline warning. Add a rule using the "Planned R:R ≥
  minimum" auto check if it should count toward compliance.
- **Rich text** fields are plain multi-line text for now.
