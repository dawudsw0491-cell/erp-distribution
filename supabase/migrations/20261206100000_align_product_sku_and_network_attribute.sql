-- Align generated product SKU with the established HXA-000001 format.
-- The current sequence is preserved; next generated value continues after HXA-000032.
CREATE OR REPLACE FUNCTION public.generate_product_sku()
RETURNS text
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT 'HXA-' || lpad(nextval('public.product_sku_sequence'::regclass)::text, 6, '0');
$function$;

-- Network is a first-class variant attribute, not merely part of the display name.
INSERT INTO public.product_attributes (attribute_code, attribute_name, description, is_active)
VALUES ('NETWORK', 'Network', 'Network connectivity specification for product variants.', true)
ON CONFLICT (attribute_code) DO UPDATE
SET attribute_name = EXCLUDED.attribute_name,
    is_active = true,
    updated_at = now();

CREATE OR REPLACE FUNCTION public.sync_product_variant_network_attribute()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_network text;
  v_attribute_id uuid;
  v_value_id uuid;
  v_code text;
BEGIN
  v_network := upper(btrim(split_part(coalesce(NEW.variant_name, ''), '/', 1)));
  IF v_network NOT IN ('4G', '5G', 'WIFI ONLY') THEN
    RETURN NEW;
  END IF;

  SELECT id INTO v_attribute_id
  FROM public.product_attributes
  WHERE attribute_code = 'NETWORK' AND is_active = true;

  IF v_attribute_id IS NULL THEN
    RAISE EXCEPTION 'NETWORK product attribute is missing or inactive';
  END IF;

  v_code := regexp_replace(v_network, '[^A-Z0-9]+', '_', 'g');

  INSERT INTO public.product_attribute_values
    (attribute_id, value_code, value_name, description, is_active)
  VALUES
    (v_attribute_id, v_code, v_network, 'Network connectivity value for product variants.', true)
  ON CONFLICT (attribute_id, value_code) DO UPDATE
    SET value_name = EXCLUDED.value_name,
        is_active = true,
        updated_at = now()
  RETURNING id INTO v_value_id;

  INSERT INTO public.product_attribute_assignments
    (product_id, attribute_id, is_required, display_order, is_active)
  VALUES
    (NEW.product_id, v_attribute_id, true, 1, true)
  ON CONFLICT (product_id, attribute_id) DO UPDATE
    SET is_required = true, is_active = true, updated_at = now();

  INSERT INTO public.product_variant_attribute_values
    (product_id, product_variant_id, attribute_id, attribute_value_id)
  VALUES
    (NEW.product_id, NEW.id, v_attribute_id, v_value_id)
  ON CONFLICT (product_variant_id, attribute_id) DO UPDATE
    SET attribute_value_id = EXCLUDED.attribute_value_id,
        updated_at = now();

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_sync_product_variant_network_attribute
  ON public.product_variants;

CREATE TRIGGER trg_sync_product_variant_network_attribute
AFTER INSERT OR UPDATE OF variant_name
ON public.product_variants
FOR EACH ROW
EXECUTE FUNCTION public.sync_product_variant_network_attribute();

-- Backfill the structured NETWORK value for existing variants.
DO $function$
DECLARE
  v_variant record;
BEGIN
  FOR v_variant IN
    SELECT id, product_id, variant_name
    FROM public.product_variants
    WHERE upper(btrim(split_part(coalesce(variant_name, ''), '/', 1)))
      IN ('4G', '5G', 'WIFI ONLY')
  LOOP
    UPDATE public.product_variants
    SET variant_name = variant_name
    WHERE id = v_variant.id;
  END LOOP;
END;
$function$;
