-- Available-only Stock Opname and Transfer posting rules.
DO $migration$
DECLARE
  v_def text;
BEGIN
  -- Snapshot exactly one operational bucket: Available.
  SELECT pg_get_functiondef('public.start_stock_opname(uuid)'::regprocedure) INTO v_def;
  v_def := replace(v_def,
    '''available''::varchar),' || chr(10) || '                (''reserved''::varchar),' || chr(10) || '                (''quarantine''::varchar),' || chr(10) || '                (''damaged''::varchar),' || chr(10) || '                (''repair''::varchar)',
    '''available''::varchar)');
  v_def := replace(v_def,
    '''available''::varchar),' || chr(10) || '            (''reserved''::varchar),' || chr(10) || '            (''quarantine''::varchar),' || chr(10) || '            (''damaged''::varchar),' || chr(10) || '            (''repair''::varchar)',
    '''available''::varchar)');
  EXECUTE v_def;

  -- Unit count cannot observe or record legacy statuses.
  SELECT pg_get_functiondef('public.record_stock_opname_unit_count(uuid,uuid,boolean,character varying,text)'::regprocedure) INTO v_def;
  v_def := replace(v_def,
    '''available'', ''reserved'', ''quarantine'', ''damaged'', ''repair''',
    '''available''');
  v_def := replace(v_def,
    'IF p_observed_status IS NOT NULL' || chr(10) || '       AND p_observed_status NOT IN (' || chr(10) || '           ''available''' || chr(10) || '       )',
    'IF p_observed_status IS NOT NULL AND p_observed_status <> ''available''');
  v_def := replace(v_def,
    'IF v_item_status IS DISTINCT FROM ''available'' THEN RAISE EXCEPTION ''Stock Opname hanya mendukung status Available.''; END IF;' || chr(10) || chr(10),
    '');
  v_def := replace(v_def,
    'IF v_unit_status IS DISTINCT FROM v_item_status THEN',
    'IF v_unit_status IS DISTINCT FROM ''available'' OR v_item_status IS DISTINCT FROM ''available'' THEN');
  EXECUTE v_def;

  -- Posting accepts only Available snapshot rows and updates Available/on-hand together.
  SELECT pg_get_functiondef('public.post_stock_opname_unlocked(uuid)'::regprocedure) INTO v_def;
  v_def := replace(v_def,
    '    v_bucket := CASE v_item.inventory_status' || chr(10) ||
    '            WHEN ''available'' THEN v_balance.available_quantity' || chr(10) ||
    '            WHEN ''reserved'' THEN v_balance.reserved_quantity' || chr(10) ||
    '            WHEN ''quarantine'' THEN v_balance.quarantine_quantity' || chr(10) ||
    '            WHEN ''damaged'' THEN v_balance.damaged_quantity' || chr(10) ||
    '            WHEN ''repair'' THEN v_balance.repair_quantity' || chr(10) ||
    '            ELSE NULL' || chr(10) ||
    '        END;',
    '        IF v_item.inventory_status IS DISTINCT FROM ''available'' THEN RAISE EXCEPTION ''Stock Opname hanya mendukung Available.''; END IF;' || chr(10) ||
    '        v_bucket := v_balance.available_quantity;');
  v_def := replace(v_def,
    '            available_quantity = available_quantity +' || chr(10) ||
    '                CASE WHEN v_item.inventory_status = ''available'' THEN v_delta ELSE 0 END,' || chr(10) ||
    '            reserved_quantity = reserved_quantity +' || chr(10) ||
    '                CASE WHEN v_item.inventory_status = ''reserved'' THEN v_delta ELSE 0 END,' || chr(10) ||
    '            quarantine_quantity = quarantine_quantity +' || chr(10) ||
    '                CASE WHEN v_item.inventory_status = ''quarantine'' THEN v_delta ELSE 0 END,' || chr(10) ||
    '            damaged_quantity = damaged_quantity +' || chr(10) ||
    '                CASE WHEN v_item.inventory_status = ''damaged'' THEN v_delta ELSE 0 END,' || chr(10) ||
    '            repair_quantity = repair_quantity +' || chr(10) ||
    '                CASE WHEN v_item.inventory_status = ''repair'' THEN v_delta ELSE 0 END,',
    '            available_quantity = available_quantity + v_delta,');
  EXECUTE v_def;

  -- Transfer posting updates only Available and keeps on_hand aligned.
  SELECT pg_get_functiondef('public.post_inventory_transfer_unlocked(uuid)'::regprocedure) INTO v_def;
  v_def := replace(v_def,
    '        available_quantity =' || chr(10) ||
    '            available_quantity' || chr(10) ||
    '            + CASE WHEN v_out.inventory_status = ''available''' || chr(10) ||
    '                   THEN -v_quantity ELSE 0 END,' || chr(10) || chr(10) ||
    '        reserved_quantity =' || chr(10) ||
    '            reserved_quantity' || chr(10) ||
    '            + CASE WHEN v_out.inventory_status = ''reserved''' || chr(10) ||
    '                   THEN -v_quantity ELSE 0 END,' || chr(10) || chr(10) ||
    '        quarantine_quantity =' || chr(10) ||
    '            quarantine_quantity' || chr(10) ||
    '            + CASE WHEN v_out.inventory_status = ''quarantine''' || chr(10) ||
    '                   THEN -v_quantity ELSE 0 END,' || chr(10) || chr(10) ||
    '        damaged_quantity =' || chr(10) ||
    '            damaged_quantity' || chr(10) ||
    '            + CASE WHEN v_out.inventory_status = ''damaged''' || chr(10) ||
    '                   THEN -v_quantity ELSE 0 END,' || chr(10) || chr(10) ||
    '        repair_quantity =' || chr(10) ||
    '            repair_quantity' || chr(10) ||
    '            + CASE WHEN v_out.inventory_status = ''repair''' || chr(10) ||
    '                   THEN -v_quantity ELSE 0 END,',
    '        available_quantity = available_quantity - v_quantity,');
  v_def := replace(v_def,
    '        available_quantity =' || chr(10) ||
    '            available_quantity' || chr(10) ||
    '            + CASE WHEN v_in.inventory_status = ''available''' || chr(10) ||
    '                   THEN v_quantity ELSE 0 END,' || chr(10) || chr(10) ||
    '        reserved_quantity =' || chr(10) ||
    '            reserved_quantity' || chr(10) ||
    '            + CASE WHEN v_in.inventory_status = ''reserved''' || chr(10) ||
    '                   THEN v_quantity ELSE 0 END,' || chr(10) || chr(10) ||
    '        quarantine_quantity =' || chr(10) ||
    '            quarantine_quantity' || chr(10) ||
    '            + CASE WHEN v_in.inventory_status = ''quarantine''' || chr(10) ||
    '                   THEN v_quantity ELSE 0 END,' || chr(10) || chr(10) ||
    '        damaged_quantity =' || chr(10) ||
    '            damaged_quantity' || chr(10) ||
    '            + CASE WHEN v_in.inventory_status = ''damaged''' || chr(10) ||
    '                   THEN v_quantity ELSE 0 END,' || chr(10) || chr(10) ||
    '        repair_quantity =' || chr(10) ||
    '            repair_quantity' || chr(10) ||
    '            + CASE WHEN v_in.inventory_status = ''repair''' || chr(10) ||
    '                   THEN v_quantity ELSE 0 END,',
    '        available_quantity = available_quantity + v_quantity,');
  EXECUTE v_def;
