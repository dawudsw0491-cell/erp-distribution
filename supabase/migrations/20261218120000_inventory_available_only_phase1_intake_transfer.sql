-- Phase 1: enforce Available-only intake and transfer creation.
-- Historical records remain intact; new legacy stock buckets are rejected.
DO $$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_functiondef('public.create_goods_receipt_by_product(uuid,date,text,jsonb)'::regprocedure) INTO v_def;
  IF v_def !~ 'v_inventory_status NOT IN' THEN RAISE EXCEPTION 'Goods Receipt validation not found'; END IF;
  v_def := regexp_replace(v_def, 'IF v_inventory_status NOT IN[[:space:]]*\([^)]*\) THEN', 'IF v_inventory_status IS DISTINCT FROM ''available'' THEN');
  EXECUTE v_def;

  SELECT pg_get_functiondef('public.create_inventory_transfer_batch(uuid,uuid,uuid,numeric,character varying,uuid[],text)'::regprocedure) INTO v_def;
  IF v_def !~ 'p_inventory_status NOT IN' THEN RAISE EXCEPTION 'Batch transfer validation not found'; END IF;
  v_def := regexp_replace(v_def, 'IF p_inventory_status NOT IN[[:space:]]*\([^)]*\) THEN', 'IF p_inventory_status IS DISTINCT FROM ''available'' THEN');
  EXECUTE v_def;

  SELECT pg_get_functiondef('public.create_inventory_transfer(uuid,uuid,uuid,numeric,character varying,uuid,text)'::regprocedure) INTO v_def;
  IF v_def !~ 'p_inventory_status NOT IN' THEN RAISE EXCEPTION 'Single transfer validation not found'; END IF;
  v_def := regexp_replace(v_def, 'IF p_inventory_status IS NULL[[:space:]]*OR p_inventory_status NOT IN[[:space:]]*\([^)]*\) THEN', 'IF p_inventory_status IS DISTINCT FROM ''available'' THEN');
  EXECUTE v_def;
END $$;
