-- Restore the two operational inventory buckets: Available and Quarantine.
-- Customer returns enter Quarantine. QC moves serialized units to Available.
-- Reserved, damaged, and repair remain disabled.

ALTER TABLE public.inventory_balances
  DROP CONSTRAINT IF EXISTS chk_inventory_quantities,
  DROP CONSTRAINT IF EXISTS chk_inventory_status_total;

ALTER TABLE public.inventory_balances
  ADD CONSTRAINT chk_inventory_quantities
    CHECK (
      available_quantity >= 0
      AND quarantine_quantity >= 0
      AND reserved_quantity = 0
      AND damaged_quantity = 0
      AND repair_quantity = 0
      AND on_hand_quantity >= 0
    ),
  ADD CONSTRAINT chk_inventory_status_total
    CHECK (on_hand_quantity = available_quantity + quarantine_quantity);

ALTER TABLE public.inventory_movements
  DROP CONSTRAINT IF EXISTS chk_inventory_movement_direction,
  DROP CONSTRAINT IF EXISTS chk_inventory_movement_quantity,
  DROP CONSTRAINT IF EXISTS chk_inventory_movement_stock_status,
  DROP CONSTRAINT IF EXISTS chk_inventory_movement_type;

ALTER TABLE public.inventory_movements
  ADD CONSTRAINT chk_inventory_movement_direction
    CHECK (
      (movement_type = 'status_change' AND quantity_delta = 0 AND reversal_of_id IS NULL)
      OR (movement_type = 'adjustment' AND quantity_delta <> 0)
      OR (
        movement_type IN ('purchase','transfer_in','customer_return','opening_balance')
        AND quantity_delta > 0 AND reversal_of_id IS NULL
      )
      OR (
        movement_type IN ('sale','transfer_out','supplier_return')
        AND quantity_delta < 0 AND reversal_of_id IS NULL
      )
      OR (
        movement_type IN ('purchase','sale','transfer_in','transfer_out','adjustment','customer_return','supplier_return','opening_balance')
        AND quantity_delta <> 0 AND reversal_of_id IS NOT NULL
      )
    ),
  ADD CONSTRAINT chk_inventory_movement_quantity
    CHECK (movement_type = 'status_change' OR quantity_delta <> 0),
  ADD CONSTRAINT chk_inventory_movement_stock_status
    CHECK (
      (
        movement_type = 'status_change'
        AND inventory_status = status_to
        AND status_from IN ('available','quarantine')
        AND status_to IN ('available','quarantine')
        AND status_from <> status_to
      )
      OR (
        movement_type <> 'status_change'
        AND inventory_status IN ('available','quarantine')
        AND status_from IS NULL
        AND status_to IS NULL
      )
    ),
  ADD CONSTRAINT chk_inventory_movement_type
    CHECK (
      movement_type IN (
        'purchase','sale','transfer_in','transfer_out','adjustment',
        'customer_return','supplier_return','opening_balance','status_change'
      )
    );

ALTER TABLE public.product_units
  DROP CONSTRAINT IF EXISTS chk_product_unit_status;

ALTER TABLE public.product_units
  ADD CONSTRAINT chk_product_unit_status
    CHECK (
      unit_status IN ('available','quarantine','sold','in_transit','returned_to_supplier')
    );

DO $migration$
DECLARE
  v_def text;
  v_old text;