END
$migration$;

CREATE OR REPLACE FUNCTION public.reconcile_identity_tracked_inventory_balances(
  p_product_variant_id uuid,
  p_warehouse_ids uuid[],
  p_reason text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_product_id uuid;
  v_tracking_type text;
  v_warehouse_id uuid;
  v_balance record;
  v_new_available numeric;
  v_new_on_hand numeric;
  v_new_value numeric;
  v_new_avg numeric;
  v_delta numeric;
  v_value_delta numeric;
  v_movement_id uuid;
  v_reference text;
  v_results jsonb := '[]'::jsonb;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT (public.has_permission('inventory.opname') OR public.is_owner()) THEN
    RAISE EXCEPTION 'Permission denied: inventory.opname required.';
  END IF;
  IF p_product_variant_id IS NULL OR p_warehouse_ids IS NULL
     OR cardinality(p_warehouse_ids) < 1 OR cardinality(p_warehouse_ids) > 10
     OR array_position(p_warehouse_ids, NULL) IS NOT NULL
     OR (SELECT count(DISTINCT x) FROM unnest(p_warehouse_ids) x) <> cardinality(p_warehouse_ids)
     OR NULLIF(btrim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'Variant, unique warehouse list, and reconciliation reason are required.';
  END IF;
  SELECT pv.product_id, p.tracking_type INTO v_product_id, v_tracking_type
  FROM public.product_variants pv JOIN public.products p ON p.id = pv.product_id
  WHERE pv.id = p_product_variant_id AND pv.is_active = TRUE
    AND p.is_active = TRUE AND p.product_type = 'goods';
  IF NOT FOUND OR v_tracking_type NOT IN ('imei','serial') THEN
    RAISE EXCEPTION 'Only active identity-tracked goods can be reconciled.';
  END IF;
  FOREACH v_warehouse_id IN ARRAY p_warehouse_ids LOOP
    IF NOT public.has_warehouse_access(v_warehouse_id) THEN
      RAISE EXCEPTION 'Warehouse access denied for warehouse %.', v_warehouse_id;
    END IF;
  END LOOP;
  PERFORM b.id FROM public.inventory_balances b
  WHERE b.product_variant_id = p_product_variant_id AND b.warehouse_id = ANY(p_warehouse_ids)
  ORDER BY b.warehouse_id, b.id FOR UPDATE;
  IF (SELECT count(*) FROM public.inventory_balances
      WHERE product_variant_id = p_product_variant_id AND warehouse_id = ANY(p_warehouse_ids))
      <> cardinality(p_warehouse_ids) THEN
    RAISE EXCEPTION 'Inventory balance row missing; create or repair it through the authorized inventory workflow first.';
  END IF;
  FOREACH v_warehouse_id IN ARRAY p_warehouse_ids LOOP
    SELECT * INTO v_balance FROM public.inventory_balances
    WHERE product_variant_id = p_product_variant_id AND warehouse_id = v_warehouse_id FOR UPDATE;
    SELECT count(*) FILTER (WHERE unit_status = 'available')::numeric,
           coalesce(sum(unit_cost),0)::numeric
      INTO v_new_available, v_new_value
    FROM public.product_units
    WHERE product_variant_id = p_product_variant_id AND warehouse_id = v_warehouse_id
      AND unit_status = 'available';
    v_new_on_hand := v_new_available;
    v_new_avg := CASE WHEN v_new_on_hand = 0 THEN 0 ELSE round(v_new_value / v_new_on_hand,6) END;
    v_delta := v_new_on_hand - v_balance.available_quantity;
    v_value_delta := v_new_value - v_balance.inventory_value;
    IF v_delta <> 0 THEN
      v_movement_id := gen_random_uuid();
      v_reference := 'IDREC-' || upper(left(replace(gen_random_uuid()::text,'-',''),12));
      INSERT INTO public.inventory_movements (
        id,product_variant_id,product_id,warehouse_id,movement_type,status,quantity_delta,
        inventory_status,source_reference_type,source_reference_id,source_reference_number,
        notes,created_by,posted_by,posted_at
      ) VALUES (
        v_movement_id,p_product_variant_id,v_product_id,v_warehouse_id,'adjustment','posted',
        v_delta,'available','stock_identity_reconciliation',p_product_variant_id,v_reference,
        'Identity stock reconciliation: ' || btrim(p_reason),v_user_id,v_user_id,clock_timestamp()
      );
      INSERT INTO public.inventory_valuation_logs (
        inventory_movement_id,product_variant_id,product_id,warehouse_id,transaction_type,
        quantity_before,quantity_after,quantity_delta,value_before,value_after,inventory_value_delta,
        average_cost_before,average_cost_after,created_by
      ) VALUES (
        v_movement_id,p_product_variant_id,v_product_id,v_warehouse_id,'adjustment',
        v_balance.available_quantity,v_new_on_hand,v_delta,v_balance.inventory_value,v_new_value,
        v_value_delta,v_balance.average_unit_cost,v_new_avg,v_user_id
      );
    ELSIF v_value_delta <> 0 THEN
      RAISE EXCEPTION 'Value-only discrepancy for warehouse % requires valuation review; no automatic adjustment performed.', v_warehouse_id;
    END IF;
    UPDATE public.inventory_balances
    SET available_quantity = v_new_available,
        on_hand_quantity = v_new_on_hand,
        inventory_value = v_new_value,
        average_unit_cost = v_new_avg,
        updated_at = clock_timestamp()
    WHERE id = v_balance.id;
    v_results := v_results || jsonb_build_array(jsonb_build_object(
      'warehouse_id',v_warehouse_id,'available',v_new_available,
      'on_hand',v_new_on_hand,'inventory_value',v_new_value,'quantity_delta',v_delta
    ));
  END LOOP;
  RETURN jsonb_build_object('product_variant_id',p_product_variant_id,
    'tracking_type',v_tracking_type,'reason',btrim(p_reason),'warehouses',v_results);
END;
$function$;
