CREATE TABLE IF NOT EXISTS public.inventory_transfer_units (
  movement_group_id uuid NOT NULL,
  product_unit_id uuid NOT NULL REFERENCES public.product_units(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (movement_group_id,product_unit_id)
);
CREATE INDEX IF NOT EXISTS idx_inventory_transfer_units_product_unit ON public.inventory_transfer_units(product_unit_id);
ALTER TABLE public.inventory_transfer_units ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "View transfer unit identities with inventory access" ON public.inventory_transfer_units;
CREATE POLICY "View transfer unit identities with inventory access"
ON public.inventory_transfer_units FOR SELECT TO authenticated
USING (
  public.has_permission('inventory.view')
  AND EXISTS (
    SELECT 1 FROM public.inventory_movements m
    WHERE m.movement_group_id=inventory_transfer_units.movement_group_id
      AND m.movement_type='transfer_out'
      AND public.has_warehouse_access(m.warehouse_id)
  )
);
REVOKE ALL ON public.inventory_transfer_units FROM anon,authenticated;
GRANT SELECT ON public.inventory_transfer_units TO authenticated;
REVOKE ALL ON FUNCTION public.create_inventory_transfer_batch(uuid,uuid,uuid,numeric,character varying,uuid[],text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_inventory_transfer_batch(uuid,uuid,uuid,numeric,character varying,uuid[],text) TO authenticated;
REVOKE ALL ON FUNCTION public.create_inventory_transfer(uuid,uuid,uuid,numeric,character varying,uuid,text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.create_inventory_transfer_batch(
    p_product_variant_id uuid,
    p_source_warehouse_id uuid,
    p_destination_warehouse_id uuid,
    p_quantity numeric,
    p_inventory_status character varying,
    p_product_unit_ids uuid[] DEFAULT ARRAY[]::uuid[],
    p_notes text DEFAULT NULL
) RETURNS uuid[]
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid := auth.uid();
    v_product_id uuid;
    v_tracking_type varchar(30);
    v_ids uuid[] := COALESCE(p_product_unit_ids, ARRAY[]::uuid[]);
    v_group_id uuid;
    v_reference varchar(50);
    v_source_qty numeric;
    v_count integer;
BEGIN
    IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.' USING ERRCODE='42501'; END IF;
    IF NOT public.has_permission('inventory.transfer') THEN RAISE EXCEPTION 'Permission denied: inventory.transfer.' USING ERRCODE='42501'; END IF;
    IF p_product_variant_id IS NULL OR p_source_warehouse_id IS NULL OR p_destination_warehouse_id IS NULL
       OR p_source_warehouse_id = p_destination_warehouse_id THEN
       RAISE EXCEPTION 'Produk dan gudang asal/tujuan tidak valid.';
    END IF;
    IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity <> trunc(p_quantity) THEN
       RAISE EXCEPTION 'Quantity transfer identitas harus bilangan bulat positif.';
    END IF;
    IF p_inventory_status NOT IN ('available','reserved','quarantine','damaged','repair') THEN
       RAISE EXCEPTION 'Inventory status tidak valid.';
    END IF;
    IF NULLIF(btrim(p_notes),'') IS NOT NULL AND length(p_notes)>2000 THEN RAISE EXCEPTION 'Catatan terlalu panjang.'; END IF;

    SELECT pv.product_id,p.tracking_type INTO v_product_id,v_tracking_type
    FROM public.product_variants pv JOIN public.products p ON p.id=pv.product_id
    WHERE pv.id=p_product_variant_id AND pv.is_active AND p.is_active AND p.product_type='goods';
    IF NOT FOUND THEN RAISE EXCEPTION 'Produk atau variant tidak ditemukan atau tidak aktif.'; END IF;
    IF v_tracking_type NOT IN ('imei','serial') THEN RAISE EXCEPTION 'Batch identitas hanya untuk produk IMEI/serial.'; END IF;
    IF cardinality(v_ids) <> p_quantity::integer OR cardinality(v_ids)=0 THEN
       RAISE EXCEPTION 'Jumlah unit IMEI/SN yang dipilih harus sama dengan quantity transfer.';
    END IF;
    IF array_position(v_ids,NULL) IS NOT NULL OR cardinality(v_ids)<>(SELECT count(DISTINCT x)::integer FROM unnest(v_ids) x) THEN
       RAISE EXCEPTION 'Daftar unit tidak valid atau mengandung duplikasi.';
    END IF;
    IF (SELECT count(*) FROM public.warehouses WHERE id IN (p_source_warehouse_id,p_destination_warehouse_id) AND is_active)<>2 THEN
       RAISE EXCEPTION 'Gudang asal dan tujuan harus aktif.';
    END IF;
    IF NOT public.has_warehouse_access(p_source_warehouse_id) OR NOT public.has_warehouse_access(p_destination_warehouse_id) THEN
       RAISE EXCEPTION 'Warehouse access denied.';
    END IF;

    PERFORM u.id FROM public.product_units u
    WHERE u.id=ANY(v_ids) ORDER BY u.id FOR UPDATE;
    SELECT count(*) INTO v_count
    FROM public.product_units u
    WHERE u.id=ANY(v_ids) AND u.product_variant_id=p_product_variant_id
      AND u.warehouse_id=p_source_warehouse_id AND u.unit_status=p_inventory_status;
    IF v_count <> cardinality(v_ids) THEN
       RAISE EXCEPTION 'Unit tidak ditemukan pada SKU, gudang asal, atau status stok yang dipilih.';
    END IF;
    IF v_tracking_type='imei' AND EXISTS (
       SELECT 1 FROM unnest(v_ids) x WHERE NOT EXISTS (
          SELECT 1 FROM public.product_unit_identifiers pui
          WHERE pui.product_unit_id=x AND pui.identifier_type='IMEI_1' AND NULLIF(btrim(pui.identifier_value),'') IS NOT NULL
       )
    ) THEN RAISE EXCEPTION 'Setiap unit wajib memiliki IMEI_1.'; END IF;
    IF v_tracking_type='serial' AND EXISTS (
       SELECT 1 FROM unnest(v_ids) x WHERE NOT EXISTS (
          SELECT 1 FROM public.product_unit_identifiers pui
          WHERE pui.product_unit_id=x AND pui.identifier_type='SERIAL_NUMBER' AND NULLIF(btrim(pui.identifier_value),'') IS NOT NULL
       )
    ) THEN RAISE EXCEPTION 'Setiap unit wajib memiliki SERIAL_NUMBER.'; END IF;

    PERFORM public.lock_inventory_warehouse(p_source_warehouse_id);
    SELECT CASE p_inventory_status
      WHEN 'available' THEN available_quantity WHEN 'reserved' THEN reserved_quantity
      WHEN 'quarantine' THEN quarantine_quantity WHEN 'damaged' THEN damaged_quantity WHEN 'repair' THEN repair_quantity
    END INTO v_source_qty
    FROM public.inventory_balances
    WHERE product_variant_id=p_product_variant_id AND warehouse_id=p_source_warehouse_id
    FOR UPDATE;
    IF NOT FOUND OR v_source_qty < p_quantity THEN RAISE EXCEPTION 'Saldo status stok gudang asal tidak mencukupi.'; END IF;

    v_group_id:=pg_catalog.gen_random_uuid();
    v_reference:='TRF-'||upper(left(replace(v_group_id::text,'-',''),12));
    INSERT INTO public.inventory_movements(
      movement_group_id,product_variant_id,product_id,warehouse_id,product_unit_id,movement_type,status,
      quantity_delta,inventory_status,source_reference_type,source_reference_id,source_reference_number,notes,created_by
    ) VALUES
      (v_group_id,p_product_variant_id,v_product_id,p_source_warehouse_id,NULL,'transfer_out','draft',-p_quantity,p_inventory_status,'stock_transfer',v_group_id,v_reference,p_notes,v_user_id),
      (v_group_id,p_product_variant_id,v_product_id,p_destination_warehouse_id,NULL,'transfer_in','draft',p_quantity,p_inventory_status,'stock_transfer',v_group_id,v_reference,p_notes,v_user_id);
    INSERT INTO public.inventory_transfer_units(movement_group_id,product_unit_id)
    SELECT v_group_id,x FROM unnest(v_ids) x;
    RETURN ARRAY[v_group_id];
END;
$function$;
CREATE OR REPLACE FUNCTION public.post_inventory_transfer_unlocked(p_movement_group_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_user_id UUID;
    v_out RECORD;
    v_in RECORD;

    v_tracking_type VARCHAR(30);
    v_product_id UUID;
    v_unit_status VARCHAR(30);

    v_source RECORD;
    v_destination RECORD;

    v_quantity NUMERIC(18,3);

    v_source_qty_after NUMERIC(18,3);
    v_source_value_after NUMERIC(20,4);
    v_source_avg_after NUMERIC(20,6);
    v_source_value_delta NUMERIC(20,4);

    v_destination_qty_after NUMERIC(18,3);
    v_destination_value_after NUMERIC(20,4);
    v_destination_avg_after NUMERIC(20,6);
    v_destination_value_delta NUMERIC(20,4);

    v_unit_cost NUMERIC(20,6);
    v_transfer_value NUMERIC(20,4);

    v_count INTEGER;
    v_source_status_quantity NUMERIC(18,3);
BEGIN

    -- ========================================================
    -- 1. AUTHENTICATION AND PERMISSION
    -- ========================================================

    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF NOT public.has_permission('inventory.transfer') THEN
        RAISE EXCEPTION
            'User tidak memiliki permission inventory.transfer.';
    END IF;


    -- ========================================================
    -- 2. LOCK MOVEMENTS IN DETERMINISTIC ORDER
    -- ========================================================

    PERFORM id
    FROM public.inventory_movements
    WHERE movement_group_id = p_movement_group_id
    ORDER BY id
    FOR UPDATE;

    SELECT COUNT(*)
    INTO v_count
    FROM public.inventory_movements
    WHERE movement_group_id = p_movement_group_id;

    IF v_count <> 2 THEN
        RAISE EXCEPTION
            'Transfer group harus memiliki tepat dua movement.';
    END IF;

    SELECT *
    INTO v_out
    FROM public.inventory_movements
    WHERE movement_group_id = p_movement_group_id
      AND movement_type = 'transfer_out';

    SELECT *
    INTO v_in
    FROM public.inventory_movements
    WHERE movement_group_id = p_movement_group_id
      AND movement_type = 'transfer_in';

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Pasangan transfer_in tidak ditemukan.';
    END IF;

    IF v_out.id IS NULL OR v_in.id IS NULL THEN
        RAISE EXCEPTION
            'Pasangan transfer_out dan transfer_in tidak lengkap.';
    END IF;

    IF v_out.status <> 'draft' OR v_in.status <> 'draft' THEN
        RAISE EXCEPTION
            'Kedua movement harus berstatus draft.';
    END IF;

    IF v_out.reversal_of_id IS NOT NULL
       OR v_in.reversal_of_id IS NOT NULL THEN
        RAISE EXCEPTION
            'Reversal tidak boleh diproses melalui fungsi transfer normal.';
    END IF;


    -- ========================================================
    -- 3. VALIDATE TRANSFER PAIR
    -- ========================================================

    IF v_out.product_variant_id IS DISTINCT FROM v_in.product_variant_id THEN
        RAISE EXCEPTION
            'Product variant transfer tidak konsisten.';
    END IF;

    IF v_out.warehouse_id = v_in.warehouse_id THEN
        RAISE EXCEPTION
            'Gudang sumber dan tujuan tidak boleh sama.';
    END IF;

    IF v_out.quantity_delta >= 0 OR v_in.quantity_delta <= 0 THEN
        RAISE EXCEPTION
            'Arah quantity transfer tidak valid.';
    END IF;

    IF ABS(v_out.quantity_delta) <> v_in.quantity_delta THEN
        RAISE EXCEPTION
            'Quantity transfer_out dan transfer_in harus sama.';
    END IF;

    IF v_out.inventory_status <> v_in.inventory_status THEN
        RAISE EXCEPTION
            'Inventory status transfer harus sama.';
    END IF;

    IF v_out.product_unit_id IS DISTINCT FROM v_in.product_unit_id THEN
        RAISE EXCEPTION
            'Product unit transfer tidak konsisten.';
    END IF;

    IF v_out.inventory_status NOT IN (
        'available',
        'reserved',
        'quarantine',
        'damaged',
        'repair'
    ) THEN
        RAISE EXCEPTION
            'Inventory status transfer tidak valid.';
    END IF;


    -- ========================================================
    -- 4. VALIDATE PRODUCT TRACKING
    -- ========================================================

    SELECT pv.product_id, p.tracking_type
    INTO v_product_id, v_tracking_type
    FROM public.product_variants pv
    JOIN public.products p
      ON p.id = pv.product_id
    WHERE pv.id = v_out.product_variant_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Product variant tidak ditemukan.';
    END IF;

    IF (v_out.product_id IS NOT NULL AND v_out.product_id IS DISTINCT FROM v_product_id)
       OR (v_in.product_id IS NOT NULL AND v_in.product_id IS DISTINCT FROM v_product_id) THEN
        RAISE EXCEPTION 'Product ID transfer tidak sesuai dengan parent Product Variant.';
    END IF;

    IF v_tracking_type = 'quantity' THEN
        IF v_out.product_unit_id IS NOT NULL THEN
            RAISE EXCEPTION
                'Produk quantity tidak boleh memiliki product_unit_id.';
        END IF;

    ELSIF v_tracking_type IN ('imei', 'serial') THEN
        IF EXISTS (
            SELECT 1 FROM public.inventory_transfer_units
            WHERE movement_group_id = p_movement_group_id
        ) THEN
            IF v_out.product_unit_id IS NOT NULL
               OR v_in.product_unit_id IS NOT NULL
               OR v_out.quantity_delta <> -v_in.quantity_delta
               OR ABS(v_out.quantity_delta) <> (
                    SELECT COUNT(*)::numeric
                    FROM public.inventory_transfer_units
                    WHERE movement_group_id = p_movement_group_id
               )
               OR v_out.quantity_delta <> -TRUNC(v_out.quantity_delta) THEN
                RAISE EXCEPTION 'Jumlah identitas unit tidak sama dengan quantity transfer.';
            END IF;

            PERFORM u.id
            FROM public.inventory_transfer_units tu
            JOIN public.product_units u ON u.id = tu.product_unit_id
            WHERE tu.movement_group_id = p_movement_group_id
              AND u.product_variant_id = v_out.product_variant_id
              AND u.warehouse_id = v_out.warehouse_id
              AND u.unit_status = v_out.inventory_status
            ORDER BY u.id
            FOR UPDATE OF u;

            IF (
                SELECT COUNT(*)
                FROM public.inventory_transfer_units tu
                JOIN public.product_units u ON u.id = tu.product_unit_id
                WHERE tu.movement_group_id = p_movement_group_id
                  AND u.product_variant_id = v_out.product_variant_id
                  AND u.warehouse_id = v_out.warehouse_id
                  AND u.unit_status = v_out.inventory_status
            ) <> ABS(v_out.quantity_delta)::integer THEN
                RAISE EXCEPTION 'Salah satu unit tidak berada di gudang asal atau status stok tidak sesuai.';
            END IF;

            IF v_tracking_type = 'imei' AND EXISTS (
                SELECT 1
                FROM public.inventory_transfer_units tu
                WHERE tu.movement_group_id = p_movement_group_id
                  AND NOT EXISTS (
                    SELECT 1 FROM public.product_unit_identifiers pui
                    WHERE pui.product_unit_id = tu.product_unit_id
                      AND pui.identifier_type = 'IMEI_1'
                      AND NULLIF(btrim(pui.identifier_value), '') IS NOT NULL
                  )
            ) THEN
                RAISE EXCEPTION 'Setiap unit IMEI wajib memiliki IMEI_1.';
            ELSIF v_tracking_type = 'serial' AND EXISTS (
                SELECT 1
                FROM public.inventory_transfer_units tu
                WHERE tu.movement_group_id = p_movement_group_id
                  AND NOT EXISTS (
                    SELECT 1 FROM public.product_unit_identifiers pui
                    WHERE pui.product_unit_id = tu.product_unit_id
                      AND pui.identifier_type = 'SERIAL_NUMBER'
                      AND NULLIF(btrim(pui.identifier_value), '') IS NOT NULL
                  )
            ) THEN
                RAISE EXCEPTION 'Setiap unit serial wajib memiliki SERIAL_NUMBER.';
            END IF;
        ELSIF v_tracking_type = 'imei' THEN
            IF v_out.product_unit_id IS NULL THEN
                IF v_out.quantity_delta <> TRUNC(v_out.quantity_delta) THEN
                    RAISE EXCEPTION 'Aggregate IMEI transfer harus menggunakan kuantitas bilangan bulat.';
                END IF;
            ELSE
                IF v_out.quantity_delta <> -1 OR v_in.quantity_delta <> 1 THEN
                    RAISE EXCEPTION 'Unit IMEI individual harus ditransfer satu unit.';
                END IF;
                SELECT unit_status INTO v_unit_status
                FROM public.product_units
                WHERE id = v_out.product_unit_id
                  AND product_variant_id = v_out.product_variant_id
                  AND warehouse_id = v_out.warehouse_id
                FOR UPDATE;
                IF NOT FOUND OR v_unit_status IS DISTINCT FROM v_out.inventory_status THEN
                    RAISE EXCEPTION 'IMEI unit tidak ditemukan di gudang sumber atau statusnya tidak sesuai.';
                END IF;
                IF NOT EXISTS (
                    SELECT 1 FROM public.product_unit_identifiers
                    WHERE product_unit_id = v_out.product_unit_id AND identifier_type = 'IMEI_1'
                ) THEN
                    RAISE EXCEPTION 'IMEI_1 wajib tersedia untuk unit individual.';
                END IF;
            END IF;
        ELSE
            IF v_out.product_unit_id IS NULL OR v_out.quantity_delta <> -1 OR v_in.quantity_delta <> 1 THEN
                RAISE EXCEPTION 'Produk serial harus ditransfer satu unit individual atau melalui batch identitas.';
            END IF;
            SELECT unit_status INTO v_unit_status
            FROM public.product_units
            WHERE id = v_out.product_unit_id
              AND product_variant_id = v_out.product_variant_id
              AND warehouse_id = v_out.warehouse_id
            FOR UPDATE;
            IF NOT FOUND OR v_unit_status IS DISTINCT FROM v_out.inventory_status THEN
                RAISE EXCEPTION 'Serial unit tidak ditemukan di gudang sumber atau statusnya tidak sesuai.';
            END IF;
            IF NOT EXISTS (
                SELECT 1 FROM public.product_unit_identifiers
                WHERE product_unit_id = v_out.product_unit_id AND identifier_type = 'SERIAL_NUMBER'
            ) THEN
                RAISE EXCEPTION 'SERIAL_NUMBER wajib tersedia.';
            END IF;
        END IF;

    ELSE
        RAISE EXCEPTION 'Tracking type produk tidak dikenal.';
    END IF;


    -- ========================================================
    -- 5. ENSURE BALANCE ROWS EXIST
    -- ========================================================

    INSERT INTO public.inventory_balances (
        product_variant_id,
        product_id,
        warehouse_id
    )
    VALUES
        (v_out.product_variant_id, v_product_id, v_out.warehouse_id),
        (v_in.product_variant_id, v_product_id, v_in.warehouse_id)
    ON CONFLICT (product_variant_id, warehouse_id) WHERE product_variant_id IS NOT NULL
    DO NOTHING;


    -- ========================================================
    -- 6. LOCK BALANCES IN DETERMINISTIC ORDER
    -- ========================================================

    PERFORM id
    FROM public.inventory_balances
    WHERE product_variant_id = v_out.product_variant_id
      AND warehouse_id IN (
          v_out.warehouse_id,
          v_in.warehouse_id
      )
    ORDER BY warehouse_id, id
    FOR UPDATE;

    SELECT *
    INTO v_source
    FROM public.inventory_balances
    WHERE product_variant_id = v_out.product_variant_id
      AND warehouse_id = v_out.warehouse_id;

    SELECT *
    INTO v_destination
    FROM public.inventory_balances
    WHERE product_variant_id = v_in.product_variant_id
      AND warehouse_id = v_in.warehouse_id;


    -- ========================================================
    -- 7. VALIDATE SOURCE STOCK
    -- ========================================================

    v_quantity := ABS(v_out.quantity_delta);

    IF v_source.on_hand_quantity < v_quantity THEN
        RAISE EXCEPTION
            'Stok gudang sumber tidak mencukupi.';
    END IF;

    CASE v_out.inventory_status
        WHEN 'available' THEN
            v_source_status_quantity := v_source.available_quantity;
        WHEN 'reserved' THEN
            v_source_status_quantity := v_source.reserved_quantity;
        WHEN 'quarantine' THEN
            v_source_status_quantity := v_source.quarantine_quantity;
        WHEN 'damaged' THEN
            v_source_status_quantity := v_source.damaged_quantity;
        WHEN 'repair' THEN
            v_source_status_quantity := v_source.repair_quantity;
        ELSE
            RAISE EXCEPTION
                'Status inventory tidak valid: %',
                v_out.inventory_status;
    END CASE;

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


    -- ========================================================
    -- 8. CALCULATE SOURCE VALUATION
    -- ========================================================

    v_unit_cost := v_source.average_unit_cost;

    v_transfer_value := ROUND(
        v_quantity * v_unit_cost,
        4
    );

    v_source_qty_after :=
        v_source.on_hand_quantity - v_quantity;

    v_source_value_delta := -v_transfer_value;

    v_source_value_after :=
        v_source.inventory_value + v_source_value_delta;

    IF v_source_qty_after = 0 THEN

        IF ABS(v_source_value_after) > 0.0001 THEN
            RAISE EXCEPTION
                'Nilai sumber tidak nol ketika kuantitas menjadi nol.';
        END IF;

        v_source_value_after := 0;
        v_source_avg_after := 0;

    ELSE

        IF v_source_value_after < 0 THEN
            RAISE EXCEPTION
                'Nilai persediaan sumber menjadi negatif.';
        END IF;

        v_source_avg_after := ROUND(
            v_source_value_after / v_source_qty_after,
            6
        );

    END IF;


    -- ========================================================
    -- 9. CALCULATE DESTINATION VALUATION
    -- ========================================================

    v_destination_qty_after :=
        v_destination.on_hand_quantity + v_quantity;

    v_destination_value_delta := v_transfer_value;

    v_destination_value_after :=
        v_destination.inventory_value + v_transfer_value;

    v_destination_avg_after := ROUND(
        v_destination_value_after / v_destination_qty_after,
        6
    );


    -- ========================================================
    -- 10. UPDATE SOURCE BALANCE
    -- ========================================================

    UPDATE public.inventory_balances
    SET
        available_quantity =
            available_quantity
            + CASE WHEN v_out.inventory_status = 'available'
                   THEN -v_quantity ELSE 0 END,

        reserved_quantity =
            reserved_quantity
            + CASE WHEN v_out.inventory_status = 'reserved'
                   THEN -v_quantity ELSE 0 END,

        quarantine_quantity =
            quarantine_quantity
            + CASE WHEN v_out.inventory_status = 'quarantine'
                   THEN -v_quantity ELSE 0 END,

        damaged_quantity =
            damaged_quantity
            + CASE WHEN v_out.inventory_status = 'damaged'
                   THEN -v_quantity ELSE 0 END,

        repair_quantity =
            repair_quantity
            + CASE WHEN v_out.inventory_status = 'repair'
                   THEN -v_quantity ELSE 0 END,

        on_hand_quantity = v_source_qty_after,
        inventory_value = v_source_value_after,
        average_unit_cost = v_source_avg_after,
        updated_at = NOW()

    WHERE id = v_source.id;


    -- ========================================================
    -- 11. UPDATE DESTINATION BALANCE
    -- ========================================================

    UPDATE public.inventory_balances
    SET
        available_quantity =
            available_quantity
            + CASE WHEN v_in.inventory_status = 'available'
                   THEN v_quantity ELSE 0 END,

        reserved_quantity =
            reserved_quantity
            + CASE WHEN v_in.inventory_status = 'reserved'
                   THEN v_quantity ELSE 0 END,

        quarantine_quantity =
            quarantine_quantity
            + CASE WHEN v_in.inventory_status = 'quarantine'
                   THEN v_quantity ELSE 0 END,

        damaged_quantity =
            damaged_quantity
            + CASE WHEN v_in.inventory_status = 'damaged'
                   THEN v_quantity ELSE 0 END,

        repair_quantity =
            repair_quantity
            + CASE WHEN v_in.inventory_status = 'repair'
                   THEN v_quantity ELSE 0 END,

        on_hand_quantity = v_destination_qty_after,
        inventory_value = v_destination_value_after,
        average_unit_cost = v_destination_avg_after,
        updated_at = NOW()

    WHERE id = v_destination.id;


    -- ========================================================
    -- 12. UPDATE SERIALIZED UNIT WAREHOUSE
    -- ========================================================

    IF v_tracking_type IN ('imei', 'serial') THEN
        IF EXISTS (
            SELECT 1 FROM public.inventory_transfer_units
            WHERE movement_group_id = p_movement_group_id
        ) THEN
            UPDATE public.product_units u
            SET warehouse_id = v_in.warehouse_id
            FROM public.inventory_transfer_units tu
            WHERE tu.movement_group_id = p_movement_group_id
              AND u.id = tu.product_unit_id;
        ELSIF v_out.product_unit_id IS NOT NULL THEN
            UPDATE public.product_units
            SET warehouse_id = v_in.warehouse_id
            WHERE id = v_out.product_unit_id;
        END IF;
    END IF;


    -- ========================================================
    -- 13. POST BOTH MOVEMENTS
    -- ========================================================

    UPDATE public.inventory_movements
    SET
        product_id = v_product_id,
        status = 'posted',
        posted_by = v_user_id,
        posted_at = NOW()
    WHERE id IN (v_out.id, v_in.id);


    -- ========================================================
    -- 14. CREATE SOURCE VALUATION LOG
    -- ========================================================

    INSERT INTO public.inventory_valuation_logs (
        inventory_movement_id,
        product_variant_id,
        product_id,
        warehouse_id,
        transaction_type,
        quantity_before,
        quantity_after,
        quantity_delta,
        value_before,
        value_after,
        inventory_value_delta,
        average_cost_before,
        average_cost_after,
        created_by
    )
    VALUES (
        v_out.id,
        v_out.product_variant_id,
        v_product_id,
        v_out.warehouse_id,
        'transfer_out',
        v_source.on_hand_quantity,
        v_source_qty_after,
        v_out.quantity_delta,
        v_source.inventory_value,
        v_source_value_after,
        v_source_value_delta,
        v_source.average_unit_cost,
        v_source_avg_after,
        v_user_id
    );


    -- ========================================================
    -- 15. CREATE DESTINATION VALUATION LOG
    -- ========================================================

    INSERT INTO public.inventory_valuation_logs (
        inventory_movement_id,
        product_variant_id,
        product_id,
        warehouse_id,
        transaction_type,
        quantity_before,
        quantity_after,
        quantity_delta,
        value_before,
        value_after,
        inventory_value_delta,
        average_cost_before,
        average_cost_after,
        created_by
    )
    VALUES (
        v_in.id,
        v_in.product_variant_id,
        v_product_id,
        v_in.warehouse_id,
        'transfer_in',
        v_destination.on_hand_quantity,
        v_destination_qty_after,
        v_in.quantity_delta,
        v_destination.inventory_value,
        v_destination_value_after,
        v_destination_value_delta,
        v_destination.average_unit_cost,
        v_destination_avg_after,
        v_user_id
    );

    RETURN p_movement_group_id;

END;
$function$

