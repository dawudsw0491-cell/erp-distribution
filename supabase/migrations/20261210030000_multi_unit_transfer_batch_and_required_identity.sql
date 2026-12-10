CREATE OR REPLACE FUNCTION public.create_inventory_transfer_batch(
    p_product_variant_id uuid,
    p_source_warehouse_id uuid,
    p_destination_warehouse_id uuid,
    p_quantity numeric,
    p_inventory_status character varying,
    p_product_unit_ids uuid[] DEFAULT ARRAY[]::uuid[],
    p_notes text DEFAULT NULL
)
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_tracking_type varchar(30);
    v_product_type varchar(30);
    v_unit_ids uuid[] := COALESCE(p_product_unit_ids, ARRAY[]::uuid[]);
    v_group_ids uuid[] := ARRAY[]::uuid[];
    v_unit_id uuid;
    v_group_id uuid;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
    END IF;

    IF NOT public.has_permission('inventory.transfer') THEN
        RAISE EXCEPTION 'User tidak memiliki permission inventory.transfer.' USING ERRCODE = '42501';
    END IF;

    SELECT p.tracking_type, p.product_type
      INTO v_tracking_type, v_product_type
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.id = p_product_variant_id
      AND pv.is_active = true
      AND p.is_active = true;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Produk atau variant tidak ditemukan atau tidak aktif.';
    END IF;

    IF lower(COALESCE(v_product_type, '')) = 'service'
       OR lower(COALESCE(v_tracking_type, '')) IN ('none', 'service') THEN
        RAISE EXCEPTION 'Produk service tidak memiliki stok dan tidak dapat ditransfer.';
    END IF;

    IF v_tracking_type IN ('imei', 'serial') THEN
        IF p_quantity IS NULL
           OR p_quantity <> trunc(p_quantity)
           OR p_quantity <> cardinality(v_unit_ids)
           OR cardinality(v_unit_ids) < 1 THEN
            RAISE EXCEPTION 'Jumlah unit IMEI/SN yang dipilih harus sama dengan quantity transfer.';
        END IF;

        IF array_position(v_unit_ids, NULL) IS NOT NULL
           OR cardinality(v_unit_ids) <> (
               SELECT count(DISTINCT unit_id)::integer
               FROM unnest(v_unit_ids) AS unit_id
           ) THEN
            RAISE EXCEPTION 'Daftar unit tidak valid atau mengandung duplikasi.';
        END IF;

        FOREACH v_unit_id IN ARRAY v_unit_ids LOOP
            v_group_id := public.create_inventory_transfer(
                p_product_variant_id,
                p_source_warehouse_id,
                p_destination_warehouse_id,
                1,
                p_inventory_status,
                v_unit_id,
                p_notes
            );
            v_group_ids := array_append(v_group_ids, v_group_id);
        END LOOP;

        RETURN v_group_ids;
    ELSIF v_tracking_type = 'quantity' THEN
        IF cardinality(v_unit_ids) <> 0 THEN
            RAISE EXCEPTION 'Produk quantity tidak boleh memilih unit individual.';
        END IF;

        v_group_id := public.create_inventory_transfer(
            p_product_variant_id,
            p_source_warehouse_id,
            p_destination_warehouse_id,
            p_quantity,
            p_inventory_status,
            NULL,
            p_notes
        );
        RETURN ARRAY[v_group_id];
    END IF;

    RAISE EXCEPTION 'Tracking type produk tidak dikenal: %.', v_tracking_type;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_inventory_transfer_batch(uuid, uuid, uuid, numeric, character varying, uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_inventory_transfer_batch(uuid, uuid, uuid, numeric, character varying, uuid[], text) TO authenticated;

-- Serialized products may only be transferred through the batch RPC, which requires
-- one selected identity for every unit. The single-unit function remains available
-- only to the batch function owner and trusted server-side database roles.
REVOKE ALL ON FUNCTION public.create_inventory_transfer(uuid, uuid, uuid, numeric, character varying, uuid, text) FROM PUBLIC, anon, authenticated;
