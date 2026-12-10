DO $migration$
DECLARE
  v_definition text;
  v_old text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef(
    'public.sales_create_delivery_order(uuid, date, text, jsonb)'::regprocedure
  ) INTO v_definition;

  v_old := $old$
    if v_line.tracking_type='serial' and (v_unit_id is null or v_quantity <> 1) then
      raise exception 'Produk serial wajib memilih satu Product Unit untuk setiap baris.';
    end if;
    if v_unit_id is not null then
$old$;

  v_new := $new$
    if v_line.tracking_type='serial' and (v_unit_id is null or v_quantity <> 1) then
      raise exception 'Produk serial wajib memilih satu Product Unit untuk setiap baris.';
    end if;
    if v_line.tracking_type='imei' and v_quantity <> trunc(v_quantity) then
      raise exception 'Kuantitas IMEI harus berupa bilangan bulat.';
    end if;
    if v_unit_id is not null then
$new$;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Could not locate Sales Delivery Order tracking validation.';
  END IF;

  EXECUTE replace(v_definition, v_old, v_new);
END;
$migration$;
