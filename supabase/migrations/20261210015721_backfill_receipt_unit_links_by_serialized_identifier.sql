DO $migration$
BEGIN
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
END;
$migration$;

WITH candidates AS (
  SELECT
    gru.id AS receipt_unit_id,
    (array_agg(im.id))[1] AS movement_id,
    COUNT(*) AS candidate_count
  FROM public.goods_receipt_units gru
  JOIN public.goods_receipt_items gri
    ON gri.id = gru.goods_receipt_item_id
  JOIN public.goods_receipts gr
    ON gr.id = gri.goods_receipt_id
  JOIN public.purchase_order_items poi
    ON poi.id = gri.purchase_order_item_id
  JOIN public.product_units pu
    ON pu.product_variant_id = poi.product_variant_id
   AND pu.warehouse_id IS NOT DISTINCT FROM gr.warehouse_id
  JOIN public.goods_receipt_unit_identifiers grui
    ON grui.goods_receipt_unit_id = gru.id
  JOIN public.product_unit_identifiers pui
    ON pui.product_unit_id = pu.id
   AND pui.identifier_type = grui.identifier_type
   AND pui.identifier_value = grui.identifier_value
  JOIN public.inventory_movements im
    ON im.product_unit_id = pu.id
   AND im.source_reference_id = gr.id
   AND im.source_reference_type = 'goods_receipt'
   AND im.product_variant_id = poi.product_variant_id
   AND im.warehouse_id = gr.warehouse_id
   AND im.movement_type = 'purchase'
   AND im.status = 'posted'
  WHERE gr.status = 'posted'
    AND gru.inventory_movement_id IS NULL
  GROUP BY gru.id
  HAVING COUNT(*) = 1
)
UPDATE public.goods_receipt_units gru
SET inventory_movement_id = c.movement_id
FROM candidates c
WHERE gru.id = c.receipt_unit_id
  AND gru.inventory_movement_id IS NULL;
