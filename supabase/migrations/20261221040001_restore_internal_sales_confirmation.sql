create or replace function public.sales_confirm_order(p_sales_order_id uuid)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_order public.sales_orders%rowtype;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null or not public.has_permission('sales.create') then
    raise exception 'Permission sales.create diperlukan.';
  end if;
  select * into v_order from public.sales_orders where id=p_sales_order_id for update;
  if not found then raise exception 'Sales Order tidak ditemukan.'; end if;
  if not public.has_warehouse_access(v_order.warehouse_id)
     or not exists (select 1 from public.warehouses w where w.id=v_order.warehouse_id and w.is_active) then
    raise exception 'Warehouse tidak aktif atau akses warehouse ditolak.';
  end if;
  if not exists (select 1 from public.customers c where c.id=v_order.customer_id and c.is_active) then
    raise exception 'Pelanggan tidak ditemukan atau tidak aktif.';
  end if;
  if v_order.status <> 'draft' then raise exception 'Hanya Sales Order draft yang dapat dikonfirmasi.'; end if;
  if not exists (select 1 from public.sales_order_items where sales_order_id=v_order.id) then
    raise exception 'Sales Order kosong tidak dapat dikonfirmasi.';
  end if;
  update public.sales_orders so
  set status='confirmed',
      subtotal=coalesce((select sum(i.line_total) from public.sales_order_items i where i.sales_order_id=so.id),0),
      confirmed_by=v_user_id,
      confirmed_at=clock_timestamp(),
      updated_at=now()
  where so.id=v_order.id;
  return v_order.id;
end;
$function$;
