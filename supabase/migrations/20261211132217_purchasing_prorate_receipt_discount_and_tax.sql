-- Make PO prices authoritative at receipt time and prorate line discount/tax
-- across partial receipts. The final receipt receives the remaining rounded amount.
CREATE OR REPLACE FUNCTION public.create_goods_receipt(p_purchase_order_id uuid, p_receipt_date date, p_notes text, p_items jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid;
    v_po record;

    v_item jsonb;
    v_unit jsonb;
    v_identifier jsonb;

    v_receipt_id uuid;
    v_receipt_number varchar;

    v_po_item record;
    v_receipt_item_id uuid;
    v_receipt_unit_id uuid;

    v_quantity numeric;
    v_unit_cost numeric;
    v_discount numeric;
    v_tax numeric;
    v_inventory_status varchar;
    v_tracking_type varchar;

    v_units jsonb;
    v_identifiers jsonb;

    v_unit_code varchar;
    v_identifier_type varchar;
    v_identifier_value varchar;
    v_normalized_value varchar;

    v_item_index integer := 0;
    v_unit_index integer;
    v_expected_units integer;

    v_imei1_count integer;
    v_serial_count integer;
    v_imei2_count integer;
    v_item_draft_quantity numeric;
    v_allocated_discount numeric;
    v_allocated_tax numeric;
    v_duplicate_count integer;
BEGIN
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF NOT public.has_permission('purchasing.create') THEN
        RAISE EXCEPTION 'Permission denied: purchasing.create';
    END IF;

    IF p_purchase_order_id IS NULL THEN
        RAISE EXCEPTION 'Purchase Order wajib dipilih';
    END IF;

    IF p_receipt_date IS NULL THEN
        RAISE EXCEPTION 'Tanggal penerimaan wajib diisi';
    END IF;

    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Minimal satu item penerimaan harus diisi';
    END IF;

    -- Lock Purchase Order.
    SELECT
        po.id,
        po.po_number,
        po.supplier_id,
        po.warehouse_id,
        po.status
    INTO v_po
    FROM public.purchase_orders po
    WHERE po.id = p_purchase_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Purchase Order tidak ditemukan';
    END IF;

    IF v_po.status NOT IN ('approved', 'partially_received') THEN
        RAISE EXCEPTION
            'Goods Receipt hanya dapat dibuat untuk PO approved atau partially_received';
    END IF;

    -- Generate nomor Goods Receipt.
    v_receipt_number :=
        'GR-' ||
        to_char(clock_timestamp(), 'YYYYMMDD') ||
        '-' ||
        upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

    INSERT INTO public.goods_receipts (
        receipt_number,
        purchase_order_id,
        supplier_id,
        warehouse_id,
        receipt_date,
        status,
        notes,
        created_by
    )
    VALUES (
        v_receipt_number,
        p_purchase_order_id,
        v_po.supplier_id,
        v_po.warehouse_id,
        p_receipt_date,
        'draft',
        p_notes,
        v_user_id
    )
    RETURNING id INTO v_receipt_id;

    -- Process setiap item penerimaan.
    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(p_items)
    LOOP
        v_item_index := v_item_index + 1;

        IF jsonb_typeof(v_item) IS DISTINCT FROM 'object' THEN
            RAISE EXCEPTION 'Format item penerimaan tidak valid';
        END IF;

        IF nullif(v_item->>'purchase_order_item_id', '') IS NULL THEN
            RAISE EXCEPTION 'purchase_order_item_id wajib diisi';
        END IF;

        IF COALESCE(v_item->>'quantity_received', '') !~ '^[0-9]+([.][0-9]+)?$' THEN
            RAISE EXCEPTION 'Format jumlah penerimaan tidak valid';
        END IF;

        v_quantity := (v_item->>'quantity_received')::numeric;

        v_inventory_status := COALESCE(
            nullif(v_item->>'inventory_status', ''),
            'available'
        );

        IF v_quantity <= 0 THEN
            RAISE EXCEPTION 'Kuantitas penerimaan harus lebih dari nol';
        END IF;

        IF v_unit_cost < 0 OR v_discount < 0 OR v_tax < 0 THEN
            RAISE EXCEPTION 'Nilai biaya dan pajak tidak boleh negatif';
        END IF;

        IF v_discount > (v_quantity * v_unit_cost) + v_tax THEN
            RAISE EXCEPTION
                'Discount tidak boleh melebihi nilai bruto ditambah pajak';
        END IF;

        IF v_inventory_status NOT IN (
            'available',
            'reserved',
            'quarantine',
            'damaged',
            'repair'
        ) THEN
            RAISE EXCEPTION 'Inventory status tidak valid: %',
                v_inventory_status;
        END IF;

        -- Pastikan item berasal dari PO yang sedang diproses.
        SELECT
            poi.id,
            poi.quantity,
            poi.received_quantity,
            poi.unit_cost,
            poi.discount_amount,
            poi.tax_amount,
            poi.product_id,
            pv.id AS product_variant_id,
            pv.product_id AS variant_parent_product_id,
            p.tracking_type
        INTO v_po_item
        FROM public.purchase_order_items poi
        JOIN public.product_variants pv
            ON pv.id = poi.product_variant_id
        JOIN public.products p
            ON p.id = pv.product_id
        WHERE poi.id = (v_item->>'purchase_order_item_id')::uuid
          AND poi.purchase_order_id = p_purchase_order_id
        FOR UPDATE OF poi;

        IF NOT FOUND THEN
            RAISE EXCEPTION
                'Item tidak ditemukan dalam Purchase Order';
        END IF;

        IF EXISTS (
            SELECT 1
            FROM public.goods_receipt_items existing_item
            WHERE existing_item.goods_receipt_id = v_receipt_id
              AND existing_item.purchase_order_item_id = v_po_item.id
        ) THEN
            RAISE EXCEPTION 'Satu item Pesanan Pembelian hanya boleh dicatat satu kali dalam satu Penerimaan Barang.';
        END IF;

        IF v_po_item.product_id IS DISTINCT FROM v_po_item.variant_parent_product_id THEN
            RAISE EXCEPTION
                'Product pada PO item tidak sesuai dengan parent Product Variant.';
        END IF;

        v_tracking_type := v_po_item.tracking_type;

        IF v_tracking_type NOT IN ('quantity', 'imei', 'serial') THEN
            RAISE EXCEPTION 'Tracking type tidak didukung: %',
                v_tracking_type;
        END IF;

        -- Cegah kuantitas melebihi PO, termasuk draft penerimaan lain.
        SELECT COALESCE(SUM(gri.quantity_received), 0)
        INTO v_item_draft_quantity
        FROM public.goods_receipt_items gri
        JOIN public.goods_receipts gr
            ON gr.id = gri.goods_receipt_id
        WHERE gri.purchase_order_item_id = v_po_item.id
          AND gr.status = 'draft';

        IF v_po_item.received_quantity
           + v_item_draft_quantity
           + v_quantity > v_po_item.quantity THEN
            RAISE EXCEPTION
                'Kuantitas penerimaan melebihi sisa PO untuk item %',
                v_po_item.id;
        END IF;

        IF v_po_item.quantity <= 0 THEN
            RAISE EXCEPTION 'Jumlah Pesanan Pembelian tidak valid.';
        END IF;

        SELECT
            COALESCE(SUM(gri.discount_amount), 0),
            COALESCE(SUM(gri.tax_amount), 0)
        INTO v_allocated_discount, v_allocated_tax
        FROM public.goods_receipt_items gri
        JOIN public.goods_receipts gr
            ON gr.id = gri.goods_receipt_id
        WHERE gri.purchase_order_item_id = v_po_item.id
          AND gr.status IN ('draft', 'posted');

        v_unit_cost := COALESCE(v_po_item.unit_cost, 0);

        IF v_po_item.received_quantity
           + v_item_draft_quantity
           + v_quantity >= v_po_item.quantity THEN
            v_discount := GREATEST(
                COALESCE(v_po_item.discount_amount, 0) - v_allocated_discount,
                0
            );
            v_tax := GREATEST(
                COALESCE(v_po_item.tax_amount, 0) - v_allocated_tax,
                0
            );
        ELSE
            v_discount := LEAST(
                GREATEST(COALESCE(v_po_item.discount_amount, 0) - v_allocated_discount, 0),
                ROUND(COALESCE(v_po_item.discount_amount, 0) * v_quantity / v_po_item.quantity, 2)
            );
            v_tax := LEAST(
                GREATEST(COALESCE(v_po_item.tax_amount, 0) - v_allocated_tax, 0),
                ROUND(COALESCE(v_po_item.tax_amount, 0) * v_quantity / v_po_item.quantity, 2)
            );
        END IF;

        v_units := COALESCE(v_item->'units', '[]'::jsonb);

        IF jsonb_typeof(v_units) IS DISTINCT FROM 'array' THEN
            RAISE EXCEPTION 'Format units harus berupa array';
        END IF;

        IF v_tracking_type IN ('imei', 'serial') THEN
            IF v_quantity <> trunc(v_quantity)
               OR v_quantity > 2147483647 THEN
                RAISE EXCEPTION
                    'Produk IMEI/Serial harus menggunakan kuantitas bilangan bulat';
            END IF;

            v_expected_units := v_quantity::integer;

            IF v_tracking_type = 'serial'
               AND jsonb_array_length(v_units) <> v_expected_units THEN
                RAISE EXCEPTION 'Jumlah unit Serial harus sama dengan quantity_received';
            END IF;
            IF v_tracking_type = 'imei'
               AND jsonb_array_length(v_units) > v_expected_units THEN
                RAISE EXCEPTION 'Jumlah unit ber-IMEI tidak boleh melebihi quantity_received';
            END IF;
        ELSE
            IF jsonb_array_length(v_units) > 0 THEN
                RAISE EXCEPTION
                    'Produk quantity tidak boleh memiliki data unit individual';
            END IF;
        END IF;

        -- Simpan item Goods Receipt.
        INSERT INTO public.goods_receipt_items (
            goods_receipt_id,
            purchase_order_item_id,
            quantity_received,
            unit_cost,
            discount_amount,
            tax_amount,
            line_total,
            inventory_status,
            notes
        )
        VALUES (
            v_receipt_id,
            v_po_item.id,
            v_quantity,
            v_unit_cost,
            v_discount,
            v_tax,
            (v_quantity * v_unit_cost) - v_discount + v_tax,
            v_inventory_status,
            v_item->>'notes'
        )
        RETURNING id INTO v_receipt_item_id;

        -- Produk IMEI dan Serial: simpan setiap unit secara individual.
        IF v_tracking_type IN ('imei', 'serial') THEN
            v_unit_index := 0;

            FOR v_unit IN
                SELECT value
                FROM jsonb_array_elements(v_units)
            LOOP
                v_unit_index := v_unit_index + 1;

                IF jsonb_typeof(v_unit) IS DISTINCT FROM 'object' THEN
                    RAISE EXCEPTION 'Format unit tidak valid';
                END IF;

                v_unit_code := COALESCE(
                    nullif(trim(v_unit->>'unit_code'), ''),
                    v_receipt_number || '-' ||
                    v_item_index::text || '-' ||
                    v_unit_index::text
                );

                IF length(v_unit_code) > 100 THEN
                    RAISE EXCEPTION 'Unit code melebihi 100 karakter';
                END IF;

                INSERT INTO public.goods_receipt_units (
                    goods_receipt_item_id,
                    unit_code
                )
                VALUES (
                    v_receipt_item_id,
                    v_unit_code
                )
                RETURNING id INTO v_receipt_unit_id;

                v_identifiers := COALESCE(
                    v_unit->'identifiers',
                    '[]'::jsonb
                );

                IF jsonb_typeof(v_identifiers) IS DISTINCT FROM 'array' THEN
                    RAISE EXCEPTION 'Format identifiers harus berupa array';
                END IF;

                -- Validasi identifier wajib dan jumlahnya.
                SELECT
                    COUNT(*) FILTER (
                        WHERE value->>'identifier_type' = 'IMEI_1'
                    ),
                    COUNT(*) FILTER (
                        WHERE value->>'identifier_type' = 'IMEI_2'
                    ),
                    COUNT(*) FILTER (
                        WHERE value->>'identifier_type' = 'SERIAL_NUMBER'
                    )
                INTO
                    v_imei1_count,
                    v_imei2_count,
                    v_serial_count
                FROM jsonb_array_elements(v_identifiers);

                IF v_tracking_type = 'imei' THEN
                    IF v_imei1_count <> 1 THEN
                        RAISE EXCEPTION
                            'Setiap unit IMEI wajib memiliki tepat satu IMEI_1';
                    END IF;

                    IF v_imei2_count > 1 OR v_serial_count > 0 THEN
                        RAISE EXCEPTION
                            'Identifier tambahan untuk produk IMEI tidak valid';
                    END IF;
                END IF;

                IF v_tracking_type = 'serial' THEN
                    IF v_serial_count <> 1 THEN
                        RAISE EXCEPTION
                            'Setiap unit Serial wajib memiliki tepat satu SERIAL_NUMBER';
                    END IF;

                    IF v_imei1_count > 0 OR v_imei2_count > 0 THEN
                        RAISE EXCEPTION
                            'Identifier IMEI tidak boleh digunakan pada produk Serial';
                    END IF;
                END IF;

                -- Simpan seluruh identifier.
                FOR v_identifier IN
                    SELECT value
                    FROM jsonb_array_elements(v_identifiers)
                LOOP
                    IF jsonb_typeof(v_identifier) IS DISTINCT FROM 'object' THEN
                        RAISE EXCEPTION 'Format identifier tidak valid';
                    END IF;

                    v_identifier_type :=
                        v_identifier->>'identifier_type';

                    v_identifier_value :=
                        trim(COALESCE(
                            v_identifier->>'identifier_value',
                            ''
                        ));

                    IF v_identifier_type NOT IN (
                        'IMEI_1',
                        'IMEI_2',
                        'SERIAL_NUMBER'
                    ) THEN
                        RAISE EXCEPTION 'Jenis identifier tidak valid';
                    END IF;

                    IF v_identifier_value = '' THEN
                        RAISE EXCEPTION 'Nilai identifier wajib diisi';
                    END IF;

                    IF v_identifier_type IN ('IMEI_1', 'IMEI_2') THEN
                        IF v_identifier_value !~ '^[0-9]{15}$'
                           OR NOT public.is_valid_imei(v_identifier_value) THEN
                            RAISE EXCEPTION 'Format IMEI tidak valid';
                        END IF;

                        v_normalized_value := v_identifier_value;
                    ELSE
                        v_normalized_value := upper(v_identifier_value);
                    END IF;

                    INSERT INTO public.goods_receipt_unit_identifiers (
                        goods_receipt_unit_id,
                        identifier_type,
                        identifier_value,
                        normalized_value
                    )
                    VALUES (
                        v_receipt_unit_id,
                        v_identifier_type,
                        v_identifier_value,
                        v_normalized_value
                    );
                END LOOP;
            END LOOP;
        END IF;
    END LOOP;

    RETURN v_receipt_id;
END;
$function$

