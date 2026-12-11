-- Keep the legacy database column for historical compatibility, but remove it
-- from active supplier SKU catalog write functions.
COMMENT ON COLUMN public.product_suppliers.lead_time_days
  IS 'Legacy compatibility field only; not used in the Purchasing workflow.';

CREATE OR REPLACE FUNCTION public.create_supplier_sku_catalog(p_supplier_id uuid, p_product_variant_id uuid, p_supplier_product_code text, p_purchase_price numeric, p_minimum_order_quantity numeric, p_is_preferred boolean, p_is_active boolean, p_notes text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_product_id uuid;
  v_supplier_active boolean;
  v_new_id uuid;
  v_preferred boolean := COALESCE(p_is_preferred, false);
  v_active boolean := COALESCE(p_is_active, true);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Pengguna belum login.';
  END IF;

  IF NOT public.has_permission('suppliers.create')
     OR NOT public.has_permission('master.view') THEN
    RAISE EXCEPTION 'Akses tidak diizinkan.';
  END IF;

  IF p_supplier_id IS NULL OR p_product_variant_id IS NULL THEN
    RAISE EXCEPTION 'Pemasok dan SKU wajib dipilih.';
  END IF;

  IF p_minimum_order_quantity IS NULL OR p_minimum_order_quantity <= 0 THEN
    RAISE EXCEPTION 'Minimal Pembelian harus lebih besar dari 0.';
  END IF;

  IF p_purchase_price IS NOT NULL AND p_purchase_price < 0 THEN
    RAISE EXCEPTION 'Harga beli tidak boleh negatif.';
  END IF;

  IF p_supplier_product_code IS NOT NULL
     AND length(p_supplier_product_code) > 100 THEN
    RAISE EXCEPTION 'Kode Produk Supplier terlalu panjang.';
  END IF;

  SELECT s.is_active INTO v_supplier_active
  FROM public.suppliers s WHERE s.id = p_supplier_id;

  IF NOT FOUND OR NOT v_supplier_active THEN
    RAISE EXCEPTION 'Pemasok tidak ditemukan atau nonaktif.';
  END IF;

  SELECT pv.product_id INTO v_product_id
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id
  WHERE pv.id = p_product_variant_id
    AND pv.is_active = true
    AND p.is_active = true
    AND p.product_type = 'goods';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SKU tidak ditemukan, nonaktif, atau bukan barang.';
  END IF;

  IF v_preferred AND NOT v_active THEN
    RAISE EXCEPTION 'SKU nonaktif tidak dapat menjadi pemasok utama.';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_product_variant_id::text, 0)
  );

  IF v_preferred THEN
    UPDATE public.product_suppliers
    SET is_preferred = false
    WHERE product_variant_id = p_product_variant_id
      AND is_preferred = true;
  END IF;

  INSERT INTO public.product_suppliers (
    supplier_id, product_id, product_variant_id, supplier_product_code,
    purchase_price, minimum_order_quantity,
    is_preferred, is_active, notes
  )
  VALUES (
    p_supplier_id, v_product_id, p_product_variant_id,
    NULLIF(pg_catalog.btrim(p_supplier_product_code), ''),
    p_purchase_price, p_minimum_order_quantity,
    v_preferred, v_active, NULLIF(pg_catalog.btrim(p_notes), '')
  )
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_supplier_sku_catalog(p_relation_id uuid, p_supplier_id uuid, p_product_variant_id uuid, p_supplier_product_code text, p_purchase_price numeric, p_minimum_order_quantity numeric, p_is_preferred boolean, p_is_active boolean, p_notes text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_product_id uuid;
  v_supplier_active boolean;
  v_preferred boolean := COALESCE(p_is_preferred, false);
  v_active boolean := COALESCE(p_is_active, true);
  v_result_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Pengguna belum login.';
  END IF;

  IF NOT public.has_permission('suppliers.update')
     OR NOT public.has_permission('master.view') THEN
    RAISE EXCEPTION 'Akses tidak diizinkan.';
  END IF;

  IF p_relation_id IS NULL OR p_supplier_id IS NULL OR p_product_variant_id IS NULL THEN
    RAISE EXCEPTION 'Relasi, pemasok, dan SKU wajib dipilih.';
  END IF;

  IF p_minimum_order_quantity IS NULL OR p_minimum_order_quantity <= 0 THEN
    RAISE EXCEPTION 'Minimal Pembelian harus lebih besar dari 0.';
  END IF;

  IF p_purchase_price IS NOT NULL AND p_purchase_price < 0 THEN
    RAISE EXCEPTION 'Harga beli tidak boleh negatif.';
  END IF;

  PERFORM 1 FROM public.product_suppliers
  WHERE id = p_relation_id AND supplier_id = p_supplier_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Relasi pemasok dan SKU tidak ditemukan.';
  END IF;

  SELECT s.is_active INTO v_supplier_active
  FROM public.suppliers s WHERE s.id = p_supplier_id;

  IF NOT FOUND OR NOT v_supplier_active THEN
    RAISE EXCEPTION 'Pemasok tidak ditemukan atau nonaktif.';
  END IF;

  SELECT pv.product_id INTO v_product_id
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id
  WHERE pv.id = p_product_variant_id
    AND pv.is_active = true
    AND p.is_active = true
    AND p.product_type = 'goods';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SKU tidak ditemukan, nonaktif, atau bukan barang.';
  END IF;

  IF v_preferred AND NOT v_active THEN
    RAISE EXCEPTION 'SKU nonaktif tidak dapat menjadi pemasok utama.';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_product_variant_id::text, 0)
  );

  IF v_preferred THEN
    UPDATE public.product_suppliers
    SET is_preferred = false
    WHERE product_variant_id = p_product_variant_id
      AND is_preferred = true
      AND id <> p_relation_id;
  END IF;

  UPDATE public.product_suppliers
  SET
    product_id = v_product_id,
    product_variant_id = p_product_variant_id,
    supplier_product_code = NULLIF(pg_catalog.btrim(p_supplier_product_code), ''),
    purchase_price = p_purchase_price,
    minimum_order_quantity = p_minimum_order_quantity,
    is_preferred = v_preferred,
    is_active = v_active,
    notes = NULLIF(pg_catalog.btrim(p_notes), ''),
    updated_at = now()
  WHERE id = p_relation_id AND supplier_id = p_supplier_id
  RETURNING id INTO v_result_id;

  RETURN v_result_id;
END;
$function$;