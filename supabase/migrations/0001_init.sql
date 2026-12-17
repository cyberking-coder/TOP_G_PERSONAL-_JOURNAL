-- TOPG Journal: Postgres schema for Supabase (PRD "Data model").
-- The MVP app currently stores the same shapes in the browser (src/lib/db.ts);
-- this migration is the target schema for the hosted version.
-- Prices numeric(12,5), money numeric(14,2): no floating point for P&L.

create extension if not exists "pgcrypto";

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  name text,
  email text,
  timezone text not null default 'Asia/Kolkata',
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

create table public.strategies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users (id) on delete cascade,
  name text not null default 'TOPG',
  current_version_id uuid
);

create table public.strategy_versions (
  id uuid primary key default gen_random_uuid(),
  strategy_id uuid not null references public.strategies (id) on delete cascade,
  version text not null,
  description_rich jsonb,
  instruments text[] not null default '{XAUUSD}',
  bias_tf text, entry_tf text,
  default_lot numeric(8,2) not null default 0.06,
  default_positions int not null default 2,
  max_trades_per_day int not null default 2,
  max_entries_per_session int not null default 1,
  min_rr numeric(6,2) not null default 2,
  max_risk_pct numeric(5,2) not null default 1,
  contract_size numeric(10,2) not null default 100,
  sl_rule text, tp_rule text,
  grading jsonb not null default '{"bonusForAPlus":2,"maxMissingForB":1}',
  effective_from date not null default current_date,
  created_at timestamptz not null default now(),
  unique (strategy_id, version)
);
alter table public.strategies
  add constraint strategies_current_version_fk foreign key (current_version_id) references public.strategy_versions (id);

create table public.session_windows (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.strategy_versions (id) on delete cascade,
  name text not null,
  start_ist time not null,
  end_ist time not null,
  allowed boolean not null default true
);

create table public.components (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.strategy_versions (id) on delete cascade,
  name text not null,
  description text,
  example_image text,
  type text not null check (type in ('required', 'optional', 'bonus')),
  weight int not null check (weight between 1 and 5),
  sort int not null default 0
);

create table public.entry_models (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.strategy_versions (id) on delete cascade,
  name text not null,
  description text,
  example_image text,
  required_component_ids uuid[] not null default '{}'
);

create table public.rules (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.strategy_versions (id) on delete cascade,
  text text not null,
  category text not null check (category in ('Pre-trade','Session','Entry','Risk','Management','Daily','Process')),
  severity text not null check (severity in ('Critical','Major','Minor')),
  check_method text not null check (check_method in ('Auto','Semi-auto','Manual')),
  auto_check_key text,
  sort int not null default 0
);

create table public.trades (
  id uuid primary key default gen_random_uuid(),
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
  entry_model_id uuid references public.entry_models (id),
  htf_bias text check (htf_bias in ('bullish', 'bearish', 'range')),
  bias_tf text, entry_tf text,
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
  unique (account_id, seq)
);
create index trades_account_date_idx on public.trades (account_id, date);

create table public.trade_components (
  trade_id uuid not null references public.trades (id) on delete cascade,
  component_id uuid not null references public.components (id),
  present boolean not null default true,
  primary key (trade_id, component_id)
);

create table public.trade_rule_checks (
  trade_id uuid not null references public.trades (id) on delete cascade,
  rule_id uuid not null references public.rules (id),
  result text not null check (result in ('followed', 'broken', 'na')),
  auto boolean not null default false,
  reason text,
  primary key (trade_id, rule_id)
);

create table public.trade_partials (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trades (id) on delete cascade,
  closed_at timestamptz,
  price numeric(12,5) not null,
  lots numeric(8,2) not null
);

create table public.screenshots (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trades (id) on delete cascade,
  slot text not null check (slot in ('before', 'after', 'extra')),
  label text check (label in ('HTF', 'MTA', 'SMT pair', 'Entry TF', 'Management', 'Other')),
  storage_path text not null,
  caption text,
  sort int not null default 0
);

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
  phase text check (phase in ('before', 'during', 'after')),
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
create policy own on public.trades for all using (owns_account(account_id)) with check (owns_account(account_id) and owns_version(version_id));
create policy own on public.trade_components for all using (owns_trade(trade_id)) with check (owns_trade(trade_id));
create policy own on public.trade_rule_checks for all using (owns_trade(trade_id)) with check (owns_trade(trade_id));
create policy own on public.trade_partials for all using (owns_trade(trade_id)) with check (owns_trade(trade_id));
create policy own on public.screenshots for all using (owns_trade(trade_id)) with check (owns_trade(trade_id));
create policy own on public.tags for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on public.trade_tags for all using (owns_trade(trade_id)) with check (owns_trade(trade_id));
create policy own on public.daily_acknowledgements for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Private bucket for screenshots; objects live under <user_id>/<trade_id>/...
insert into storage.buckets (id, name, public) values ('screenshots', 'screenshots', false) on conflict do nothing;
create policy "own screenshots" on storage.objects for all
  using (bucket_id = 'screenshots' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'screenshots' and (storage.foldername(name))[1] = auth.uid()::text);
