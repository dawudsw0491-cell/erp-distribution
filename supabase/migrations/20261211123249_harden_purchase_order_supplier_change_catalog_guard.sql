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
             AND poi.quantity >= COALESCE(ps.minimum_order_quantity, 1)
         )
     ) THEN
    RAISE EXCEPTION 'Supplier tujuan tidak memiliki seluruh SKU aktif atau kuantitas PO berada di bawah MOQ.';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_purchase_order_supplier_change()
  FROM PUBLIC, anon, authenticated;
