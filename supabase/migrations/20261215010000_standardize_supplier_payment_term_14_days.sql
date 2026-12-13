alter table public.suppliers
  alter column payment_term_days set default 14;

update public.suppliers
set payment_term_days = 14
where payment_term_days is distinct from 14;

create or replace function public.enforce_supplier_payment_term_14_days()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.payment_term_days := 14;
  return new;
end;
$$;

drop trigger if exists trg_enforce_supplier_payment_term_14_days on public.suppliers;
create trigger trg_enforce_supplier_payment_term_14_days
before insert or update of payment_term_days on public.suppliers
for each row
execute function public.enforce_supplier_payment_term_14_days();
