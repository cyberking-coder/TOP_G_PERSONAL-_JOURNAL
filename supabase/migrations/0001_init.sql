-- TOPG Journal: Postgres schema for Supabase (PRD "Data model").
-- Prices numeric(12,5), money numeric(14,2): no floating point for P&L.
--
-- Blueprint children (session windows, components, entry models, rules) are keyed
-- by (version_id, key). The key is a stable text id ("c-smt", "r1") that carries
-- over when a new version is created, so analytics can follow a component or rule
-- across versions while each trade still points at its own version's checklist.
--
-- Trades and their child rows are written only by the server (the Next.js
-- /api/trades route, using the service role), which recalculates R, P&L,
-- compliance and completeness on every save. Signed-in users can read their own
-- trades but cannot insert or update them directly.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Users, accounts, strategy blueprint
-- ---------------------------------------------------------------------------

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  name text,
  email text,
  timezone text not null default 'Asia/Kolkata',
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  challenge_target int not null default 20 check (challenge_target > 0),
  created_at timestamptz not null default now()
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  name text not null,
  type text not null check (type in ('live', 'demo', 'prop')),
  currency text not null default 'USD',
  starting_balance numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);
create index accounts_user_idx on public.accounts (user_id);

create table public.strategies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.users (id) on delete cascade,
  name text not null default 'TOPG',
  current_version_id uuid
);

create table public.strategy_versions (
  id uuid primary key default gen_random_uuid(),
  strategy_id uuid not null references public.strategies (id) on delete cascade,
  strategy_name text not null default 'TOPG',
  version text not null,
  description text not null default '',
  instruments text[] not null default '{XAUUSD}',
  bias_tf text not null default 'H1',
  entry_tf text not null default 'M1',
  default_lot numeric(8,2) not null default 0.06,
  default_positions int not null default 2,
  max_trades_per_day int not null default 2,
  max_entries_per_session int not null default 1,
  min_rr numeric(6,2) not null default 2,
  max_risk_pct numeric(5,2) not null default 1,
  contract_size numeric(10,2) not null default 100,
  sl_rule text not null default '',
  tp_rule text not null default '',
  grading jsonb not null default '{"bonusForAPlus":2,"maxMissingForB":1}',
  effective_from date not null default current_date,
  created_at timestamptz not null default now(),
  unique (strategy_id, version)
);
alter table public.strategies
  add constraint strategies_current_version_fk foreign key (current_version_id) references public.strategy_versions (id);

create table public.session_windows (
  version_id uuid not null references public.strategy_versions (id) on delete cascade,
  key text not null,
  name text not null,
  start_ist time not null,
  end_ist time not null,
  allowed boolean not null default true,
  sort int not null default 0,
  primary key (version_id, key)
);

create table public.components (
  version_id uuid not null references public.strategy_versions (id) on delete cascade,
  key text not null,
  name text not null,
  description text not null default '',
  example_image text,
  type text not null check (type in ('required', 'optional', 'bonus')),
  weight int not null check (weight between 1 and 5),
  sort int not null default 0,
  primary key (version_id, key)
);

create table public.entry_models (
  version_id uuid not null references public.strategy_versions (id) on delete cascade,
  key text not null,
  name text not null,
  description text not null default '',
  example_image text,
  required_component_keys text[] not null default '{}',
  sort int not null default 0,
  primary key (version_id, key)
);

create table public.rules (
  version_id uuid not null references public.strategy_versions (id) on delete cascade,
  key text not null,
  text text not null,
  category text not null check (category in ('Pre-trade','Session','Entry','Risk','Management','Daily','Process')),
  severity text not null check (severity in ('Critical','Major','Minor')),
  check_method text not null check (check_method in ('Auto','Semi-auto','Manual')),
  auto_check_key text,
  sort int not null default 0,
  primary key (version_id, key)
);

-- ---------------------------------------------------------------------------
-- Trades
-- ---------------------------------------------------------------------------

