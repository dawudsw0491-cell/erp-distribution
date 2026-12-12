-- Purchasing eligibility: all active Master Product goods variants may be purchased
-- from any active supplier. Supplier catalog remains an optional reference-price
-- source only; MOQ is not an eligibility constraint.

CREATE OR REPLACE FUNCTION public.enforce_purchase_order_supplier_product_mapping()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_po_supplier_id uuid;
  v_variant_product_id uuid;
BEGIN
  SELECT po.supplier_id
    INTO v_po_supplier_id
  FROM public.purchase_orders po
  WHERE po.id = NEW.purchase_order_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan Pembelian tidak ditemukan.';
  END IF;

  IF v_po_supplier_id IS NULL THEN
    RAISE EXCEPTION 'Pemasok Pesanan Pembelian wajib diisi.';
  END IF;

  IF NEW.product_variant_id IS NULL THEN
    RAISE EXCEPTION 'SKU varian wajib dipilih pada Pesanan Pembelian.';
  END IF;

  SELECT pv.product_id
    INTO v_variant_product_id
  FROM public.product_variants pv
  JOIN public.products p
    ON p.id = pv.product_id
  WHERE pv.id = NEW.product_variant_id
    AND pv.is_active = true
    AND p.is_active = true
    AND p.product_type = 'goods';

  IF NOT FOUND OR NEW.product_id IS DISTINCT FROM v_variant_product_id THEN
    RAISE EXCEPTION 'SKU tidak aktif, bukan produk barang, atau tidak sesuai dengan produk induknya.';
  END IF;

  IF NEW.quantity IS NULL OR NEW.quantity <= 0 THEN
    RAISE EXCEPTION 'Jumlah pembelian harus lebih besar dari nol.';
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
  IF NEW.supplier_id IS DISTINCT FROM OLD.supplier_id THEN
    IF NEW.supplier_id IS NULL OR NOT EXISTS (
      SELECT 1
      FROM public.suppliers s
      WHERE s.id = NEW.supplier_id
        AND s.is_active = true
    ) THEN
      RAISE EXCEPTION 'Pemasok tujuan tidak ditemukan atau tidak aktif.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.purchase_order_items poi
      LEFT JOIN public.product_variants pv
        ON pv.id = poi.product_variant_id
      LEFT JOIN public.products p
        ON p.id = pv.product_id
      WHERE poi.purchase_order_id = NEW.id
        AND (
          pv.id IS NULL
          OR pv.is_active IS DISTINCT FROM true
          OR p.id IS NULL
          OR p.is_active IS DISTINCT FROM true
          OR p.product_type IS DISTINCT FROM 'goods'
          OR poi.product_id IS DISTINCT FROM pv.product_id
        )
    ) THEN
      RAISE EXCEPTION 'Purchase Order memiliki SKU yang tidak aktif atau tidak konsisten dengan produk induknya.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_purchase_order_supplier_product_mapping()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_purchase_order_supplier_change()
  FROM PUBLIC, anon, authenticated;
