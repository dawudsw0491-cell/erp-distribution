-- Enforce supplier-product eligibility for new and modified purchase order items.
-- Backward compatibility: suppliers with no product_suppliers rows remain unrestricted.
CREATE OR REPLACE FUNCTION public.enforce_purchase_order_supplier_product_mapping()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_supplier_id uuid;
  v_variant_product_id uuid;
  v_has_supplier_catalog boolean;
BEGIN
  SELECT po.supplier_id
    INTO v_supplier_id
  FROM public.purchase_orders po
  WHERE po.id = NEW.purchase_order_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase Order tidak ditemukan.';
  END IF;

  SELECT pv.product_id
    INTO v_variant_product_id
  FROM public.product_variants pv
  WHERE pv.id = NEW.product_variant_id
    AND pv.is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Varian produk tidak ditemukan atau tidak aktif.';
  END IF;

  IF NEW.product_id IS DISTINCT FROM v_variant_product_id THEN
    RAISE EXCEPTION 'Produk pada item PO tidak sesuai dengan varian yang dipilih.';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.product_suppliers ps
    WHERE ps.supplier_id = v_supplier_id
  )
  INTO v_has_supplier_catalog;

  IF v_has_supplier_catalog AND NOT EXISTS (
    SELECT 1
    FROM public.product_suppliers ps
    JOIN public.products p ON p.id = ps.product_id
    WHERE ps.supplier_id = v_supplier_id
      AND ps.product_id = v_variant_product_id
      AND ps.is_active = TRUE
      AND p.is_active = TRUE
      AND p.product_type = 'goods'
  ) THEN
    RAISE EXCEPTION 'Produk tidak terdaftar sebagai produk aktif untuk supplier pada Purchase Order ini.';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_enforce_purchase_order_supplier_product_mapping
  ON public.purchase_order_items;

CREATE TRIGGER trg_enforce_purchase_order_supplier_product_mapping
BEFORE INSERT OR UPDATE OF purchase_order_id, product_variant_id, product_id
ON public.purchase_order_items
FOR EACH ROW
EXECUTE FUNCTION public.enforce_purchase_order_supplier_product_mapping();


-- Prevent changing a PO supplier when existing items are not eligible
-- under the target supplier's configured catalog.
CREATE OR REPLACE FUNCTION public.guard_purchase_order_supplier_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NEW.supplier_id IS DISTINCT FROM OLD.supplier_id
     AND EXISTS (
       SELECT 1
       FROM public.product_suppliers ps
       WHERE ps.supplier_id = NEW.supplier_id
     )
     AND EXISTS (
       SELECT 1
       FROM public.purchase_order_items poi
       WHERE poi.purchase_order_id = NEW.id
         AND NOT EXISTS (
           SELECT 1
           FROM public.product_suppliers ps
           JOIN public.products p ON p.id = ps.product_id
           WHERE ps.supplier_id = NEW.supplier_id
             AND ps.product_id = poi.product_id
             AND ps.is_active = TRUE
             AND p.is_active = TRUE
             AND p.product_type = 'goods'
         )
     ) THEN
    RAISE EXCEPTION 'Supplier tujuan tidak memiliki seluruh produk pada Purchase Order.';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_guard_purchase_order_supplier_change
  ON public.purchase_orders;

CREATE TRIGGER trg_guard_purchase_order_supplier_change
BEFORE UPDATE OF supplier_id
ON public.purchase_orders
FOR EACH ROW
EXECUTE FUNCTION public.guard_purchase_order_supplier_change();
