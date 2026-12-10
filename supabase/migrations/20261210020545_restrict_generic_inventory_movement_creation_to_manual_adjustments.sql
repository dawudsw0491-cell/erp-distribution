CREATE OR REPLACE FUNCTION public.create_inventory_movement(
  p_product_variant_id uuid,
  p_warehouse_id uuid,
  p_movement_type character varying,
  p_quantity_delta numeric,
  p_inventory_status character varying DEFAULT 'available',
  p_product_unit_id uuid DEFAULT NULL,
  p_status_from character varying DEFAULT NULL,
  p_status_to character varying DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_movement_id uuid;
  v_tracking_type varchar(30);
  v_unit_status varchar(30);
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.has_permission('inventory.update') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF p_product_variant_id IS NULL
     OR p_warehouse_id IS NULL
     OR p_movement_type IS NULL
     OR p_quantity_delta IS NULL THEN
    RAISE EXCEPTION 'Data wajib belum lengkap';
  END IF;

  IF p_movement_type NOT IN ('adjustment', 'status_change') THEN
    RAISE EXCEPTION
      'Mutasi pembelian, penjualan, retur dan opening balance harus melalui workflow khusus.';
  END IF;

  SELECT p.tracking_type
  INTO v_tracking_type
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id
  WHERE pv.id = p_product_variant_id
    AND pv.is_active = TRUE
    AND p.is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produk atau variant tidak ditemukan atau tidak aktif.';
  END IF;

  IF p_movement_type = 'status_change' THEN
    IF p_quantity_delta <> 0
       OR p_product_unit_id IS NULL
       OR p_status_from IS NULL
       OR p_status_to IS NULL
       OR p_status_from = p_status_to
       OR p_status_from NOT IN (
         'available', 'reserved', 'quarantine', 'damaged', 'repair'
       )
       OR p_status_to NOT IN (
         'available', 'reserved', 'quarantine', 'damaged', 'repair'
       ) THEN
      RAISE EXCEPTION 'Data status change tidak valid';
    END IF;

    IF v_tracking_type NOT IN ('imei', 'serial') THEN
      RAISE EXCEPTION 'Status change hanya berlaku untuk unit IMEI/serial.';
    END IF;

    SELECT unit_status
    INTO v_unit_status
    FROM public.product_units
    WHERE id = p_product_unit_id
      AND product_variant_id = p_product_variant_id
      AND warehouse_id = p_warehouse_id
    FOR UPDATE;

    IF NOT FOUND OR v_unit_status IS DISTINCT FROM p_status_from THEN
      RAISE EXCEPTION 'Product unit tidak ditemukan atau status awal tidak sesuai.';
    END IF;
  ELSE
    IF p_quantity_delta = 0
       OR p_inventory_status IS NULL
       OR p_inventory_status NOT IN (
         'available', 'reserved', 'quarantine', 'damaged', 'repair'
       )
       OR p_status_from IS NOT NULL
       OR p_status_to IS NOT NULL THEN
      RAISE EXCEPTION 'Data quantity movement tidak valid';
    END IF;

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
  END IF;

  INSERT INTO public.inventory_movements (
    product_variant_id,
    warehouse_id,
    product_unit_id,
    movement_type,
    status,
    quantity_delta,
    inventory_status,
    status_from,
    status_to,
    notes,
    created_by
  )
  VALUES (
    p_product_variant_id,
    p_warehouse_id,
    p_product_unit_id,
    p_movement_type,
    'draft',
    p_quantity_delta,
    CASE
      WHEN p_movement_type = 'status_change' THEN NULL
      ELSE p_inventory_status
    END,
    p_status_from,
    p_status_to,
    p_notes,
    v_user_id
  )
  RETURNING id INTO v_movement_id;

  RETURN v_movement_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_inventory_movement_by_product(
  uuid, uuid, character varying, numeric, character varying, uuid, character varying, character varying, text
) FROM PUBLIC, anon, authenticated;
