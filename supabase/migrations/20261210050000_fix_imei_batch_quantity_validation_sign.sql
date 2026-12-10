DO $migration$
DECLARE
    v_definition text;
    v_old text := 'OR v_out.quantity_delta <> -TRUNC(v_out.quantity_delta)';
    v_new text := 'OR ABS(v_out.quantity_delta) <> TRUNC(ABS(v_out.quantity_delta))';
    v_count integer;
BEGIN
    v_definition := pg_get_functiondef('public.post_inventory_transfer_unlocked(uuid)'::regprocedure);
    v_count := (
        length(v_definition) - length(replace(v_definition, v_old, ''))
    ) / length(v_old);

    IF v_count <> 1 THEN
        RAISE EXCEPTION 'Expected exactly one IMEI batch quantity validation expression; found %.', v_count;
    END IF;

    v_definition := replace(v_definition, v_old, v_new);
    EXECUTE v_definition;
END;
$migration$;
