DO $migration$
DECLARE v_def text;
BEGIN
  SELECT pg_get_functiondef('public.start_stock_opname(uuid)'::regprocedure) INTO v_def;
  v_def := replace(v_def,
    'SELECT CASE x.inventory_status' || chr(10) ||
    '                WHEN ''available'' THEN b.available_quantity' || chr(10) ||
    '                WHEN ''reserved'' THEN b.reserved_quantity' || chr(10) ||
    '                WHEN ''quarantine'' THEN b.quarantine_quantity' || chr(10) ||
    '                WHEN ''damaged'' THEN b.damaged_quantity' || chr(10) ||
    '                WHEN ''repair'' THEN b.repair_quantity' || chr(10) ||
    '            END AS quantity',
    'SELECT b.available_quantity AS quantity');
  v_def := replace(v_def,
    'SELECT CASE x.inventory_status' || chr(10) ||
    '            WHEN ''available'' THEN b.available_quantity' || chr(10) ||
    '            WHEN ''reserved'' THEN b.reserved_quantity' || chr(10) ||
    '            WHEN ''quarantine'' THEN b.quarantine_quantity' || chr(10) ||
    '            WHEN ''damaged'' THEN b.damaged_quantity' || chr(10) ||
    '            WHEN ''repair'' THEN b.repair_quantity' || chr(10) ||
    '        END AS quantity',
    'SELECT b.available_quantity AS quantity');
  IF position('reserved_quantity' in v_def) > 0
     OR position('quarantine_quantity' in v_def) > 0
     OR position('damaged_quantity' in v_def) > 0
     OR position('repair_quantity' in v_def) > 0 THEN
    RAISE EXCEPTION 'Available-only snapshot rewrite incomplete; migration aborted.';
  END IF;
  EXECUTE v_def;
END
$migration$;
