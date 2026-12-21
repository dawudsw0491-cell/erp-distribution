drop function if exists public.sales_update_draft_order_with_payment_terms(uuid, uuid, uuid, date, text, jsonb, text, date);
drop function if exists public.sales_update_draft_order(uuid, uuid, uuid, date, text, jsonb);
drop function if exists public.sales_cancel_order(uuid);

create or replace function public.sales_cancel_order(p_sales_order_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_order public.sales_orders%rowtype;
  v_user_id uuid := auth.uid();
  v_reason text := nullif(btrim(p_reason),'');
begin
  if v_user_id is null or not public.has_permission('sales.create') then
    raise exception 'Permission sales.create diperlukan.';
  end if;
  if v_reason is null or length(v_reason)<5 or length(v_reason)>500 then
    raise exception 'Alasan pembatalan wajib 5 sampai 500 karakter.';
  end if;
  select * into v_order from public.sales_orders where id=p_sales_order_id for update;
  if not found then raise exception 'Sales Order tidak ditemukan.'; end if;
  if not public.has_warehouse_access(v_order.warehouse_id) then
    raise exception 'Akses warehouse ditolak.';
  end if;
  if v_order.status <> 'confirmed' then
    raise exception 'Hanya Sales Order confirmed tanpa pengiriman yang dapat dibatalkan.';
  end if;
  if exists (
    select 1 from public.delivery_order_items doi
    join public.delivery_orders d on d.id=doi.delivery_order_id
    join public.sales_order_items soi on soi.id=doi.sales_order_item_id
    where soi.sales_order_id=v_order.id and d.status='posted'
  ) then
    raise exception 'Sales Order dengan pengiriman terposting tidak dapat dibatalkan.';
  end if;
  update public.delivery_orders
  set status='cancelled', cancellation_reason='SO dibatalkan: '||v_reason, updated_at=now()
  where sales_order_id=v_order.id and status='draft';
  update public.sales_orders
  set status='cancelled', cancelled_by=v_user_id, cancelled_at=now(),
      cancellation_reason=v_reason, updated_at=now()
  where id=v_order.id;
  return v_order.id;
end;
$function$;
