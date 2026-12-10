DO $migration$
DECLARE
  v_definition text;
  v_old text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef(
    'public.post_inventory_movement_unlocked(uuid, numeric)'::regprocedure
  ) INTO v_definition;

  v_old := $old$
        IF v_bucket_before < v_quantity THEN
            RAISE EXCEPTION
                'Stok pada bucket % tidak mencukupi. Tersedia: %, diperlukan: %.',
                v_movement.inventory_status,
                v_bucket_before,
                v_quantity;
        END IF;
$old$;

  v_new := $new$
        IF v_tracking_type = 'imei'
           AND v_movement.product_unit_id IS NULL
           AND v_movement.quantity_delta < 0 THEN
            PERFORM u.id
            FROM public.product_units u
            WHERE u.product_variant_id = v_movement.product_variant_id
              AND u.warehouse_id = v_movement.warehouse_id
              AND u.unit_status = v_movement.inventory_status
            ORDER BY u.id
            FOR UPDATE;

            IF v_quantity > v_bucket_before - (
                SELECT COUNT(*)::numeric
                FROM public.product_units u
                WHERE u.product_variant_id = v_movement.product_variant_id
                  AND u.warehouse_id = v_movement.warehouse_id
                  AND u.unit_status = v_movement.inventory_status
            ) THEN
                RAISE EXCEPTION
                    'Stok IMEI agregat tanpa identitas unit tidak mencukupi. Gunakan unit IMEI individual.';
            END IF;
        END IF;

        IF v_bucket_before < v_quantity THEN
            RAISE EXCEPTION
                'Stok pada bucket % tidak mencukupi. Tersedia: %, diperlukan: %.',
                v_movement.inventory_status,
                v_bucket_before,
                v_quantity;
        END IF;
$new$;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Could not locate inventory bucket validation in post_inventory_movement_unlocked.';
  END IF;

  EXECUTE replace(v_definition, v_old, v_new);
END;
$migration$;
