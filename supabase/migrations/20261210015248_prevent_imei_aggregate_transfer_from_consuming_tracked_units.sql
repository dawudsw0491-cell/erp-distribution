DO $migration$
DECLARE
  v_definition text;
  v_old text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef(
    'public.create_inventory_transfer(uuid, uuid, uuid, numeric, character varying, uuid, text)'::regprocedure
  ) INTO v_definition;

  v_old := $old$
            IF p_quantity <> TRUNC(p_quantity) THEN
                RAISE EXCEPTION
                    'Aggregate IMEI transfer harus menggunakan kuantitas bilangan bulat.';
            END IF;
$old$;

  v_new := $new$
            IF p_quantity <> TRUNC(p_quantity) THEN
                RAISE EXCEPTION
                    'Aggregate IMEI transfer harus menggunakan kuantitas bilangan bulat.';
            END IF;

            IF p_quantity > v_source_quantity - (
                SELECT COUNT(*)::numeric
                FROM public.product_units
                WHERE product_variant_id = p_product_variant_id
                  AND warehouse_id = p_source_warehouse_id
                  AND unit_status = p_inventory_status
            ) THEN
                RAISE EXCEPTION
                    'Stok IMEI agregat tanpa identitas unit tidak mencukupi. Gunakan unit IMEI individual.';
            END IF;
$new$;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Could not locate aggregate IMEI validation in create_inventory_transfer.';
  END IF;

  EXECUTE replace(v_definition, v_old, v_new);

  SELECT pg_get_functiondef(
    'public.post_inventory_transfer_unlocked(uuid)'::regprocedure
  ) INTO v_definition;

  v_old := $old$
    IF v_source_status_quantity < v_quantity THEN
        RAISE EXCEPTION
            'Saldo status stok gudang sumber tidak mencukupi.';
    END IF;
$old$;

  v_new := $new$
    IF v_tracking_type = 'imei'
       AND v_out.product_unit_id IS NULL THEN
        PERFORM u.id
        FROM public.product_units u
        WHERE u.product_variant_id = v_out.product_variant_id
          AND u.warehouse_id = v_out.warehouse_id
          AND u.unit_status = v_out.inventory_status
        ORDER BY u.id
        FOR UPDATE;

        IF v_quantity > v_source_status_quantity - (
            SELECT COUNT(*)::numeric
            FROM public.product_units u
            WHERE u.product_variant_id = v_out.product_variant_id
              AND u.warehouse_id = v_out.warehouse_id
              AND u.unit_status = v_out.inventory_status
        ) THEN
            RAISE EXCEPTION
                'Stok IMEI agregat tanpa identitas unit tidak mencukupi. Gunakan unit IMEI individual.';
        END IF;
    END IF;

    IF v_source_status_quantity < v_quantity THEN
        RAISE EXCEPTION
            'Saldo status stok gudang sumber tidak mencukupi.';
    END IF;
$new$;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Could not locate source bucket validation in post_inventory_transfer_unlocked.';
  END IF;

  EXECUTE replace(v_definition, v_old, v_new);
END;
$migration$;