BEGIN
  -- Keep status_change internal: generic movement creation functions remain restricted.
  -- The posting engine only permits Available <-> Quarantine for serialized-unit QC.
  SELECT pg_get_functiondef(
    'public.post_inventory_movement_unlocked(uuid,numeric)'::regprocedure
  ) INTO v_def;

  v_old := '    IF v_movement.movement_type = ''status_change'' THEN RAISE EXCEPTION ''Status change sudah tidak didukung; gunakan Available.''; END IF;' || chr(10);
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Expected Available-only status-change guard not found (first occurrence).';
  END IF;
  v_def := replace(v_def, v_old, '');

  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Expected Available-only status-change guard not found (second occurrence).';
  END IF;
  v_def := replace(v_def, v_old, '');

  v_old := '        IF v_movement.status_from NOT IN (' || chr(10) ||
           '            ''available'', ''reserved'', ''quarantine'',' || chr(10) ||
           '            ''damaged'', ''repair''' || chr(10) ||
           '        ) OR v_movement.status_to NOT IN (' || chr(10) ||
           '            ''available'', ''reserved'', ''quarantine'',' || chr(10) ||
           '            ''damaged'', ''repair''' || chr(10) ||
           '        ) THEN';
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Status-change bucket validation block not found.';
  END IF;
  v_def := replace(
    v_def,
    v_old,
    '        IF v_movement.status_from NOT IN (''available'', ''quarantine'')' || chr(10) ||
    '           OR v_movement.status_to NOT IN (''available'', ''quarantine'') THEN'
  );

  v_old := '        UPDATE public.inventory_balances' || chr(10) ||
           '        SET' || chr(10) ||
           '            available_quantity =' || chr(10) ||
           '                available_quantity' || chr(10) ||
           '                + CASE WHEN v_movement.status_from = ''available'' THEN -1 ELSE 0 END' || chr(10) ||
           '                + CASE WHEN v_movement.status_to = ''available'' THEN 1 ELSE 0 END,' || chr(10) ||
           chr(10) ||
           '            reserved_quantity =' || chr(10) ||
           '                reserved_quantity' || chr(10) ||
           '                + CASE WHEN v_movement.status_from = ''reserved'' THEN -1 ELSE 0 END' || chr(10) ||
           '                + CASE WHEN v_movement.status_to = ''reserved'' THEN 1 ELSE 0 END,' || chr(10) ||
           chr(10) ||
           '            quarantine_quantity =' || chr(10) ||
           '                quarantine_quantity' || chr(10) ||
           '                + CASE WHEN v_movement.status_from = ''quarantine'' THEN -1 ELSE 0 END' || chr(10) ||
           '                + CASE WHEN v_movement.status_to = ''quarantine'' THEN 1 ELSE 0 END,' || chr(10) ||
           chr(10) ||
           '            damaged_quantity =' || chr(10) ||
           '                damaged_quantity' || chr(10) ||
           '                + CASE WHEN v_movement.status_from = ''damaged'' THEN -1 ELSE 0 END' || chr(10) ||
           '                + CASE WHEN v_movement.status_to = ''damaged'' THEN 1 ELSE 0 END,' || chr(10) ||
           chr(10) ||
           '            repair_quantity =' || chr(10) ||
           '                repair_quantity' || chr(10) ||
           '                + CASE WHEN v_movement.status_from = ''repair'' THEN -1 ELSE 0 END' || chr(10) ||
           '                + CASE WHEN v_movement.status_to = ''repair'' THEN 1 ELSE 0 END,' || chr(10) ||
           chr(10) ||
           '            updated_at = NOW()' || chr(10) ||
           '        WHERE id = v_balance.id;';
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Status-change balance update block not found.';
  END IF;
  v_def := replace(
    v_def,
    v_old,
    '        UPDATE public.inventory_balances' || chr(10) ||
    '        SET' || chr(10) ||
    '            available_quantity = available_quantity' || chr(10) ||
    '                + CASE WHEN v_movement.status_from = ''available'' THEN -1 ELSE 0 END' || chr(10) ||
    '                + CASE WHEN v_movement.status_to = ''available'' THEN 1 ELSE 0 END,' || chr(10) ||
    '            quarantine_quantity = quarantine_quantity' || chr(10) ||
    '                + CASE WHEN v_movement.status_from = ''quarantine'' THEN -1 ELSE 0 END' || chr(10) ||
    '                + CASE WHEN v_movement.status_to = ''quarantine'' THEN 1 ELSE 0 END,' || chr(10) ||
    '            updated_at = NOW()' || chr(10) ||
    '        WHERE id = v_balance.id;'
  );

  v_old := '    IF v_movement.inventory_status IS DISTINCT FROM ''available'' THEN';
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Available-only movement status validation not found.';
  END IF;
  v_def := replace(
    v_def,
    v_old,
    '    IF v_movement.inventory_status NOT IN (''available'', ''quarantine'') THEN'
  );

  v_old := '        IF v_movement.inventory_status <> ''available'' THEN' || chr(10) ||
           '            RAISE EXCEPTION' || chr(10) ||
           '                ''Customer return wajib masuk Available.'';';
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Customer-return Available validation not found.';
  END IF;
  v_def := replace(
    v_def,
    v_old,
    '        IF v_movement.inventory_status <> ''quarantine'' THEN' || chr(10) ||
    '            RAISE EXCEPTION' || chr(10) ||
    '                ''Customer return wajib masuk Quarantine.'';'
  );

  v_old := '            SET' || chr(10) ||
           '                unit_status = ''available'',' || chr(10) ||
           '                warehouse_id = v_movement.warehouse_id,';
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Customer-return Product Unit status update not found.';
  END IF;
  v_def := replace(
    v_def,
    v_old,
    '            SET' || chr(10) ||
    '                unit_status = ''quarantine'',' || chr(10) ||
    '                warehouse_id = v_movement.warehouse_id,'
  );

  EXECUTE v_def;

  -- Customer return snapshots must retain the quarantine bucket.
  SELECT pg_get_functiondef(
    'public.sales_return_create_draft(text,uuid,date,text,text,jsonb)'::regprocedure
  ) INTO v_def;
  v_old := '''available'',v_line.product_name';
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Customer-return draft snapshot bucket not found.';
  END IF;
  v_def := replace(v_def, v_old, '''quarantine'',v_line.product_name');
  EXECUTE v_def;

  -- Customer Return posting creates Quarantine movements; Supplier Return keeps its source bucket.
  SELECT pg_get_functiondef('public.sales_return_post(uuid)'::regprocedure) INTO v_def;
  v_old := 'case when v_return.return_type=''customer'' then ''available'' else v_line.inventory_status end';
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Customer-return posting inventory bucket expression not found.';
  END IF;
  v_def := replace(
    v_def,
    v_old,
    'case when v_return.return_type=''customer'' then ''quarantine'' else v_line.inventory_status end'
  );
  EXECUTE v_def;
