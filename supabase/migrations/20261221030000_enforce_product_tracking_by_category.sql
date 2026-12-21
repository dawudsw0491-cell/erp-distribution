create or replace function public.enforce_product_tracking_by_category()
returns trigger
language plpgsql
as $$
declare
  v_category_name text;
begin
  if new.product_type = 'service' then
    new.tracking_type := 'quantity';
    new.minimum_stock := 0;
    return new;
  end if;

  if new.category_id is null then
    raise exception 'Kategori wajib dipilih untuk produk Goods.' using errcode = '23514';
  end if;

  select upper(trim(category_name)) into v_category_name
  from public.product_categories
  where id = new.category_id and parent_id is null and is_active = true;

  if v_category_name is null then
    raise exception 'Kategori Goods tidak valid atau tidak aktif.' using errcode = '23514';
  end if;

  if v_category_name in (
    'SMARTPHONE', 'TABLET', 'KOMPUTER DAN LAPTOP', 'NETWORKING', 'KOMPONEN ELEKTRONIK'
  ) and new.tracking_type not in ('imei', 'serial') then
    raise exception 'Kategori % wajib menggunakan tracking IMEI atau Serial Number.', v_category_name
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_product_tracking_by_category on public.products;
create trigger trg_enforce_product_tracking_by_category
before insert or update of product_type, tracking_type, category_id, minimum_stock
on public.products
for each row execute function public.enforce_product_tracking_by_category();
