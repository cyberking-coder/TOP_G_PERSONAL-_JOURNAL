-- Explicit table and function privileges for the API roles.
--
-- Some Supabase projects don't automatically grant new tables to the API
-- roles (anon, authenticated, service_role). Without these grants every query
-- fails with "permission denied for table …". Row-level security (0001) still
-- decides which rows a signed-in user can see; these grants only allow the
-- roles to reach the tables at all. Safe to run more than once.

grant usage on schema public to anon, authenticated, service_role;

-- Server (Next.js API routes with the service-role key): full access.
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Signed-in users: the journal's own tables, limited by RLS.
grant select, insert, update, delete on
  public.users, public.accounts, public.strategies, public.tags, public.daily_acknowledgements
  to authenticated;

-- Blueprint versions are immutable: create and read, never update.
grant select, insert, delete on
  public.strategy_versions, public.session_windows, public.components, public.entry_models, public.rules
  to authenticated;
revoke update on
  public.strategy_versions, public.session_windows, public.components, public.entry_models, public.rules
  from authenticated;

-- Trades are written only by the server; users can read their own.
grant select on
  public.trades, public.trade_components, public.trade_rule_checks, public.trade_partials,
  public.screenshots, public.trade_tags
  to authenticated;
revoke insert, update, delete on
  public.trades, public.trade_components, public.trade_rule_checks, public.trade_partials,
  public.screenshots, public.trade_tags
  from anon, authenticated;

-- Functions the app calls as the signed-in user, and the RLS helpers.
grant execute on function public.bootstrap_account(jsonb, jsonb, text) to authenticated;
grant execute on function public.create_strategy_version(jsonb) to authenticated;
grant execute on function public.owns_account(uuid) to authenticated;
grant execute on function public.owns_trade(uuid) to authenticated;
grant execute on function public.owns_version(uuid) to authenticated;

-- upsert_trade stays server-only.
revoke execute on function public.upsert_trade(jsonb) from public, anon, authenticated;

-- Signed-out visitors get nothing.
revoke all on all tables in schema public from anon;