create table public.trades (
  id uuid primary key,
  seq int not null,
  account_id uuid not null references public.accounts (id) on delete cascade,
  version_id uuid not null references public.strategy_versions (id),
  entry_type text not null check (entry_type in ('executed', 'missed', 'rule-break')),
  status text not null check (status in ('open', 'closed')),
  date date not null,
  entry_at_utc timestamptz not null,
  exit_at_utc timestamptz,
  session text not null,
  session_overridden boolean not null default false,
  instrument text not null default 'XAUUSD',
  direction text not null check (direction in ('long', 'short')),
  entry_model_key text,
  htf_bias text check (htf_bias in ('bullish', 'bearish', 'range')),
  bias_tf text,
  entry_tf text,
  setup_grade text check (setup_grade in ('A+', 'A', 'B', 'C')),
  grade_overridden boolean not null default false,
  entry_price numeric(12,5), positions int, lots numeric(8,2),
  sl numeric(12,5), tp1 numeric(12,5), tp2 numeric(12,5),
  sl_moved text check (sl_moved in ('no', 'tighter', 'wider')),
  exit_price numeric(12,5),
  exit_reason text check (exit_reason in ('tp', 'sl', 'be', 'manual', 'partial')),
  pnl numeric(14,2), pnl_manual numeric(14,2), commission numeric(14,2), swap numeric(14,2),
  r_planned numeric(8,2), r_realized numeric(8,2), points numeric(12,5),
  risk_amount numeric(14,2), risk_pct numeric(6,2),
  mae numeric(12,5), mfe numeric(12,5),
  missed_reason text, hypothetical_exit numeric(12,5), hypothetical_r numeric(8,2),
  compliance_pct numeric(5,1) not null default 100,
  badge text not null default 'clean' check (badge in ('clean', 'minor', 'broken')),
  completeness_pct int not null default 0,
  rating int check (rating between 1 and 10),
  would_take_again boolean,
  setup_notes text, pre_analysis text, post_review text, lessons text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, seq),
  foreign key (version_id, entry_model_key) references public.entry_models (version_id, key)
);
create index trades_account_date_idx on public.trades (account_id, date);

create table public.trade_components (
  trade_id uuid not null references public.trades (id) on delete cascade,
  version_id uuid not null,
  component_key text not null,
  present boolean not null default true,
  primary key (trade_id, component_key),
  foreign key (version_id, component_key) references public.components (version_id, key)
);

create table public.trade_rule_checks (
  trade_id uuid not null references public.trades (id) on delete cascade,
  version_id uuid not null,
  rule_key text not null,
  result text not null check (result in ('followed', 'broken', 'na')),
  auto boolean not null default false,
  reason text,
  primary key (trade_id, rule_key),
  foreign key (version_id, rule_key) references public.rules (version_id, key)
);

create table public.trade_partials (
  id uuid primary key,
  trade_id uuid not null references public.trades (id) on delete cascade,
  closed_at_ist text not null default '',
  price numeric(12,5),
  lots numeric(8,2),
  sort int not null default 0
);

create table public.screenshots (
  id uuid primary key,
  trade_id uuid not null references public.trades (id) on delete cascade,
  slot text not null check (slot in ('before', 'after', 'extra')),
  label text check (label in ('HTF', 'MTA', 'LTF confirmation', 'Entry TF', 'Management', 'Other')),
  storage_path text not null,
  thumb_path text not null,
  caption text,
  sort int not null default 0
);
create index screenshots_trade_idx on public.screenshots (trade_id);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null check (kind in ('emotion', 'mistake', 'free')),
  name text not null,
  unique (user_id, kind, name)
);

