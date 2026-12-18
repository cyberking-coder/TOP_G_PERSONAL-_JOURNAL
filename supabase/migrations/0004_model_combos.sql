-- Entry-model combinations: a trade can be tagged with several entry models
-- (e.g. QML + M15 A+). They are stored in trades.entry_model_key joined with
-- "+", e.g. 'm-qml+m-m15a'. The old single-key foreign key can't hold that, so
-- it is replaced by a trigger that checks every key in the list.
-- Safe to run more than once.

do $$
declare c text;
begin
  for c in
    select con.conname from pg_constraint con
    where con.conrelid = 'public.trades'::regclass and con.contype = 'f'
      and con.confrelid = 'public.entry_models'::regclass
  loop
    execute format('alter table public.trades drop constraint %I', c);
  end loop;
end $$;

create or replace function public.check_trade_entry_models() returns trigger
language plpgsql set search_path = public as $$
declare k text;
begin
  if new.entry_model_key is null or new.entry_model_key = '' then
    new.entry_model_key := null;
    return new;
  end if;
  foreach k in array string_to_array(new.entry_model_key, '+') loop
    if not exists (select 1 from entry_models where version_id = new.version_id and key = k) then
      raise exception 'Unknown entry model "%" for this blueprint version', k;
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists trades_entry_models_check on public.trades;
create trigger trades_entry_models_check
  before insert or update of entry_model_key, version_id on public.trades
  for each row execute function public.check_trade_entry_models();
