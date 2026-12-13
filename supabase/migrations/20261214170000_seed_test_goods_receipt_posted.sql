-- Reproducible test Goods Receipt for the Purchasing workflow.
-- Idempotent: skips when this PO already has a Goods Receipt.
-- Requires the TEST PO and its three PO items from the purchasing test dataset.
-- This is test data only; do not use as a production migration.

begin;

do $$
declare
  v_po_id uuid := '127ef62a-1bc4-4ebf-8603-deefb7de306a';
  v_user_id uuid := '66eaaf74-8519-4d64-9797-ba2845a5c747';
  v_existing_gr uuid;
begin
  if not exists (
    select 1 from public.purchase_orders where id = v_po_id
  ) then
    raise exception 'TEST PO % tidak ditemukan. Jalankan seed master data dan siapkan PO uji terlebih dahulu.', v_po_id;
  end if;

  select id into v_existing_gr
  from public.goods_receipts
  where purchase_order_id = v_po_id
    and status = 'posted'
  order by created_at desc
  limit 1;

  if v_existing_gr is not null then
    raise notice 'Goods Receipt untuk TEST PO sudah posted: %; tidak membuat duplikat.', v_existing_gr;
    return;
  end if;

  if not exists (
    select 1
    from public.purchase_order_items
    where purchase_order_id = v_po_id
      and id in (
        'e37c910c-1609-49ef-b97a-f2001325af12',
        'a47d0569-fcd2-4585-a573-4ca37a7b338b',
        'c1c6077f-ed24-4ef8-b41e-bdd1a7de6e24'
      )
    having count(*) = 3
  ) then
    raise exception 'Tiga item TEST PO tidak lengkap; Goods Receipt tidak dibuat.';
  end if;

  perform set_config('request.jwt.claim.sub', v_user_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform public.create_goods_receipt(
    v_po_id,
    date '2026-12-14',
    'TEST DATA - Goods Receipt posted untuk pengujian alur Purchasing dan Inventory.',
    jsonb_build_array(
      jsonb_build_object(
        'purchase_order_item_id', 'e37c910c-1609-49ef-b97a-f2001325af12',
        'quantity_received', 1,
        'inventory_status', 'available',
        'units', jsonb_build_array(jsonb_build_object(
          'identifiers', jsonb_build_array(jsonb_build_object(
            'identifier_type', 'IMEI_1',
            'identifier_value', '867530900000017'
          ))
        ))
      ),
      jsonb_build_object(
        'purchase_order_item_id', 'a47d0569-fcd2-4585-a573-4ca37a7b338b',
        'quantity_received', 1,
        'inventory_status', 'available',
        'units', jsonb_build_array(jsonb_build_object(
          'identifiers', jsonb_build_array(jsonb_build_object(
            'identifier_type', 'IMEI_1',
            'identifier_value', '867530900000025'
          ))
        ))
      ),
      jsonb_build_object(
        'purchase_order_item_id', 'c1c6077f-ed24-4ef8-b41e-bdd1a7de6e24',
        'quantity_received', 1,
        'inventory_status', 'available',
        'units', jsonb_build_array(jsonb_build_object(
          'identifiers', jsonb_build_array(jsonb_build_object(
            'identifier_type', 'IMEI_1',
            'identifier_value', '867530900000033'
          ))
        ))
      )
    )
  );
end;
$$;

commit;
