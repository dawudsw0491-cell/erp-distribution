DO $migration$
DECLARE
  v_definition text;
  v_old text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef(
    'public.submit_stock_opname_review(uuid)'::regprocedure
  ) INTO v_definition;

  v_old := $old$
    v_updated := public.reconcile_stock_opname(p_session_id);
$old$;

  v_new := $new$
    -- The current unit lifecycle has no dedicated missing/lost state.
    -- Do not approve/post a count that would leave a physically missing
    -- serialized unit active in inventory and its warehouse.
    IF EXISTS (
        SELECT 1
        FROM public.stock_opname_unit_counts c
        JOIN public.stock_opname_items i
          ON i.id = c.opname_item_id
        WHERE i.session_id = p_session_id
          AND i.is_required = TRUE
          AND c.is_present = FALSE
    ) THEN
        RAISE EXCEPTION
            'Stock Opname contains missing serialized units. Resolve each missing unit through a controlled inventory correction before submitting review.';
    END IF;

    v_updated := public.reconcile_stock_opname(p_session_id);
$new$;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Could not locate Stock Opname reconciliation call.';
  END IF;

  EXECUTE replace(v_definition, v_old, v_new);
END;
$migration$;
