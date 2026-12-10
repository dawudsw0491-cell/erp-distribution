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

CREATE OR REPLACE FUNCTION public.post_inventory_transfer(
  p_movement_group_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_warehouse_id uuid;
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.has_permission('inventory.transfer') THEN
    RAISE EXCEPTION 'Permission denied: inventory.transfer required.';
  END IF;

  PERFORM id
  FROM public.inventory_movements
  WHERE movement_group_id = p_movement_group_id
  ORDER BY id
  FOR UPDATE;

  SELECT COUNT(*)
  INTO v_count
  FROM public.inventory_movements
  WHERE movement_group_id = p_movement_group_id;

  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Transfer group harus memiliki tepat dua movement.';
  END IF;

  FOR v_warehouse_id IN
    SELECT DISTINCT warehouse_id
    FROM public.inventory_movements
    WHERE movement_group_id = p_movement_group_id
    ORDER BY warehouse_id
  LOOP
    PERFORM public.lock_inventory_warehouse(v_warehouse_id);
  END LOOP;

  RETURN public.post_inventory_transfer_unlocked(
    p_movement_group_id
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.post_stock_opname(
  p_session_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_warehouse_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT (
    public.has_permission('inventory.opname')
    OR public.is_owner()
  ) THEN
    RAISE EXCEPTION 'Permission denied: inventory.opname required.';
  END IF;

  SELECT warehouse_id
  INTO v_warehouse_id
  FROM public.stock_opname_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Stock Opname session tidak ditemukan.';
  END IF;

  PERFORM public.lock_inventory_warehouse(v_warehouse_id);

  RETURN public.post_stock_opname_unlocked(p_session_id);
END;
$function$;
