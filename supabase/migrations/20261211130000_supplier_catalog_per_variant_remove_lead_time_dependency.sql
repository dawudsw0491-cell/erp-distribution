-- Purchasing catalog: supplier terms belong to an exact product SKU variant.
-- Existing parent-product catalog rows are preserved with product_variant_id = NULL
-- so they can be reviewed and mapped manually without inventing variant prices.

ALTER TABLE public.product_suppliers
  ADD COLUMN IF NOT EXISTS product_variant_id uuid;

ALTER TABLE public.product_suppliers
  ADD CONSTRAINT product_suppliers_product_variant_id_fkey
  FOREIGN KEY (product_variant_id)
  REFERENCES public.product_variants(id)
  ON DELETE RESTRICT;

ALTER TABLE public.product_suppliers
  DROP CONSTRAINT IF EXISTS product_suppliers_supplier_product_key;

CREATE UNIQUE INDEX IF NOT EXISTS product_suppliers_supplier_variant_key
  ON public.product_suppliers (supplier_id, product_variant_id)
  WHERE product_variant_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS product_suppliers_supplier_legacy_product_key
  ON public.product_suppliers (supplier_id, product_id)
  WHERE product_variant_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS product_suppliers_one_preferred_supplier_per_variant
  ON public.product_suppliers (product_variant_id)
  WHERE product_variant_id IS NOT NULL
    AND is_preferred = true
    AND is_active = true;

CREATE INDEX IF NOT EXISTS product_suppliers_supplier_active_variant_idx
  ON public.product_suppliers (supplier_id, is_active, product_variant_id);

CREATE OR REPLACE FUNCTION public.create_supplier_sku_catalog(
  p_supplier_id uuid,
  p_product_variant_id uuid,
  p_supplier_product_code text,
  p_purchase_price numeric,
  p_minimum_order_quantity numeric,
  p_is_preferred boolean,
  p_is_active boolean,
  p_notes text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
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

  SELECT s.is_active
    INTO v_supplier_active
  FROM public.suppliers s
  WHERE s.id = p_supplier_id;

  IF NOT FOUND OR NOT v_supplier_active THEN
    RAISE EXCEPTION 'Pemasok tidak ditemukan atau nonaktif.';
  END IF;

  SELECT pv.product_id
    INTO v_product_id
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
    supplier_id,
    product_id,
    product_variant_id,
    supplier_product_code,
    purchase_price,
    minimum_order_quantity,
    lead_time_days,
    is_preferred,
    is_active,
    notes
  )
  VALUES (
    p_supplier_id,
    v_product_id,
    p_product_variant_id,
    NULLIF(pg_catalog.btrim(p_supplier_product_code), ''),
    p_purchase_price,
    p_minimum_order_quantity,
    0,
    v_preferred,
    v_active,
    NULLIF(pg_catalog.btrim(p_notes), '')
  )
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_supplier_sku_catalog(
  p_relation_id uuid,
  p_supplier_id uuid,
  p_product_variant_id uuid,
  p_supplier_product_code text,
  p_purchase_price numeric,
  p_minimum_order_quantity numeric,
  p_is_preferred boolean,
  p_is_active boolean,
  p_notes text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_product_id uuid;
  v_supplier_active boolean;
  v_old_variant_id uuid;
  v_result_id uuid;
  v_preferred boolean := COALESCE(p_is_preferred, false);
  v_active boolean := COALESCE(p_is_active, true);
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

  SELECT ps.product_variant_id
    INTO v_old_variant_id
  FROM public.product_suppliers ps
  WHERE ps.id = p_relation_id
    AND ps.supplier_id = p_supplier_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Relasi pemasok dan SKU tidak ditemukan.';
  END IF;

  SELECT s.is_active
    INTO v_supplier_active
  FROM public.suppliers s
  WHERE s.id = p_supplier_id;

  IF NOT FOUND OR NOT v_supplier_active THEN
    RAISE EXCEPTION 'Pemasok tidak ditemukan atau nonaktif.';
  END IF;

  SELECT pv.product_id
    INTO v_product_id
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
    lead_time_days = 0,
    is_preferred = v_preferred,
    is_active = v_active,
    notes = NULLIF(pg_catalog.btrim(p_notes), ''),
    updated_at = now()
  WHERE id = p_relation_id
    AND supplier_id = p_supplier_id
  RETURNING id INTO v_result_id;

  RETURN v_result_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_purchase_order_supplier_product_mapping()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_supplier_id uuid;
  v_variant_product_id uuid;
  v_minimum_order_quantity numeric;
BEGIN
  SELECT po.supplier_id
    INTO v_supplier_id
  FROM public.purchase_orders po
  WHERE po.id = NEW.purchase_order_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan Pembelian tidak ditemukan.';
  END IF;

  SELECT pv.product_id
    INTO v_variant_product_id
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id
  WHERE pv.id = NEW.product_variant_id
    AND pv.is_active = true
    AND p.is_active = true
    AND p.product_type = 'goods';

  IF NOT FOUND OR NEW.product_id IS DISTINCT FROM v_variant_product_id THEN
    RAISE EXCEPTION 'SKU tidak valid atau tidak sesuai dengan produk induknya.';
  END IF;

  SELECT ps.minimum_order_quantity
    INTO v_minimum_order_quantity
  FROM public.product_suppliers ps
  WHERE ps.supplier_id = v_supplier_id
    AND ps.product_variant_id = NEW.product_variant_id
    AND ps.is_active = true
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SKU belum terdaftar pada Daftar Pasokan pemasok ini.';
  END IF;

  IF NEW.quantity < v_minimum_order_quantity THEN
    RAISE EXCEPTION 'Jumlah pesanan berada di bawah Minimal Pembelian (%).',
      v_minimum_order_quantity;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_purchase_order_supplier_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.supplier_id IS DISTINCT FROM OLD.supplier_id
     AND EXISTS (
       SELECT 1
       FROM public.purchase_order_items poi
       WHERE poi.purchase_order_id = NEW.id
         AND NOT EXISTS (
           SELECT 1
           FROM public.product_suppliers ps
           JOIN public.product_variants pv
             ON pv.id = ps.product_variant_id
           JOIN public.products p
             ON p.id = pv.product_id
           WHERE ps.supplier_id = NEW.supplier_id
             AND ps.product_variant_id = poi.product_variant_id
             AND ps.is_active = true
             AND pv.is_active = true
             AND p.is_active = true
             AND p.product_type = 'goods'
             AND poi.product_id = pv.product_id
             AND poi.quantity >= ps.minimum_order_quantity
         )
     ) THEN
    RAISE EXCEPTION 'Pemasok tujuan tidak memiliki seluruh SKU atau jumlah pesanan di bawah Minimal Pembelian.';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_product_supplier(uuid, uuid, text, numeric, numeric, integer, boolean, boolean, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_product_supplier(uuid, uuid, text, numeric, numeric, integer, boolean, boolean, text)
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.create_supplier_sku_catalog(uuid, uuid, text, numeric, numeric, boolean, boolean, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_supplier_sku_catalog(uuid, uuid, uuid, text, numeric, numeric, boolean, boolean, text)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_supplier_sku_catalog(uuid, uuid, text, numeric, numeric, boolean, boolean, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_supplier_sku_catalog(uuid, uuid, uuid, text, numeric, numeric, boolean, boolean, text)
  TO authenticated;

REVOKE ALL ON FUNCTION public.enforce_purchase_order_supplier_product_mapping()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_purchase_order_supplier_change()
  FROM PUBLIC, anon, authenticated;
