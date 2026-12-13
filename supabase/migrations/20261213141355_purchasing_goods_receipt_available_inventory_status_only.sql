-- Goods Receipt stock entry is always posted as available stock.
DO $migration$
DECLARE
  v_definition text;
  v_old text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef('public.create_goods_receipt(uuid,date,text,jsonb)'::regprocedure)
  INTO v_definition;

  v_old := $old$IF v_inventory_status NOT IN (
            'available',
            'reserved',
            'quarantine',
            'damaged',
            'repair'
        ) THEN$old$;
  v_new := $new$IF v_inventory_status NOT IN (
            'available'
        ) THEN$new$;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Expected Goods Receipt inventory status guard was not found; migration stopped.';
  END IF;

  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END
$migration$;
