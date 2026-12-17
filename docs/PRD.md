# TOPG Journal — Product Requirements Document

Dec 17, 2026 · @Anurag Rishi · Status: Draft v1.0

## Overview

TOPG Journal is a trading journal built around one strategy, TOPG. It logs every trade against TOPG’s own checklist, so it answers one question: how closely was TOPG followed, and what did that earn?

Generic journals such as ForexGreek, TradeZella and Tradervue accept any setup and mostly record price and P&L. TOPG Journal comes with the strategy already loaded: its components, sessions, entry models, SL/TP logic and rules. To log a trade, the trader ticks what was present, attaches before and after charts, and marks each rule as followed or broken.

**Product principles**

- **One strategy, in depth.** Every field maps to a part of TOPG. There is no generic “setup name” text box.
- **Manual first.** The MVP has no broker sync. Every entry is typed or uploaded by the trader.
- **Discipline next to P&L.** A rule-compliance score appears next to P&L on every screen.
- **Fast logging.** A complete entry takes under 2 minutes, and a draft can be saved in 30 seconds.
- **Strategy as data.** TOPG is stored as an editable, versioned blueprint. When the strategy changes, the forms change and old trades keep their version.

## Problem, goals and non-goals

**Problem.** A generic journal records entry, exit and P&L. It does not record whether the TOPG setup was valid, which components were present, or which rule was broken. The trader therefore can’t answer the questions that matter: “Do I make money when I follow TOPG exactly?” and “What does breaking rule X cost me?”

**MVP goals**

1. **G1:** Log every TOPG trade (and every missed TOPG setup) with its full strategy context: session, time, date, entry model, components present, rules followed, and before/after screenshots.
2. **G2:** Score rule compliance per trade, automatically where the data allows, and track it over time.
3. **G3:** Show which TOPG variations perform best, by session, entry model and component combination.
4. **G4:** Make post-trade review visual, with before/after screenshots side by side.

**Non-goals for the MVP:** broker or MT5 sync, more than one strategy, a community or leaderboard, backtest replay, AI-written reports, an economic calendar, and billing. Section “Release scope” places these in later phases.

## Target users

| User | What they need | In MVP |
| --- | --- | --- |
| TOPG trader (primary) | Log TOPG trades on XAUUSD quickly, see compliance next to P&L, and review before/after charts | Yes |
| Strategy owner (admin) | Define and edit the TOPG blueprint: components, entry models, sessions, rules | Yes (same person as the trader in the MVP) |
| TOPG students | Use the same blueprint read-only and journal their own trades | Phase 2 |
| Mentor or reviewer | Read a student’s journal and comment on trades | Phase 3 |

## Reference analysis: ForexGreek Journal

