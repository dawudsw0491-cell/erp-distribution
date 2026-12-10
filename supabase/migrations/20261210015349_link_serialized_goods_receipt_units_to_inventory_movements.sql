DO $migration$
DECLARE
  v_definition text;
  v_old text;
  v_new text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);

  SELECT pg_get_functiondef(
    'public.post_goods_receipt(uuid)'::regprocedure
  ) INTO v_definition;

  v_old := $old$
                UPDATE public.inventory_movements
                SET
                    source_reference_type = 'goods_receipt',
                    source_reference_id = p_goods_receipt_id,
                    source_reference_number = v_gr.receipt_number
                WHERE id = v_movement_id;

                PERFORM public.post_inventory_movement(
                    v_movement_id,
                    v_unit_cost
                );
$old$;

  v_new := $new$
                UPDATE public.inventory_movements
                SET
                    source_reference_type = 'goods_receipt',
                    source_reference_id = p_goods_receipt_id,
                    source_reference_number = v_gr.receipt_number
                WHERE id = v_movement_id;

                UPDATE public.goods_receipt_units
                SET inventory_movement_id = v_movement_id
                WHERE id = v_unit.id;

                PERFORM public.post_inventory_movement(
                    v_movement_id,
                    v_unit_cost
                );
$new$;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Could not locate serialized Goods Receipt movement block.';
  END IF;

  EXECUTE replace(v_definition, v_old, v_new);
END;
$migration$;

-- Backfill only deterministic one-to-one links for posted serialized receipt units.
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
   AND pu.warehouse_id = gr.warehouse_id
   AND pu.unit_code = gru.unit_code
  JOIN public.inventory_movements im
    ON im.product_unit_id = pu.id
   AND im.source_reference_id = gr.id
   AND im.source_reference_type = 'goods_receipt'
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
