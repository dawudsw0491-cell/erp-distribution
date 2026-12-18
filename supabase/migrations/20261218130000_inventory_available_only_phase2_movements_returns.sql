-- Phase 2: enforce Available-only inventory movements and customer returns.
DO $$
DECLARE
  v_def text;
  v_old text;
BEGIN
  -- No new status_change movements; only adjustment and purchase are manually creatable.
  SELECT pg_get_functiondef('public.create_inventory_movement(uuid,uuid,character varying,numeric,character varying,uuid,character varying,character varying,text)'::regprocedure) INTO v_def;
  IF v_def !~ 'status_change' THEN RAISE EXCEPTION 'Movement creation function signature/body mismatch'; END IF;
  v_def := replace(v_def, 'IF p_movement_type NOT IN (''adjustment'', ''status_change'', ''purchase'') THEN', 'IF p_movement_type NOT IN (''adjustment'', ''purchase'') THEN');
  v_def := regexp_replace(v_def, 'IF p_inventory_status NOT IN[[:space:]]*\([^)]*\) THEN', 'IF p_inventory_status IS DISTINCT FROM ''available'' THEN');
  EXECUTE v_def;

  SELECT pg_get_functiondef('public.create_inventory_movement_by_product(uuid,uuid,character varying,numeric,character varying,uuid,character varying,character varying,text)'::regprocedure) INTO v_def;
  v_def := replace(v_def, 'IF p_movement_type NOT IN (''adjustment'', ''status_change'', ''purchase'') THEN', 'IF p_movement_type NOT IN (''adjustment'', ''purchase'') THEN');
  v_def := regexp_replace(v_def, 'IF p_inventory_status NOT IN[[:space:]]*\([^)]*\) THEN', 'IF p_inventory_status IS DISTINCT FROM ''available'' THEN');
  EXECUTE v_def;

  -- Posting engine: reject legacy status_change and non-Available bucket movements.
  SELECT pg_get_functiondef('public.post_inventory_movement_unlocked(uuid,numeric)'::regprocedure) INTO v_def;
  v_old := '    IF v_movement.movement_type = ''status_change'' THEN';
  IF position(v_old in v_def) = 0 THEN RAISE EXCEPTION 'Movement posting status_change branch not found'; END IF;
  v_def := replace(v_def, v_old, '    IF v_movement.movement_type = ''status_change'' THEN RAISE EXCEPTION ''Status change sudah tidak didukung; gunakan Available.''; END IF;' || chr(10) || v_old);
  v_def := regexp_replace(v_def, 'IF v_movement.inventory_status NOT IN[[:space:]]*\([^)]*\) THEN', 'IF v_movement.inventory_status IS DISTINCT FROM ''available'' THEN');
  v_def := replace(v_def, 'IF v_movement.inventory_status <> ''quarantine'' THEN', 'IF v_movement.inventory_status <> ''available'' THEN');
  v_def := replace(v_def, '''Customer return wajib masuk quarantine.''', '''Customer return wajib masuk Available.''');
  v_def := replace(v_def, 'unit_status = ''quarantine'',', 'unit_status = ''available'',');
  EXECUTE v_def;

  -- Return draft snapshots and posted movement must both use Available.
  SELECT pg_get_functiondef('public.sales_return_create_draft(text,uuid,date,text,text,jsonb)'::regprocedure) INTO v_def;
  v_def := replace(v_def, '''quarantine'',v_line.product_name', '''available'',v_line.product_name');
  EXECUTE v_def;

  SELECT pg_get_functiondef('public.sales_return_post(uuid)'::regprocedure) INTO v_def;
  v_def := replace(v_def, 'then ''quarantine'' else v_line.inventory_status end', 'then ''available'' else v_line.inventory_status end');
  EXECUTE v_def;

  -- The former separate quarantine-to-Available action is obsolete: posting the return now restocks it.
  EXECUTE $fn$
    CREATE OR REPLACE FUNCTION public.sales_return_restock_unit(p_return_item_id uuid)
    RETURNS uuid
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path TO ''
    AS $body$
    BEGIN
      RAISE EXCEPTION 'Restok terpisah sudah tidak digunakan. Customer Return yang diposting langsung menambah Available.';
    END;
    $body$;
  $fn$;
END $$;
