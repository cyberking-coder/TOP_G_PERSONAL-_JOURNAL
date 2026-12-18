-- Read-only setup check. Paste into the Supabase SQL Editor and run.
-- Every row should show ok = true. Changes nothing.

select item, ok from (values
  ('01 RLS enabled on all 16 tables',
     (select count(*) = 16 from pg_tables where schemaname = 'public' and rowsecurity
        and tablename in ('users','accounts','strategies','strategy_versions','session_windows','components','entry_models',
          'rules','trades','trade_components','trade_rule_checks','trade_partials','screenshots','tags','trade_tags','daily_acknowledgements'))),
  ('02 signed-in users can read accounts',          has_table_privilege('authenticated', 'public.accounts', 'select')),
  ('03 signed-in users can create accounts',        has_table_privilege('authenticated', 'public.accounts', 'insert')),
  ('04 signed-in users can create blueprint versions', has_table_privilege('authenticated', 'public.strategy_versions', 'insert')
                                                    and has_table_privilege('authenticated', 'public.rules', 'insert')),
  ('05 signed-in users cannot edit a version',      not has_table_privilege('authenticated', 'public.strategy_versions', 'update')),
  ('06 signed-in users can read trades',            has_table_privilege('authenticated', 'public.trades', 'select')),
  ('07 signed-in users cannot write trades',        not has_table_privilege('authenticated', 'public.trades', 'insert')
                                                    and not has_table_privilege('authenticated', 'public.trades', 'update')),
  ('08 server key can write trades',                has_table_privilege('service_role', 'public.trades', 'insert')
                                                    and has_table_privilege('service_role', 'public.screenshots', 'insert')),
  ('09 signed-out visitors have no table access',   not has_table_privilege('anon', 'public.accounts', 'select')
                                                    and not has_table_privilege('anon', 'public.trades', 'select')),
  ('10 signed-in users can run bootstrap_account',  has_function_privilege('authenticated', 'public.bootstrap_account(jsonb,jsonb,text)', 'execute')),
  ('11 signed-in users can run create_strategy_version', has_function_privilege('authenticated', 'public.create_strategy_version(jsonb)', 'execute')),
  ('12 signed-in users cannot run upsert_trade',    not has_function_privilege('authenticated', 'public.upsert_trade(jsonb)', 'execute')),
  ('13 server key can run upsert_trade',            has_function_privilege('service_role', 'public.upsert_trade(jsonb)', 'execute')),
  ('14 screenshots bucket exists and is private',   exists (select 1 from storage.buckets where id = 'screenshots' and not public)),
  ('15 migration 0003 ran (LTF confirmation label)', exists (select 1 from pg_constraint where conname = 'screenshots_label_check'
                                                    and pg_get_constraintdef(oid) like '%LTF confirmation%'))
) as t(item, ok)
order by item;
