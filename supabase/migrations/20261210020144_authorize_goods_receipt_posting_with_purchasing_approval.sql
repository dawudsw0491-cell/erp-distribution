DO $migration$
DECLARE
  v_definition text;
  v_old text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef(
    'public.post_inventory_movement_unlocked(uuid, numeric)'::regprocedure
  ) INTO v_definition;

  v_old := $old$
    IF v_movement.movement_type = 'sale' THEN
        IF v_movement.source_reference_type IS DISTINCT FROM 'delivery_order'
           OR v_movement.source_reference_id IS NULL
           OR v_movement.quantity_delta >= 0
           OR v_movement.inventory_status <> 'available'
           OR NOT public.has_permission('sales.create')
           OR NOT public.has_warehouse_access(v_movement.warehouse_id)
           OR NOT EXISTS (
               SELECT 1
               FROM public.delivery_order_items doi
               JOIN public.delivery_orders d
                 ON d.id = doi.delivery_order_id
               JOIN public.sales_order_items soi
                 ON soi.id = doi.sales_order_item_id
               WHERE doi.id = v_movement.source_reference_id
                 AND doi.inventory_movement_id = v_movement.id
                 AND d.status = 'draft'
                 AND d.warehouse_id = v_movement.warehouse_id
                 AND doi.product_id = v_movement.product_id
                 AND doi.product_variant_id = v_movement.product_variant_id
                 AND doi.product_unit_id IS NOT DISTINCT FROM v_movement.product_unit_id
                 AND v_movement.quantity_delta = -doi.quantity
                 AND soi.product_id = doi.product_id
                 AND soi.product_variant_id = doi.product_variant_id
                 AND d.sales_order_id = soi.sales_order_id
                 AND v_movement.created_by = v_user_id
           ) THEN
            RAISE EXCEPTION
                'Movement sale hanya dapat diposting melalui Delivery Order yang valid.';
        END IF;
    ELSIF NOT public.has_permission('inventory.update') THEN
        RAISE EXCEPTION
            'User tidak memiliki permission inventory.update.';
    END IF;
$old$;

  v_new := $new$
    IF v_movement.movement_type = 'sale' THEN
        IF v_movement.source_reference_type IS DISTINCT FROM 'delivery_order'
           OR v_movement.source_reference_id IS NULL
           OR v_movement.quantity_delta >= 0
           OR v_movement.inventory_status <> 'available'
           OR NOT public.has_permission('sales.create')
           OR NOT public.has_warehouse_access(v_movement.warehouse_id)
           OR NOT EXISTS (
               SELECT 1
               FROM public.delivery_order_items doi
               JOIN public.delivery_orders d
                 ON d.id = doi.delivery_order_id
               JOIN public.sales_order_items soi
                 ON soi.id = doi.sales_order_item_id
               WHERE doi.id = v_movement.source_reference_id
                 AND doi.inventory_movement_id = v_movement.id
                 AND d.status = 'draft'
                 AND d.warehouse_id = v_movement.warehouse_id
                 AND doi.product_id = v_movement.product_id
                 AND doi.product_variant_id = v_movement.product_variant_id
                 AND doi.product_unit_id IS NOT DISTINCT FROM v_movement.product_unit_id
                 AND v_movement.quantity_delta = -doi.quantity
                 AND soi.product_id = doi.product_id
                 AND soi.product_variant_id = doi.product_variant_id
                 AND d.sales_order_id = soi.sales_order_id
                 AND v_movement.created_by = v_user_id
           ) THEN
            RAISE EXCEPTION
                'Movement sale hanya dapat diposting melalui Delivery Order yang valid.';
        END IF;
    ELSIF v_movement.movement_type = 'purchase' THEN
        IF v_movement.source_reference_type IS DISTINCT FROM 'goods_receipt'
           OR v_movement.source_reference_id IS NULL
           OR NOT public.has_permission('purchasing.approve')
           OR NOT public.has_warehouse_access(v_movement.warehouse_id)
           OR NOT EXISTS (
               SELECT 1
               FROM public.goods_receipts gr
               WHERE gr.id = v_movement.source_reference_id
                 AND gr.status = 'draft'
                 AND gr.warehouse_id = v_movement.warehouse_id
                 AND gr.receipt_number = v_movement.source_reference_number
           ) THEN
            RAISE EXCEPTION
                'Movement purchase hanya dapat diposting melalui Goods Receipt yang valid oleh approver Purchasing.';
        END IF;
    ELSIF NOT public.has_permission('inventory.update') THEN
        RAISE EXCEPTION
            'User tidak memiliki permission inventory.update.';
    END IF;
$new$;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Could not locate inventory movement authorization block.';
  END IF;

  EXECUTE replace(v_definition, v_old, v_new);
END;
$migration$;

CREATE OR REPLACE FUNCTION public.post_inventory_movement(
  p_movement_id uuid,
  p_unit_cost numeric DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_warehouse_id uuid;
  v_movement_type text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT (
    public.has_permission('inventory.update')
    OR public.has_permission('sales.create')
    OR public.has_permission('purchasing.approve')
  ) THEN
    RAISE EXCEPTION 'Permission denied: inventory, sales or purchasing approval required.';
  END IF;

  SELECT warehouse_id, movement_type
  INTO v_warehouse_id, v_movement_type
  FROM public.inventory_movements
  WHERE id = p_movement_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory movement tidak ditemukan.';
  END IF;

  IF v_movement_type = 'sale' THEN
    IF NOT public.has_permission('sales.create') THEN
      RAISE EXCEPTION 'Permission denied: sales.create required.';
    END IF;
  ELSIF v_movement_type = 'purchase' THEN
    IF NOT public.has_permission('purchasing.approve') THEN
      RAISE EXCEPTION 'Permission denied: purchasing.approve required.';
    END IF;
  ELSIF NOT public.has_permission('inventory.update') THEN
    RAISE EXCEPTION 'Permission denied: inventory.update required.';
  END IF;

  PERFORM public.lock_inventory_warehouse(v_warehouse_id);

  RETURN public.post_inventory_movement_unlocked(
    p_movement_id,
    p_unit_cost
  );
END;
$function$;
