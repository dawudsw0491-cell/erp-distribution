-- Align Goods Receipt creation with the active PO workflow and enforce supplier-SKU MOQ.
DO $migration$
DECLARE
  v_definition text;
  v_old text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef('public.create_goods_receipt(uuid,date,text,jsonb)'::regprocedure)
  INTO v_definition;

  v_old := 'IF v_po.status NOT IN (''approved'', ''partially_received'') THEN';
  v_new := 'IF v_po.status NOT IN (''draft'', ''approved'', ''partially_received'') THEN';

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Expected create_goods_receipt status guard was not found; migration stopped.';
  END IF;

  v_definition := replace(v_definition, v_old, v_new);
  v_definition := replace(
    v_definition,
    'Goods Receipt hanya dapat dibuat untuk PO approved atau partially_received',
    'Goods Receipt hanya dapat dibuat untuk PO aktif atau partially diterima'
  );
  EXECUTE v_definition;

  SELECT pg_get_functiondef('public.create_purchase_order(uuid,uuid,date,date,text,jsonb,numeric)'::regprocedure)
  INTO v_definition;

  IF position('v_minimum_order_quantity' IN v_definition) = 0 THEN
    v_definition := replace(
      v_definition,
      '    v_line_total NUMERIC(18,2);',
      '    v_line_total NUMERIC(18,2);' || E'\n' ||
      '    v_minimum_order_quantity NUMERIC(18,3);'
    );
  END IF;

  v_old := $old$        IF NOT EXISTS (
            SELECT 1
            FROM public.product_variants pv
            JOIN public.products p
              ON p.id = pv.product_id
            WHERE pv.id = v_variant_id
              AND pv.is_active = TRUE
              AND p.is_active = TRUE
        ) THEN
            RAISE EXCEPTION
                'Product variant % not found or inactive',
                v_variant_id;
        END IF;$old$;

  v_new := v_old || E'\n\n' ||
  $new$        SELECT ps.minimum_order_quantity
        INTO v_minimum_order_quantity
        FROM public.product_suppliers ps
        WHERE ps.supplier_id = p_supplier_id
          AND ps.is_active = TRUE
          AND (
            ps.product_variant_id = v_variant_id
            OR (
              ps.product_variant_id IS NULL
              AND ps.product_id = v_product_id
            )
          )
        ORDER BY CASE WHEN ps.product_variant_id = v_variant_id THEN 0 ELSE 1 END
        LIMIT 1;

        IF NOT FOUND THEN
            RAISE EXCEPTION
                'SKU % belum terdaftar pada daftar pasokan pemasok yang dipilih',
                v_variant_id;
        END IF;

        IF v_quantity < v_minimum_order_quantity THEN
            RAISE EXCEPTION
                'Jumlah pembelian SKU % di bawah MOQ pemasok (%).',
                v_variant_id,
                v_minimum_order_quantity;
        END IF;$new$;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Expected create_purchase_order product validation block was not found; migration stopped.';
  END IF;

  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END
$migration$;
