CREATE OR REPLACE FUNCTION public.cancel_draft_inventory_transfer(
    p_movement_group_id uuid,
    p_reason text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid := auth.uid();
    v_source_warehouse uuid;
    v_destination_warehouse uuid;
    v_out_count integer;
    v_in_count integer;
    v_status text;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
    END IF;

    IF NOT public.has_permission('inventory.transfer') THEN
        RAISE EXCEPTION 'Permission denied: inventory.transfer required.' USING ERRCODE = '42501';
    END IF;

    IF p_movement_group_id IS NULL OR NULLIF(btrim(p_reason), '') IS NULL THEN
        RAISE EXCEPTION 'Transfer reference and cancellation reason are required.';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended(p_movement_group_id::text, 0));

    PERFORM id
    FROM public.inventory_movements
    WHERE movement_group_id = p_movement_group_id
    FOR UPDATE;

    SELECT
        (array_agg(warehouse_id) FILTER (WHERE movement_type = 'transfer_out'))[1],
        (array_agg(warehouse_id) FILTER (WHERE movement_type = 'transfer_in'))[1],
        count(*) FILTER (WHERE movement_type = 'transfer_out'),
        count(*) FILTER (WHERE movement_type = 'transfer_in'),
        min(status)
    INTO v_source_warehouse, v_destination_warehouse, v_out_count, v_in_count, v_status
    FROM public.inventory_movements
    WHERE movement_group_id = p_movement_group_id;

    IF v_out_count <> 1 OR v_in_count <> 1 THEN
        RAISE EXCEPTION 'Draft transfer pair is missing or ambiguous.';
    END IF;

    IF v_status <> 'draft' OR EXISTS (
        SELECT 1 FROM public.inventory_movements
        WHERE movement_group_id = p_movement_group_id
          AND status <> 'draft'
    ) THEN
        RAISE EXCEPTION 'Only a complete draft transfer can be cancelled.';
    END IF;

    IF NOT public.has_warehouse_access(v_source_warehouse)
       OR NOT public.has_warehouse_access(v_destination_warehouse) THEN
        RAISE EXCEPTION 'Warehouse access denied.';
    END IF;

    UPDATE public.inventory_movements
    SET status = 'cancelled',
        notes = concat_ws(E'\n', NULLIF(notes, ''), 'Dibatalkan: ' || btrim(p_reason))
    WHERE movement_group_id = p_movement_group_id
      AND status = 'draft';

    RETURN TRUE;
END;
$function$;

REVOKE ALL ON FUNCTION public.cancel_draft_inventory_transfer(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_draft_inventory_transfer(uuid, text) TO authenticated;
