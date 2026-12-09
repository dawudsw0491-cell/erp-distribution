-- Enforce barcode uniqueness across both product and product variant masters.
-- Transaction-scoped advisory locks prevent concurrent cross-table duplicate inserts.
CREATE OR REPLACE FUNCTION public.enforce_global_product_barcode()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  NEW.barcode := nullif(btrim(coalesce(NEW.barcode, '')), '');
  IF NEW.barcode IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('product-barcode:' || NEW.barcode, 0));

  IF TG_TABLE_NAME = 'products' THEN
    IF EXISTS (
      SELECT 1 FROM public.product_variants
      WHERE barcode = NEW.barcode
    ) THEN
      RAISE EXCEPTION 'Barcode % is already assigned to a product variant', NEW.barcode
        USING ERRCODE = '23505';
    END IF;
  ELSIF TG_TABLE_NAME = 'product_variants' THEN
    IF EXISTS (
      SELECT 1 FROM public.products
      WHERE barcode = NEW.barcode
    ) THEN
      RAISE EXCEPTION 'Barcode % is already assigned to a product', NEW.barcode
        USING ERRCODE = '23505';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_enforce_global_barcode_products ON public.products;
CREATE TRIGGER trg_enforce_global_barcode_products
BEFORE INSERT OR UPDATE OF barcode ON public.products
FOR EACH ROW EXECUTE FUNCTION public.enforce_global_product_barcode();

DROP TRIGGER IF EXISTS trg_enforce_global_barcode_variants ON public.product_variants;
CREATE TRIGGER trg_enforce_global_barcode_variants
BEFORE INSERT OR UPDATE OF barcode ON public.product_variants
FOR EACH ROW EXECUTE FUNCTION public.enforce_global_product_barcode();
