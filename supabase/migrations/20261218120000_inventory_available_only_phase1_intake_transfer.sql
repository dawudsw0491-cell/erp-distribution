-- Phase 1: enforce Available-only intake and transfer creation.
-- Existing historical rows are retained; this migration prevents creation of new legacy stock buckets.
DO $$
DECLARE
  v_def text;
  v_old text;
BEGIN
  -- Goods Receipt: reject all non-Available inventory_status values.
  SELECT pg_get_functiondef('public.create_goods_receipt_by_product(uuid,date,text,jsonb)'::regprocedure) INTO v_def;
  v_old := $old$IF v_inventory_status NOT IN (
            'available',
            'reserved',
            'quarantine',
            'damaged',
            'repair'
        ) THEN$old$;
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Goods Receipt status validation pattern not found; migration stopped.';
  END IF;
  v_def := replace(v_def, v_old, $new$IF v_inventory_status IS DISTINCT FROM 'available' THEN$new$);
  EXECUTE v_def;

  -- Batch transfer: Available is the only accepted stock bucket.
  SELECT pg_get_functiondef('public.create_inventory_transfer_batch(uuid,uuid,uuid,numeric,character varying,uuid[],text)'::regprocedure) INTO v_def;
  v_old := $old$IF p_inventory_status NOT IN ('available','reserved','quarantine','damaged','repair') THEN$old$;
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Batch transfer status validation pattern not found; migration stopped.';
  END IF;
  v_def := replace(v_def, v_old, $new$IF p_inventory_status IS DISTINCT FROM 'available' THEN$new$);
  EXECUTE v_def;

  -- Single transfer: Available is the only accepted stock bucket.
  SELECT pg_get_functiondef('public.create_inventory_transfer(uuid,uuid,uuid,numeric,character varying,uuid,text)'::regprocedure) INTO v_def;
  v_old := $old$IF p_inventory_status IS NULL
       OR p_inventory_status NOT IN (
           'available',
           'reserved',
           'quarantine',
           'damaged',
           'repair'
       ) THEN$old$;
  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Single transfer status validation pattern not found; migration stopped.';
  END IF;
  v_def := replace(v_def, v_old, $new$IF p_inventory_status IS DISTINCT FROM 'available' THEN$new$);
  EXECUTE v_def;
END $$;