END
$migration$;

-- Prevent the legacy generic by-product movement RPC from exposing internal QC status changes.
DO $migration$
DECLARE
  v_def text;
  v_old text;
BEGIN
  SELECT pg_get_functiondef(
    'public.create_inventory_movement_by_product(uuid,uuid,character varying,numeric,character varying,uuid,character varying,character varying,text)'::regprocedure
  ) INTO v_def;

  v_old := '        ''opening_balance'', ''status_change''' || chr(10) ||
           '    ) THEN';
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Generic by-product movement type allowlist not found.';
  END IF;
  v_def := replace(v_def, v_old, '        ''opening_balance''' || chr(10) || '    ) THEN');
  EXECUTE v_def;

  -- Supplier Return may be posted against a partially returned Goods Receipt too.
  SELECT pg_get_functiondef('public.sales_return_post(uuid)'::regprocedure) INTO v_def;
  v_old := 'perform 1 from public.goods_receipts where id=v_return.source_goods_receipt_id and status=''posted'' for update;';
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Supplier Return source-lock status check not found.';
  END IF;
  v_def := replace(
    v_def,
    v_old,
    'perform 1 from public.goods_receipts where id=v_return.source_goods_receipt_id and status in (''posted'',''partially_returned'') for update;'
  );
  EXECUTE v_def;
END
$migration$;

-- Restore the existing QC action as an internal, auditable status-change movement.
CREATE OR REPLACE FUNCTION public.sales_return_restock_unit(p_return_item_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_item public.sales_return_items%rowtype;
  v_return public.sales_returns%rowtype;
  v_unit public.product_units%rowtype;
  v_movement uuid;
BEGIN
  IF v_user IS NULL
     OR NOT public.has_permission('inventory.update')
     OR NOT public.has_permission('sales.return') THEN
    RAISE EXCEPTION 'Permission inventory.update dan sales.return diperlukan untuk QC retur.';
  END IF;

  SELECT * INTO v_item
  FROM public.sales_return_items
  WHERE id = p_return_item_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Baris retur tidak ditemukan.'; END IF;

  SELECT * INTO v_return
  FROM public.sales_returns
  WHERE id = v_item.return_id
  FOR UPDATE;
  IF NOT FOUND OR v_return.return_type <> 'customer' OR v_return.status <> 'posted' THEN
    RAISE EXCEPTION 'QC hanya berlaku untuk Customer Return yang sudah diposting.';
  END IF;
  IF v_return.created_by = v_user OR v_return.approved_by = v_user OR v_return.posted_by = v_user THEN
    RAISE EXCEPTION 'Pembuat, approver, dan poster retur tidak boleh menjadi petugas QC.';
  END IF;
  IF v_item.product_unit_id IS NULL OR v_item.inventory_movement_id IS NULL THEN
    RAISE EXCEPTION 'QC terpisah hanya berlaku untuk Product Unit yang tercatat pada Customer Return.';
  END IF;
  IF v_item.restock_movement_id IS NOT NULL THEN
    RAISE EXCEPTION 'Product Unit ini sudah lolos QC dan direstok.';
  END IF;
  IF v_item.inventory_status <> 'quarantine' THEN
    RAISE EXCEPTION 'Baris Customer Return tidak berada pada bucket Quarantine.';
  END IF;
  IF NOT public.has_warehouse_access(v_return.warehouse_id) THEN
    RAISE EXCEPTION 'Akses warehouse ditolak.';
  END IF;

  SELECT * INTO v_unit
  FROM public.product_units
  WHERE id = v_item.product_unit_id
  FOR UPDATE;
  IF NOT FOUND
     OR v_unit.unit_status <> 'quarantine'
     OR v_unit.warehouse_id IS DISTINCT FROM v_return.warehouse_id
     OR v_unit.product_variant_id IS DISTINCT FROM v_item.product_variant_id THEN
    RAISE EXCEPTION 'Product Unit tidak lagi berada di Quarantine pada warehouse retur.';
  END IF;

  INSERT INTO public.inventory_movements (
    product_id, product_variant_id, warehouse_id, product_unit_id,
    movement_type, status, quantity_delta, inventory_status,
    status_from, status_to, source_reference_type, source_reference_id,
    source_reference_number, notes, created_by
  ) VALUES (
    v_item.product_id, v_item.product_variant_id, v_return.warehouse_id, v_item.product_unit_id,
    'status_change', 'draft', 0, 'available',
    'quarantine', 'available', 'sales_return_qc', v_item.id,
    v_return.return_number, 'QC Customer Return — ' || v_return.return_number, v_user
  )
  RETURNING id INTO v_movement;

  PERFORM public.post_inventory_movement_unlocked(v_movement, NULL);

  UPDATE public.sales_return_items
  SET restock_movement_id = v_movement
  WHERE id = v_item.id;

  RETURN v_movement;
END;
$function$;
