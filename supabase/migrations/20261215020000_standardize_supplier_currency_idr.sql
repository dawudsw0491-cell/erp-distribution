alter table public.suppliers
  alter column currency_code set default 'IDR';

update public.suppliers
set currency_code = 'IDR'
where currency_code is distinct from 'IDR';

create or replace function public.enforce_supplier_currency_idr()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.currency_code := 'IDR';
  return new;
end;
$$;

drop trigger if exists trg_enforce_supplier_currency_idr on public.suppliers;
create trigger trg_enforce_supplier_currency_idr
before insert or update of currency_code on public.suppliers
for each row
execute function public.enforce_supplier_currency_idr();