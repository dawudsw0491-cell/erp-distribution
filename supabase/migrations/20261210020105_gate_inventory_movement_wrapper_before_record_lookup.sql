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
  ) THEN
    RAISE EXCEPTION 'Permission denied: inventory.update or sales.create required.';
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
