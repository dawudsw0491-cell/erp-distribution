-- Require the posted Customer Return inventory movement to match the exact return item before QC.
-- This prevents a valid-looking quarantined unit from being restocked through an unrelated movement reference.

DO $migration$
DECLARE
  v_def text;
  v_old text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef(
    'public.sales_return_restock_unit(uuid)'::regprocedure
  ) INTO v_def;

  v_old := $old$
  IF v_item.inventory_status <> 'quarantine' THEN
    RAISE EXCEPTION 'Baris Customer Return tidak berada pada bucket Quarantine.';
  END IF;
  IF NOT public.has_warehouse_access(v_return.warehouse_id) THEN
$old$;

  v_new := $new$
  IF v_item.inventory_status <> 'quarantine' THEN
    RAISE EXCEPTION 'Baris Customer Return tidak berada pada bucket Quarantine.';
  END IF;

  -- Verify provenance and all dimensions against the posted return movement.
  IF NOT EXISTS (
    SELECT 1
    FROM public.inventory_movements movement
    WHERE movement.id = v_item.inventory_movement_id
      AND movement.status = 'posted'
      AND movement.movement_type = 'customer_return'
      AND movement.source_reference_type = 'customer_return'
      AND movement.source_reference_id = v_item.id
      AND movement.source_reference_number = v_return.return_number
      AND movement.product_id = v_item.product_id
      AND movement.product_variant_id = v_item.product_variant_id
      AND movement.product_unit_id IS NOT DISTINCT FROM v_item.product_unit_id
      AND movement.warehouse_id = v_return.warehouse_id
      AND movement.quantity_delta = v_item.quantity
      AND movement.inventory_status = 'quarantine'
  ) THEN
    RAISE EXCEPTION 'Movement sumber tidak cocok dengan baris Customer Return yang akan menjalani QC.';
  END IF;

  IF NOT public.has_warehouse_access(v_return.warehouse_id) THEN
$new$;

  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'QC provenance validation insertion point not found; migration aborted.';
  END IF;

  v_def := replace(v_def, v_old, v_new);
  EXECUTE v_def;
END
$migration$;