create table public.trade_tags (
  trade_id uuid not null references public.trades (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  phase text not null default 'none' check (phase in ('before', 'during', 'after', 'none')),
  primary key (trade_id, tag_id, phase)
);

create table public.daily_acknowledgements (
  user_id uuid not null references public.users (id) on delete cascade,
  date date not null,
  acknowledged_at timestamptz not null default now(),
  version_id uuid not null references public.strategy_versions (id),
  primary key (user_id, date)
);

-- ---------------------------------------------------------------------------
-- Row-level security: every table is limited to the owner's rows.
-- ---------------------------------------------------------------------------

create or replace function public.owns_account(a uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from accounts where id = a and user_id = auth.uid()) $$;

create or replace function public.owns_trade(t uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from trades tr join accounts ac on ac.id = tr.account_id where tr.id = t and ac.user_id = auth.uid()) $$;

create or replace function public.owns_version(v uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from strategy_versions sv join strategies s on s.id = sv.strategy_id where sv.id = v and s.owner_id = auth.uid()) $$;

do $$
declare t text;
begin
  foreach t in array array['users','accounts','strategies','strategy_versions','session_windows','components','entry_models',
    'rules','trades','trade_components','trade_rule_checks','trade_partials','screenshots','tags','trade_tags','daily_acknowledgements']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy own on public.users for all using (id = auth.uid()) with check (id = auth.uid());
create policy own on public.accounts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on public.strategies for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy own on public.strategy_versions for all
  using (exists (select 1 from strategies s where s.id = strategy_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from strategies s where s.id = strategy_id and s.owner_id = auth.uid()));
create policy own on public.session_windows for all using (owns_version(version_id)) with check (owns_version(version_id));
create policy own on public.components for all using (owns_version(version_id)) with check (owns_version(version_id));
create policy own on public.entry_models for all using (owns_version(version_id)) with check (owns_version(version_id));
create policy own on public.rules for all using (owns_version(version_id)) with check (owns_version(version_id));
create policy own on public.tags for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on public.daily_acknowledgements for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Trades and their children: read-only for the owner; the server writes them.
create policy own_read on public.trades for select using (owns_account(account_id));
create policy own_read on public.trade_components for select using (owns_trade(trade_id));
create policy own_read on public.trade_rule_checks for select using (owns_trade(trade_id));
create policy own_read on public.trade_partials for select using (owns_trade(trade_id));
create policy own_read on public.screenshots for select using (owns_trade(trade_id));
create policy own_read on public.trade_tags for select using (owns_trade(trade_id));
revoke insert, update, delete on public.trades, public.trade_components, public.trade_rule_checks,
  public.trade_partials, public.screenshots, public.trade_tags from anon, authenticated;

-- A blueprint version is immutable once created: no updates to it or its children.
revoke update on public.strategy_versions, public.session_windows, public.components,
  public.entry_models, public.rules from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Create a blueprint version and its children atomically, and make it current.
-- Runs as the caller, so RLS still applies. `p` is the app's StrategyVersion JSON.
create or replace function public.create_strategy_version(p jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  sid uuid;
  vid uuid;
  next_version text;
  last_version text;
begin
  select id into sid from strategies where owner_id = auth.uid();
  if sid is null then
    insert into strategies (owner_id, name) values (auth.uid(), coalesce(p->>'strategyName', 'TOPG')) returning id into sid;
  end if;

  select version into last_version from strategy_versions where strategy_id = sid
    order by string_to_array(version, '.')::int[] desc limit 1;
  next_version := case when last_version is null then coalesce(p->>'version', '1.0')
    else split_part(last_version, '.', 1) || '.' || (split_part(last_version, '.', 2)::int + 1) end;

  insert into strategy_versions (strategy_id, strategy_name, version, description, instruments, bias_tf, entry_tf,
    default_lot, default_positions, max_trades_per_day, max_entries_per_session, min_rr, max_risk_pct, contract_size,
    sl_rule, tp_rule, grading, effective_from)
  values (sid, coalesce(p->>'strategyName', 'TOPG'), next_version, coalesce(p->>'description', ''),
    coalesce(array(select jsonb_array_elements_text(p->'instruments')), '{XAUUSD}'),
    p->>'biasTf', p->>'entryTf', (p->>'defaultLot')::numeric, (p->>'defaultPositions')::int,
    (p->>'maxTradesPerDay')::int, (p->>'maxEntriesPerSession')::int, (p->>'minRR')::numeric,
    (p->>'maxRiskPct')::numeric, (p->>'contractSize')::numeric, coalesce(p->>'slRule', ''), coalesce(p->>'tpRule', ''),
    coalesce(p->'grading', '{"bonusForAPlus":2,"maxMissingForB":1}'), coalesce((p->>'effectiveFrom')::date, current_date))
  returning id into vid;

  insert into session_windows (version_id, key, name, start_ist, end_ist, allowed, sort)
  select vid, s->>'id', s->>'name', (s->>'startIst')::time, (s->>'endIst')::time, (s->>'allowed')::boolean, o - 1
  from jsonb_array_elements(p->'sessions') with ordinality as x(s, o);

  insert into components (version_id, key, name, description, example_image, type, weight, sort)
  select vid, c->>'id', c->>'name', coalesce(c->>'description', ''), c->>'exampleImage', c->>'type', (c->>'weight')::int, o - 1
  from jsonb_array_elements(p->'components') with ordinality as x(c, o);

  insert into entry_models (version_id, key, name, description, example_image, required_component_keys, sort)
  select vid, m->>'id', m->>'name', coalesce(m->>'description', ''), m->>'exampleImage',
    array(select jsonb_array_elements_text(m->'requiredComponentIds')), o - 1
  from jsonb_array_elements(p->'entryModels') with ordinality as x(m, o);

  insert into rules (version_id, key, text, category, severity, check_method, auto_check_key, sort)
  select vid, r->>'id', r->>'text', r->>'category', r->>'severity', r->>'checkMethod', r->>'autoCheckKey', o - 1
  from jsonb_array_elements(p->'rules') with ordinality as x(r, o);

  update strategies set current_version_id = vid, name = coalesce(p->>'strategyName', name) where id = sid;
  return vid;
end $$;

-- First-time setup: profile row, account and the seed blueprint in one transaction.
create or replace function public.bootstrap_account(p_account jsonb, p_blueprint jsonb, p_theme text default 'dark')
returns uuid language plpgsql security invoker set search_path = public as $$
declare aid uuid;
begin
  insert into users (id, email, theme) values (auth.uid(), auth.jwt()->>'email', coalesce(p_theme, 'dark'))
    on conflict (id) do nothing;
  insert into accounts (user_id, name, type, currency, starting_balance)
  values (auth.uid(), p_account->>'name', p_account->>'type', coalesce(p_account->>'currency', 'USD'),
    coalesce((p_account->>'startingBalance')::numeric, 0))
  returning id into aid;
  if not exists (select 1 from strategies where owner_id = auth.uid()) then
    perform create_strategy_version(p_blueprint);
  end if;
  return aid;
end $$;

-- Server-only: upsert a fully derived trade with its child rows in one transaction.
-- `p` is the app's Trade JSON plus "userId" and "screenshots" (rows to keep).
create or replace function public.upsert_trade(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  tid uuid := (p->>'id')::uuid;
  vid uuid := (p->>'versionId')::uuid;
  uid uuid := (p->>'userId')::uuid;
  tag record;
begin
  insert into trades (id, seq, account_id, version_id, entry_type, status, date, entry_at_utc, exit_at_utc, session,
    session_overridden, instrument, direction, entry_model_key, htf_bias, bias_tf, entry_tf, setup_grade, grade_overridden,
    entry_price, positions, lots, sl, tp1, tp2, sl_moved, exit_price, exit_reason, pnl, pnl_manual, commission, swap,
    r_planned, r_realized, points, risk_amount, risk_pct, mae, mfe, missed_reason, hypothetical_exit, hypothetical_r,
    compliance_pct, badge, completeness_pct, rating, would_take_again, setup_notes, pre_analysis, post_review, lessons,
    created_at, updated_at)
  values (tid, (p->>'seq')::int, (p->>'accountId')::uuid, vid, p->>'entryType', p->>'status', (p->>'date')::date,
    (p->>'entryAtUtc')::timestamptz, (p->>'exitAtUtc')::timestamptz, p->>'session', coalesce((p->>'sessionOverridden')::boolean, false),
    p->>'instrument', p->>'direction', p->>'entryModelId', p->>'htfBias', p->>'biasTf', p->>'entryTf', p->>'setupGrade',
    coalesce((p->>'gradeOverridden')::boolean, false),
    (p->>'entryPrice')::numeric, (p->>'positions')::numeric::int, (p->>'lots')::numeric, (p->>'sl')::numeric,
    (p->>'tp1')::numeric, (p->>'tp2')::numeric, p->>'slMoved', (p->>'exitPrice')::numeric, p->>'exitReason',
    (p->>'pnl')::numeric, (p->>'pnlManual')::numeric, (p->>'commission')::numeric, (p->>'swap')::numeric,
    (p->>'rPlanned')::numeric, (p->>'rRealized')::numeric, (p->>'points')::numeric, (p->>'riskAmount')::numeric,
    (p->>'riskPct')::numeric, (p->>'mae')::numeric, (p->>'mfe')::numeric, p->>'missedReason',
    (p->>'hypotheticalExit')::numeric, (p->>'hypotheticalR')::numeric, (p->>'compliancePct')::numeric, p->>'badge',
    (p->>'completenessPct')::int, (p->>'rating')::int,
    case p->>'wouldTakeAgain' when 'yes' then true when 'no' then false end,
    p->>'setupNotes', p->>'preAnalysis', p->>'postReview', p->>'lessons',
    coalesce((p->>'createdAt')::timestamptz, now()), now())
  on conflict (id) do update set
    seq = excluded.seq, version_id = excluded.version_id, entry_type = excluded.entry_type, status = excluded.status,
    date = excluded.date, entry_at_utc = excluded.entry_at_utc, exit_at_utc = excluded.exit_at_utc, session = excluded.session,
    session_overridden = excluded.session_overridden, instrument = excluded.instrument, direction = excluded.direction,
    entry_model_key = excluded.entry_model_key, htf_bias = excluded.htf_bias, bias_tf = excluded.bias_tf,
    entry_tf = excluded.entry_tf, setup_grade = excluded.setup_grade, grade_overridden = excluded.grade_overridden,
    entry_price = excluded.entry_price, positions = excluded.positions, lots = excluded.lots, sl = excluded.sl,
    tp1 = excluded.tp1, tp2 = excluded.tp2, sl_moved = excluded.sl_moved, exit_price = excluded.exit_price,
    exit_reason = excluded.exit_reason, pnl = excluded.pnl, pnl_manual = excluded.pnl_manual,
    commission = excluded.commission, swap = excluded.swap, r_planned = excluded.r_planned,
    r_realized = excluded.r_realized, points = excluded.points, risk_amount = excluded.risk_amount,
    risk_pct = excluded.risk_pct, mae = excluded.mae, mfe = excluded.mfe, missed_reason = excluded.missed_reason,
    hypothetical_exit = excluded.hypothetical_exit, hypothetical_r = excluded.hypothetical_r,
    compliance_pct = excluded.compliance_pct, badge = excluded.badge, completeness_pct = excluded.completeness_pct,
    rating = excluded.rating, would_take_again = excluded.would_take_again, setup_notes = excluded.setup_notes,
    pre_analysis = excluded.pre_analysis, post_review = excluded.post_review, lessons = excluded.lessons,
    updated_at = now();

  delete from trade_components where trade_id = tid;
  insert into trade_components (trade_id, version_id, component_key, present)
  select tid, vid, k, true from jsonb_array_elements_text(p->'componentIds') as k;

  delete from trade_rule_checks where trade_id = tid;
  insert into trade_rule_checks (trade_id, version_id, rule_key, result, auto, reason)
  select tid, vid, c->>'ruleId', c->>'result', coalesce((c->>'auto')::boolean, false), c->>'reason'
  from jsonb_array_elements(p->'ruleChecks') as c;

  delete from trade_partials where trade_id = tid;
  insert into trade_partials (id, trade_id, closed_at_ist, price, lots, sort)
  select (x->>'id')::uuid, tid, coalesce(x->>'time', ''), nullif(x->>'price', '')::numeric, nullif(x->>'lots', '')::numeric, o - 1
  from jsonb_array_elements(p->'partials') with ordinality as y(x, o);

  delete from screenshots where trade_id = tid;
  insert into screenshots (id, trade_id, slot, label, storage_path, thumb_path, caption, sort)
  select (s->>'id')::uuid, tid, s->>'slot', s->>'label', s->>'storagePath', s->>'thumbPath', s->>'caption', (s->>'sort')::int
  from jsonb_array_elements(p->'screenshots') as s;

  delete from trade_tags where trade_id = tid;
  for tag in
    select 'emotion' as kind, 'before' as phase, v as name from jsonb_array_elements_text(p->'emotionsBefore') v
    union all select 'emotion', 'during', v from jsonb_array_elements_text(p->'emotionsDuring') v
    union all select 'emotion', 'after', v from jsonb_array_elements_text(p->'emotionsAfter') v
    union all select 'mistake', 'none', v from jsonb_array_elements_text(p->'mistakes') v
    union all select 'free', 'none', v from jsonb_array_elements_text(p->'tags') v
  loop
    insert into tags (user_id, kind, name) values (uid, tag.kind, tag.name) on conflict (user_id, kind, name) do nothing;
    insert into trade_tags (trade_id, tag_id, phase)
    select tid, id, tag.phase from tags where user_id = uid and kind = tag.kind and name = tag.name
    on conflict do nothing;
  end loop;
end $$;
revoke execute on function public.upsert_trade(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage: private bucket; objects live under <user_id>/<trade_id>/...
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('screenshots', 'screenshots', false, 10485760, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "own screenshots read" on storage.objects for select
  using (bucket_id = 'screenshots' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own screenshots write" on storage.objects for insert
  with check (bucket_id = 'screenshots' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own screenshots update" on storage.objects for update
  using (bucket_id = 'screenshots' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own screenshots delete" on storage.objects for delete
  using (bucket_id = 'screenshots' and (storage.foldername(name))[1] = auth.uid()::text);
