DO $migration$
DECLARE
  v_definition text;
  v_old text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef(
    'public.create_inventory_movement(uuid, uuid, character varying, numeric, character varying, uuid, character varying, character varying, text)'::regprocedure
  ) INTO v_definition;

  v_old := $old$
    IF v_tracking_type = 'quantity' THEN
      IF p_product_unit_id IS NOT NULL THEN
        RAISE EXCEPTION 'Produk quantity tidak boleh menggunakan product_unit_id.';
      END IF;
    ELSIF v_tracking_type = 'imei' THEN
      IF p_product_unit_id IS NULL THEN
        IF p_quantity_delta <> TRUNC(p_quantity_delta) THEN
          RAISE EXCEPTION 'Mutasi IMEI agregat harus menggunakan bilangan bulat.';
        END IF;
      ELSE
        IF ABS(p_quantity_delta) <> 1 THEN
          RAISE EXCEPTION 'Mutasi unit IMEI harus satu unit.';
        END IF;

        SELECT unit_status
        INTO v_unit_status
        FROM public.product_units
        WHERE id = p_product_unit_id
          AND product_variant_id = p_product_variant_id
          AND warehouse_id = p_warehouse_id
        FOR UPDATE;

        IF NOT FOUND OR v_unit_status IS DISTINCT FROM p_inventory_status THEN
          RAISE EXCEPTION 'IMEI unit tidak ditemukan atau statusnya tidak sesuai.';
        END IF;
      END IF;
    ELSIF v_tracking_type = 'serial' THEN
      IF p_product_unit_id IS NULL OR ABS(p_quantity_delta) <> 1 THEN
        RAISE EXCEPTION 'Produk serial harus menggunakan satu unit individual.';
      END IF;

      SELECT unit_status
      INTO v_unit_status
      FROM public.product_units
      WHERE id = p_product_unit_id
        AND product_variant_id = p_product_variant_id
        AND warehouse_id = p_warehouse_id
        AND unit_status = p_inventory_status
      FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Serial unit tidak ditemukan atau statusnya tidak sesuai.';
      END IF;
    ELSE
      RAISE EXCEPTION 'Tracking type produk tidak dikenal.';
    END IF;
$old$;

  v_new := $new$
    IF v_tracking_type = 'quantity' THEN
      IF p_product_unit_id IS NOT NULL THEN
        RAISE EXCEPTION 'Produk quantity tidak boleh menggunakan product_unit_id.';
      END IF;
    ELSIF v_tracking_type = 'imei' THEN
      IF p_product_unit_id IS NOT NULL THEN
        RAISE EXCEPTION
          'Adjustment unit IMEI individual tidak boleh melalui mutasi agregat. Gunakan workflow unit khusus.';
      END IF;

      IF p_quantity_delta <> TRUNC(p_quantity_delta) THEN
        RAISE EXCEPTION 'Mutasi IMEI agregat harus menggunakan bilangan bulat.';
      END IF;
    ELSIF v_tracking_type = 'serial' THEN
      RAISE EXCEPTION
        'Adjustment serial individual tidak tersedia melalui mutasi agregat. Gunakan workflow unit khusus.';
    ELSE
      RAISE EXCEPTION 'Tracking type produk tidak dikenal.';
    END IF;
$new$;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Could not locate generic movement tracking block.';
  END IF;

  EXECUTE replace(v_definition, v_old, v_new);
END;
$migration$;