TOPG Journal takes the look and the core journaling loop of [ForexGreek Journal](https://journal.forexgreek.com/), reviewed on 17 Dec 2026 in a logged-in account. It drops ForexGreek’s multi-purpose modules and puts a strategy-specific trade form and rules engine in their place.

| ForexGreek feature | What it does there | TOPG Journal decision |
| --- | --- | --- |
| Dashboard KPIs | Total, realized and unrealized P&L, win rate, average R:R, profit factor, trade count, average rating, average win and loss, best and worst trade, with 1D/1W/1M/3M/All filters | Keep (MVP), and add a Compliance % KPI |
| Equity curve and monthly P&L | Performance line and monthly bars with trade counts | Keep (MVP) |
| Performance calendar | Day heatmap of profit and loss over about 19 weeks | Keep (MVP), with a toggle to colour days by compliance instead |
| Session performance | P&L by Asia, London/NY overlap and New York | Keep, using the session windows defined in the TOPG blueprint |
| “Your edge” card | Names the best setup, e.g. “SMT: $196 across 4 trades at 75% win rate” | Adapt: find the best TOPG component combination and entry model |
| Trading rules pop-up | “Read before you trade today”: numbered rules, an “I’ve read my rules” checkbox, and an Edit rules link | Keep as the daily gate, and extend it to rule checks on every trade |
| Journal list | All, Journaled and Pending tabs; 7/30/90 days or all time; sort by newest, oldest, best or worst P&L | Keep (MVP), and add TOPG filters |
| Trade detail | Pre-trade analysis, post-trade review, emotions, lessons learned, planned R:R, 1–10 rating, “Journal X% complete” | Keep (MVP) and add TOPG sections |
| Trades and broker sync | Full history, account switcher, broker sync | Skip sync. Multiple accounts come in Phase 2 |
| Analytics | Sessions, symbols, streaks | Keep sessions and streaks. Symbols are low value with one instrument |
| Prop firm tracker | Challenge rules, drawdown limits, pass/fail | Phase 2 |
| Tools | Position size calculator, market hours | Phase 2 (lot size calculator) |
| AI reports | AI-written performance reviews | Phase 3 |
| Economic calendar | Events with impact and countdown | Phase 3 |
| Backtest replay, community, plans | Candle replay, lounge and leaderboard, Free/Pro/Elite plans | Skip |

**Gap TOPG Journal fills:** ForexGreek stores the strategy as a single tag (“SMT”) on each trade. It never records which parts of the setup were present or which rule was broken on that trade. TOPG Journal makes both into structured data.

## Core MVP: TOPG Strategy Blueprint

The TOPG strategy is stored once as a structured blueprint, and every form, checklist, filter and chart reads from it. Each detail of TOPG is entered here one time and then appears automatically in every trade entry.

**Blueprint parts**

1. **Strategy profile:** name (TOPG), version number, a full rich-text description with images, the instruments (default XAUUSD), the bias timeframe and entry timeframe (for example H1/M15 bias and M1 entry), and the effective-from date.
2. **Sessions and time windows:** each window has a name, start and end time in IST, and an allowed or blocked flag. These drive the automatic session label on each trade and the time rules.
3. **Components (confluences):** the pieces that make up a TOPG setup. Each has a name, a description, an example chart image, a type (Required, Optional or Bonus) and a weight from 1 to 5.
4. **Entry models:** named TOPG entry variants. Each has a description, the components it needs, and an example image.
5. **Risk, SL and TP logic:** default lot size, number of positions, SL placement rule, TP placement rule, minimum R:R, and maximum risk per trade.
6. **Rules:** each rule has text, a category (Pre-trade, Session, Entry, Risk, Management, Daily, Process), a severity (Critical, Major or Minor), and a check method (Auto, Semi-auto or Manual).
7. **Setup grading:** a component score maps to a grade: A+ when all Required items and at least 2 Bonus items are present, A when all Required items are present, B when one Required item is missing. Thresholds can be edited.

**Versioning.** Editing the blueprint creates a new version, such as v1.1. Each trade stores the version it was logged under, so old trades keep their original checklist. Analytics can be filtered by blueprint version.

**Reference panel.** While logging a trade, a side panel shows the TOPG description, the selected entry model’s description, and its example images. The trader can compare the live chart with the textbook setup.

### Draft seed for v1.0 (to be confirmed by the strategy owner)

The items below come from Anurag’s current XAUUSD rules and setup notes. They are placeholders until TOPG is formally specified (see Open questions).

**Components (draft):** HTF trend via multi-timeframe analysis (MTA), SMT divergence, TJL, QML, Double Top or Double Bottom, 2-candle retracement, 0.5 Fib entry zone, 1.5 Fib SL level.

| # | Rule (draft) | Category | Severity | Check |
| --- | --- | --- | --- | --- |
| 1 | Maximum 2 trades a day; no more trades after the first win | Daily | Critical | Auto: count of the day’s trades and earlier results |
| 2 | Trade only during SMT timings | Session | Critical | Auto: entry time vs. window |
| 3 | Trade the Asia and New York sessions only; skip London | Session | Critical | Auto |
| 4 | Maximum 1 entry per session | Session | Major | Auto |
| 5 | Do MTA and identify the trend before trading | Pre-trade | Critical | Manual |
| 6 | If the setup doesn’t appear, don’t trade | Pre-trade | Critical | Semi-auto: all Required components ticked |
| 7 | Open 2 positions at the 0.5 Fib level | Entry | Major | Semi-auto: position count and entry zone |
| 8 | Same lot size, 0.06; split the risk when unsure | Risk | Major | Auto: lot field |
| 9 | SL at the 1.5 level; never move the SL | Management | Critical | Manual plus an “SL moved?” field |
| 10 | Journal every trade | Process | Minor | Auto: journal completeness |

## Trade entry form

The Add Trade form has six steps on one scrollable page, with a progress bar showing “Journal X% complete”. Only the step A fields marked Required are needed to save a draft. A trade counts as complete when steps A–F are filled and both screenshots are attached.

There are three entry types: **Executed trade**, **Missed setup** (a valid TOPG setup that wasn’t taken; execution fields hidden) and **Rule-break trade** (a trade taken without a valid setup, logged so its cost is visible).

### A. Basics

| Field | Input | Required | Notes |
| --- | --- | --- | --- |
| Trade ID | Auto | — | Sequential, e.g. TG-0042 |
| Entry type | Segmented control | Yes | Executed, Missed setup or Rule-break |
| Account | Dropdown | Yes | One account in the MVP |
| Date | Date picker | Yes | Defaults to today, in IST |
| Day of week | Auto | — | Derived from the date |
| Entry time | Time (HH:MM) | Yes | Stored in UTC, shown in IST |
| Exit time | Time (HH:MM) | For closed trades | Duration is calculated automatically |
| Session | Auto, can be overridden | — | Derived from entry time and the blueprint windows; an override is flagged |
| Instrument | Dropdown | Yes | Default XAUUSD |
| Direction | Long or Short | Yes | — |
| Status | Open or Closed | Yes | — |

### B. TOPG strategy

| Field | Input | Required | Notes |
| --- | --- | --- | --- |
| Strategy | Locked | — | Shows “TOPG v1.0”; the reference panel opens from here |
| Entry model | Dropdown from the blueprint | Yes | Fills in the expected components |
| HTF bias | Bullish, Bearish or Range | Yes | — |
| Bias and entry timeframes | Dropdowns | Yes | Defaults come from the blueprint |
| Components present | Checklist from the blueprint | Yes | Required items are marked; an example image shows on hover |
| Setup grade | Auto, can be overridden | — | A+, A or B from the component weights |
| Setup notes | Text | No | What made this a TOPG setup |

### C. Execution

| Field | Input | Required | Notes |
| --- | --- | --- | --- |
| Entry price | Number | Yes | Two positions are entered as two rows, or one average price |
| Number of positions | Number | Yes | Default 2 |
| Lot size | Number | Yes | Default 0.06 |
| Stop loss | Price | Yes | — |
| TP1 and TP2 | Prices | TP1 required | — |
| Planned R:R | Auto | — | From entry, SL and TP1 |
| Risk | Auto, in $ and % | — | Needs the account balance and the XAUUSD contract size |
| SL moved? | Yes or No, with direction | Yes | Feeds rule 9 |
| Exit price | Number | For closed trades | — |
| Exit reason | TP hit, SL hit, Breakeven, Manual close, or Partial then SL/TP | For closed trades | — |
| Partial closes | Rows of time, price and lots | No | — |
| P&L ($) | Auto, can be overridden | For closed trades | The manual value from the broker statement takes priority |
| Commission and swap | Number | No | — |
| Realized R and points | Auto | — | — |
| MAE and MFE | Price | No | Maximum adverse and favourable excursion |

### D. Rules

The form lists every blueprint rule as Followed, Broken or N/A. Auto rules are pre-filled and marked as auto. A Broken rule needs a one-line reason. The step shows a live compliance score and a Critical breach badge (see the next section).

### E. Screenshots

A Before slot (required) and an After slot (required for a complete trade), plus up to 6 labelled extras. See Before and after screenshots below.

### F. Review and psychology

| Field | Input | Notes |
| --- | --- | --- |
| Pre-trade analysis | Rich text | Can be written before entry when planning the trade |
| Post-trade review | Rich text | What happened compared with the plan |
| Emotions before, during and after | Tag chips | Calm, Confident, FOMO, Fear, Hesitant, Greedy, Revenge, Bored; custom tags allowed |
| Mistakes | Tag chips | Early entry, Late entry, Moved SL, Overtrading, Ignored HTF, Off-session, Wrong lot; custom tags allowed |
| Lessons learned | Text | — |
| Execution rating | 1–10 slider | — |
| Would take it again? | Yes or No | — |
| Free tags | Chips | — |

## Rules compliance engine

Every trade gets a compliance score, and any Critical breach marks the trade “Rules broken”, whatever the P&L. This is the feature that sets TOPG Journal apart from generic journals.

**Daily rules gate.** On the first visit of each trading day, a modal lists all active rules (as in ForexGreek). The trader ticks “I’ve read my rules and I’ll follow them today” to unlock Add Trade. The acknowledgement time is logged, and the Edit rules link opens the blueprint.

**Pre-trade check (optional).** “Plan a trade” opens steps B and D before entry. When every Critical rule and every Required component is satisfied, it shows **GO**. Otherwise it shows **NO-GO** with the failing items. The plan can be turned into the trade record afterwards.

**Auto-checks**

| Check | Data used | Example warning |
| --- | --- | --- |
| Trades per day | Count of trades on that date | “Rule 1: this is trade 3 today (max 2)” |
| Trading after a win | Results of earlier trades that day | “Rule 1: you already won today” |
| Time window | Entry time vs. the blueprint windows | “Rule 2: 14:10 IST is outside SMT timings” |
| Blocked session | Derived session | “Rule 3: London session is blocked” |
| Entries per session | Count by session and date | “Rule 4: 2nd entry in New York” |
| Lot size | Lot vs. the blueprint default | “Rule 8: 0.10 lots vs. 0.06” |
| Setup validity | Required components ticked | “Rule 6: QML not present” |
| SL moved | SL moved? field | “Rule 9: SL was moved” |
| Minimum R:R | Planned R:R | “Planned 1:1.2 is below the 1:2 minimum” |

Warnings appear inline as the form is filled in, before saving. They don’t block saving, because a rule-break trade must still be logged.

**Score formula.** Compliance % = sum of the weights of followed rules ÷ sum of the weights of applicable rules × 100. The weights are Critical 3, Major 2 and Minor 1, and N/A rules are left out. Each trade’s badge is **Clean** (100%), **Minor slips** (no Critical or Major breach), or **Rules broken** (any Critical breach).

**Discipline streak and challenge.** The app counts consecutive Clean trades and consecutive Clean sessions. A challenge tracker such as “20 clean sessions” shows progress, the current streak and the best streak.

## Before and after screenshots

Each trade has two required image slots and up to 6 optional ones, and the review screen shows Before and After side by side.

- **Slots:** Before (the setup at entry, required), After (the outcome after exit, required for a complete trade), and up to 6 extras, each labelled HTF, MTA, SMT pair, Entry TF, Management or Other.
- **Ways to add an image:** drag and drop, paste from the clipboard (Ctrl/Cmd+V), the phone camera roll, or a pasted TradingView snapshot link (tradingview.com/x/…), which the server fetches.
- **Limits:** PNG, JPG or WebP, up to 10 MB each. Images are converted to WebP at 1920 px maximum width, and 400 px thumbnails are generated.
- **Viewer:** side-by-side Before and After, a drag slider to overlay them, full-screen view, zoom and pan, and a caption on each image.
- **Storage:** a private bucket with signed URLs that expire after 1 hour. Deleting a trade deletes its images.
- **Phase 2:** drawing tools (lines, boxes, arrows, text) saved as a separate layer.

## Journal list, dashboard and analytics

The dashboard copies ForexGreek’s layout. Its main addition is a comparison: results when TOPG was followed versus results when it wasn’t.

### Journal list

- **Each row shows:** date and time, session, direction, entry model, P&L and R, setup grade, compliance badge, completeness %, and a thumbnail of the Before image.
- **Tabs:** All, Complete, Pending (missing review or screenshots), Missed setups.
- **Filters:** date range (7, 30 or 90 days, all time, or custom), session, entry model, direction, outcome (win, loss or breakeven), compliance badge, a specific rule broken, a component present, setup grade, emotion tag, and blueprint version.
- **Sort:** newest, oldest, best P&L, worst P&L, highest R, or lowest compliance.
- **Search:** across notes and tags.
- **Trade detail:** opens as a right-side drawer, the same pattern as ForexGreek.

### Dashboard

**KPIs** (with 1D, 1W, 1M, 3M and All filters): total P&L, win rate, average R:R, profit factor, expectancy in R, trade count, compliance %, current Clean streak, average rating, average win and loss, best and worst trade, and missed setups.

**Widgets**

1. Equity curve.
2. Monthly P&L bars with trade counts.
3. Performance calendar heatmap, switchable between P&L and compliance.
4. **Followed vs. broken:** win rate, expectancy and total P&L for Clean trades compared with Rules-broken trades.
5. **Cost of each rule:** for each rule, the number of breaches and the net P&L of trades that broke it, ranked.
6. Performance by session (Asia, New York, and any others defined).
7. Performance by entry model and by component combination.
8. Performance by setup grade (A+, A, B).
9. Time-of-day and day-of-week breakdowns.
10. **TOPG Edge card:** an automatic insight such as “Your best combination is SMT + QML in New York: 9 trades, 78% win rate, +2.4R average”.
11. Missed setups summary: count and hypothetical R missed.
12. Daily rules card and a discipline challenge progress bar.

**Export:** CSV of all trades with every field, and a PDF of a single trade’s detail page.

## Key user flows

The MVP has five flows. Logging a trade is the most important, and it must work one-handed on a phone.

**1. First-time setup**

1. Sign up with email or Google.
2. Create an account: name, starting balance, currency (USD) and type (Live, Demo or Prop challenge).
3. Review the preloaded TOPG v1.0 blueprint, and edit the components, windows and rules if needed.
4. Land on an empty dashboard with an “Add your first trade” prompt.

**2. Daily open**

1. Open the app, and the daily rules gate appears.
2. Tick the acknowledgement to reach the dashboard.
3. Optionally, use “Plan a trade” for a GO or NO-GO check.

**3. Log an executed trade**

1. Tap + Add Trade and choose Executed.
2. Fill in Basics; the session fills itself from the entry time.
3. Pick the entry model, tick the components present, and see the setup grade update.
4. Enter execution details; R:R and risk are calculated.
5. Review the auto-filled rules and mark the manual ones.
6. Paste the Before screenshot and save. The trade appears as Pending.
7. After exit, reopen the trade, add exit details, the After screenshot and the review, and save. The trade becomes Complete.

**4. Log a missed setup**

1. Tap + Add Trade and choose Missed setup.
2. Fill in the time, session, entry model, components, a Before image and the reason it was missed.
3. Optionally add a hypothetical exit to calculate the R that was missed.

**5. Weekly review**

1. Filter the journal to the last 7 days.
2. Read Followed vs. broken and Cost of each rule.
3. Open the Rules-broken trades and compare Before and After images.
4. Add lessons, then export a CSV or PDF if needed.

## Data model

The data model has 16 Postgres tables. The blueprint tables are versioned, and each trade references the exact blueprint version it was logged under.

| Table | Key fields |
| --- | --- |
| users | id, name, email, timezone (default Asia/Kolkata), created\_at |
| accounts | id, user\_id, name, type (live, demo or prop), currency, starting\_balance |
| strategies | id, owner\_id, name (TOPG), current\_version\_id |
| strategy\_versions | id, strategy\_id, version, description\_rich, instruments\[\], bias\_tf, entry\_tf, default\_lot, default\_positions, min\_rr, sl\_rule, tp\_rule, effective\_from |
| session\_windows | id, version\_id, name, start\_ist, end\_ist, allowed |
| components | id, version\_id, name, description, example\_image, type (required, optional or bonus), weight, sort |
| entry\_models | id, version\_id, name, description, example\_image, required\_component\_ids\[\] |
| rules | id, version\_id, text, category, severity, check\_method, auto\_check\_key, sort |
| trades | id, account\_id, version\_id, entry\_type, status, date, entry\_at\_utc, exit\_at\_utc, session, session\_overridden, instrument, direction, entry\_model\_id, htf\_bias, setup\_grade, entry\_price, positions, lots, sl, tp1, tp2, sl\_moved, exit\_price, exit\_reason, pnl, commission, r\_planned, r\_realized, mae, mfe, compliance\_pct, badge, completeness\_pct, rating, notes fields, created\_at |
| trade\_components | trade\_id, component\_id, present |
| trade\_rule\_checks | trade\_id, rule\_id, result (followed, broken or n/a), auto, reason |
| trade\_partials | id, trade\_id, closed\_at, price, lots |
| screenshots | id, trade\_id, slot (before, after or extra), label, storage\_path, caption, sort |
| tags and trade\_tags | id, user\_id, kind (emotion, mistake or free), name, and the join to trades |
| daily\_acknowledgements | user\_id, date, acknowledged\_at, version\_id |

Row-level security limits every table to the owner’s rows. Calculated fields (R, compliance, completeness) are recalculated on the server on every save, so the client can’t change them directly.

## Tech stack and non-functional requirements

The recommended stack is Next.js with Supabase. It matches the stack already explored for a TradeFXBook-style journal, and one developer can ship the MVP with it.

| Layer | Choice |
| --- | --- |
| Frontend | Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui; installable as a PWA |
| Charts | Recharts |
| Backend | Supabase: Postgres, Auth (email and Google), Storage, Row-level security, Edge Functions for TradingView image fetch and image processing |
| Hosting | Vercel for the frontend, Supabase Cloud for the backend |
| Alternative | A Laravel API with the same schema, if the team standardises on Laravel |

**Non-functional requirements**

- **Performance:** the dashboard loads in under 2 s with 5,000 trades, and saving a trade with images takes under 3 s on 4G.
- **Mobile:** the whole Add Trade flow works at 375 px width, with screenshots from the camera roll.
- **Time:** times are stored in UTC and shown in IST, and session windows are defined in IST.
- **Look:** dark theme by default with a light toggle, and the ForexGreek-style green-on-black palette.
- **Data safety:** daily automatic backups, CSV export of all data at any time, and full account deletion on request.
- **Accessibility:** keyboard navigation for the whole form, WCAG AA contrast, and labels on every input.
- **Precision:** prices stored as numeric(12,5) and money as numeric(14,2), with no floating-point arithmetic for P&L.

## Release scope

The MVP ships the single-strategy manual journal, which is everything in the sections above. Sync, automation and multi-user features come in Phases 2 and 3.

| Phase | Scope |
| --- | --- |
| MVP | Auth; one account; the TOPG blueprint editor with versioning; the full trade form (Executed, Missed setup, Rule-break); the daily rules gate; auto and manual rule checks with compliance scoring; before/after screenshots; journal list with filters; the dashboard with all 12 widgets; CSV and PDF export |
| Phase 2 | Multiple accounts; a prop-firm tracker (daily and max drawdown, and consistency rules such as FundingPips’ 15% rule); MT5 statement CSV import; a lot size calculator; drawing tools on screenshots; student seats sharing a read-only TOPG blueprint |
| Phase 3 | Live MT5 sync via MetaApi; weekly AI reviews written with the Claude API; WhatsApp alerts and logging trades by WhatsApp; an economic calendar; mentor comments on student trades |

## Success metrics and acceptance criteria

The MVP succeeds if every TOPG trade over 30 trading days is fully journaled in under 2 minutes, and the trader can see what each rule break cost.

**Metrics**

- Median time to log a complete trade: under 2 minutes.
- Trades with both Before and After screenshots: 100%.
- Trades reaching 100% completeness within 24 hours of exit: at least 90%.
- Weekly review done (the journal opened with a 7-day filter): every week.
- Compliance % trending upward over the first 20 sessions.

**Acceptance criteria**

- [ ] A draft trade saves with only the Basics fields and appears under Pending.
- [ ] Each entry time is given the correct session from the blueprint windows, and a manual override is flagged.
- [ ] A 3rd trade on the same date, or any trade after a win that day, shows a Rule 1 warning and auto-marks Rule 1 as Broken.
- [ ] An entry outside the allowed windows auto-marks the time rules as Broken.
- [ ] Unticking a Required component lowers the setup grade and flags Rule 6.
- [ ] Compliance % matches the weighted formula, and any Critical breach shows the Rules broken badge.
- [ ] A screenshot can be added by paste, drag, camera roll or TradingView link, and Before and After show side by side.
- [ ] Editing the blueprint creates a new version, and older trades still show their original checklist.
- [ ] The daily rules gate appears once per IST day and must be ticked before Add Trade is enabled.
- [ ] The dashboard Followed vs. broken widget matches the totals from a manual filter.
- [ ] A CSV export contains every field of every trade.

## Open questions

The TOPG specification is the only thing blocking development. The rest can be settled during the build.

- [ ] **TOPG definition:** the full list of components, the entry models, and which components are Required, Optional or Bonus. Is the draft seed above the TOPG strategy, or does TOPG differ from it?
- [ ] **SMT timings:** the exact allowed windows in IST for Asia and New York.
- [ ] **SL/TP logic:** confirm the 0.5 Fib entry, the 1.5 level SL, the TP rule and the minimum R:R.
- [ ] **Instruments:** XAUUSD only, or other pairs too?
- [ ] **P&L source:** calculate it from lots and prices (XAUUSD contract size per broker), or always type it from the broker statement?
- [ ] **Users:** only Anurag in the MVP, or TOPG students from day one? This decides whether multi-user moves into the MVP.
- [ ] **Branding and domain** for TOPG Journal.
- [ ] **Monetisation:** free for personal use, or bundled with the Forex course?
