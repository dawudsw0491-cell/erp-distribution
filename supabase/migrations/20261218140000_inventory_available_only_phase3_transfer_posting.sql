-- Phase 3: enforce Available-only posting for stock transfers.
DO $$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_functiondef('public.post_inventory_transfer_unlocked(uuid)'::regprocedure) INTO v_def;
  IF v_def !~ 'v_out.inventory_status NOT IN' THEN RAISE EXCEPTION 'Transfer posting validation not found'; END IF;
  v_def := regexp_replace(
    v_def,
    'IF v_out.inventory_status NOT IN[[:space:]]*\([^)]*\) THEN[[:space:]]*RAISE EXCEPTION[[:space:]]*''Inventory status transfer tidak valid.'';',
    'IF v_out.inventory_status IS DISTINCT FROM ''available'' THEN RAISE EXCEPTION ''Transfer hanya mendukung status Available.'';'
  );
  IF v_def ~ 'v_out.inventory_status NOT IN' THEN RAISE EXCEPTION 'Transfer status validation was not replaced'; END IF;

  -- Resolve source stock only from Available; other statuses cannot reach posting.
  v_def := regexp_replace(
    v_def,
    'CASE v_out.inventory_status[[:space:]]*WHEN ''available'' THEN[[:space:]]*v_source_status_quantity := v_source.available_quantity;[[:space:]]*WHEN ''reserved'' THEN[[:space:]]*v_source_status_quantity := v_source.reserved_quantity;[[:space:]]*WHEN ''quarantine'' THEN[[:space:]]*v_source_status_quantity := v_source.quarantine_quantity;[[:space:]]*WHEN ''damaged'' THEN[[:space:]]*v_source_status_quantity := v_source.damaged_quantity;[[:space:]]*WHEN ''repair'' THEN[[:space:]]*v_source_status_quantity := v_source.repair_quantity;[[:space:]]*ELSE[[:space:]]*RAISE EXCEPTION[[:space:]]*''Status inventory tidak valid: %'',[[:space:]]*v_out.inventory_status;[[:space:]]*END CASE;',
    'v_source_status_quantity := v_source.available_quantity;'
  );
  IF v_def ~ 'v_source_status_quantity := v_source.reserved_quantity' THEN RAISE EXCEPTION 'Transfer source bucket CASE was not replaced'; END IF;
  EXECUTE v_def;
END $$;
