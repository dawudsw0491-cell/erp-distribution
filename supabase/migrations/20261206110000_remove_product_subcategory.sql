-- Remove deprecated product subcategory from the canonical product schema.
-- Replace the only database function dependency before dropping the column.
CREATE OR REPLACE FUNCTION public.create_product_with_variants(p_product jsonb, p_variants jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path TO ''
AS $function$
DECLARE
  v_product_id uuid; v_product_sku text; v_variant jsonb; v_variant_id uuid;
  v_variant_sku text; v_variant_name text; v_barcode text;
  v_variant_results jsonb := '[]'::jsonb; v_product_name text;
  v_product_type text; v_tracking_type text; v_unit text;
  v_category_id uuid; v_brand_id uuid; v_model_id uuid;
  v_condition text; v_minimum_stock numeric; v_specifications jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT public.has_permission('master.create') THEN RAISE EXCEPTION 'Insufficient permission to create products'; END IF;
  IF p_product IS NULL OR jsonb_typeof(p_product) <> 'object' THEN RAISE EXCEPTION 'Product payload must be a JSON object'; END IF;
  IF p_variants IS NULL OR jsonb_typeof(p_variants) <> 'array' THEN RAISE EXCEPTION 'Variants payload must be a JSON array'; END IF;
  IF jsonb_array_length(p_variants) > 100 THEN RAISE EXCEPTION 'A product cannot contain more than 100 variants per submission'; END IF;
  v_product_name := upper(regexp_replace(btrim(coalesce(p_product->>'product_name','')), '[[:space:]]+', ' ', 'g'));
  v_product_type := lower(btrim(coalesce(p_product->>'product_type','goods')));
  v_tracking_type := lower(btrim(coalesce(p_product->>'tracking_type','quantity')));
  v_unit := upper(regexp_replace(btrim(coalesce(p_product->>'unit','Unit')), '[[:space:]]+', ' ', 'g'));
  v_category_id := nullif(p_product->>'category_id','')::uuid;
  v_brand_id := nullif(p_product->>'brand_id','')::uuid;
  v_model_id := nullif(p_product->>'model_id','')::uuid;
  v_condition := nullif(upper(btrim(coalesce(p_product->>'product_condition',''))),'');
  v_minimum_stock := coalesce(nullif(p_product->>'minimum_stock','')::numeric,0);
  IF v_product_name = '' OR length(v_product_name) > 255 THEN RAISE EXCEPTION 'Product name is required and must be at most 255 characters'; END IF;
  IF v_unit = '' OR length(v_unit) > 50 THEN RAISE EXCEPTION 'Unit is required and must be at most 50 characters'; END IF;
  IF v_product_type NOT IN ('goods','service') THEN RAISE EXCEPTION 'Invalid product type'; END IF;
  IF v_tracking_type NOT IN ('quantity','imei','serial') THEN RAISE EXCEPTION 'Invalid tracking type'; END IF;
  IF v_minimum_stock < 0 THEN RAISE EXCEPTION 'Minimum stock cannot be negative'; END IF;
  IF v_product_type = 'service' THEN
    v_category_id := NULL; v_model_id := NULL; v_condition := NULL;
    v_tracking_type := 'quantity'; v_minimum_stock := 0;
    IF jsonb_array_length(p_variants) <> 0 THEN RAISE EXCEPTION 'Service products do not accept stock variants'; END IF;
  ELSE
    IF v_condition IS NULL OR v_condition NOT IN ('BARU','SECOND') THEN RAISE EXCEPTION 'Product condition must be BARU or SECOND'; END IF;
    IF jsonb_array_length(p_variants) = 0 THEN RAISE EXCEPTION 'At least one variant is required for goods'; END IF;
  END IF;
  IF v_category_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.product_categories WHERE id=v_category_id AND is_active=true AND parent_id IS NULL) THEN RAISE EXCEPTION 'Invalid or inactive top-level category'; END IF;
  IF v_brand_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.brands WHERE id=v_brand_id AND is_active=true) THEN RAISE EXCEPTION 'Brand is invalid or inactive'; END IF;
  IF v_model_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.product_models WHERE id=v_model_id AND is_active=true AND brand_id IS NOT DISTINCT FROM v_brand_id) THEN RAISE EXCEPTION 'Product model is invalid, inactive, or belongs to another brand'; END IF;
  v_product_sku := public.generate_product_sku();
  INSERT INTO public.products (sku,barcode,product_name,category_id,product_condition,brand_id,model_id,product_type,tracking_type,unit,description,minimum_stock,is_active)
  VALUES (v_product_sku,nullif(btrim(coalesce(p_product->>'barcode','')),''),v_product_name,v_category_id,v_condition,v_brand_id,v_model_id,v_product_type,v_tracking_type,v_unit,nullif(btrim(coalesce(p_product->>'description','')),''),v_minimum_stock,true)
  RETURNING id INTO v_product_id;
  FOR v_variant IN SELECT value FROM jsonb_array_elements(p_variants) LOOP
    IF jsonb_typeof(v_variant) <> 'object' THEN RAISE EXCEPTION 'Each variant must be a JSON object'; END IF;
    v_variant_name := regexp_replace(btrim(coalesce(v_variant->>'variant_name','')), '[[:space:]]+', ' ', 'g');
    v_barcode := nullif(btrim(coalesce(v_variant->>'barcode','')),'');
    IF v_variant_name = '' OR length(v_variant_name) > 200 THEN RAISE EXCEPTION 'Variant name is required and must be at most 200 characters'; END IF;
    IF v_barcode IS NOT NULL AND length(v_barcode) > 100 THEN RAISE EXCEPTION 'Variant barcode cannot exceed 100 characters'; END IF;
    IF v_barcode IS NOT NULL AND (EXISTS(SELECT 1 FROM public.products WHERE barcode=v_barcode) OR EXISTS(SELECT 1 FROM public.product_variants WHERE barcode=v_barcode)) THEN RAISE EXCEPTION 'Variant barcode is already assigned'; END IF;
    v_variant_sku := public.next_product_variant_sku(v_product_id);
    INSERT INTO public.product_variants(product_id,variant_sku,variant_name,barcode,is_active,is_auto_generated)
    VALUES(v_product_id,v_variant_sku,v_variant_name,v_barcode,true,true) RETURNING id INTO v_variant_id;
    v_specifications := jsonb_build_object('RAM',coalesce(v_variant->>'ram',''),'ROM',coalesce(v_variant->>'rom',''),'COLOR',coalesce(v_variant->>'color',''),'WARRANTY',coalesce(v_variant->>'warranty',''));
    PERFORM public.save_product_variant_specifications(v_product_id,v_variant_id,v_specifications);
    v_variant_results := v_variant_results || jsonb_build_array(jsonb_build_object('id',v_variant_id,'variant_sku',v_variant_sku,'variant_name',v_variant_name,'barcode',v_barcode));
  END LOOP;
  RETURN jsonb_build_object('product_id',v_product_id,'product_sku',v_product_sku,'variants',v_variant_results);
END;
$function$;

ALTER TABLE public.products DROP CONSTRAINT IF EXISTS fk_products_subcategory, DROP CONSTRAINT IF EXISTS chk_products_subcategory_requires_category;
DROP INDEX IF EXISTS public.idx_products_product_subcategory_id;
ALTER TABLE public.products DROP COLUMN IF EXISTS product_subcategory_id;
