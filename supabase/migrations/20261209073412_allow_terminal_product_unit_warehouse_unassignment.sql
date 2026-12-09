-- Permit product units to leave a warehouse only when their lifecycle
-- state explicitly allows a NULL warehouse (sold or in_transit).
-- All other product-unit updates continue to require a warehouse scope.

CREATE OR REPLACE FUNCTION private.enforce_warehouse_scope()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
    v_row jsonb;
    v_warehouse_id uuid;
BEGIN
    -- Preserve the trusted server-only service-role path.
    IF COALESCE(auth.jwt() ->> 'role', '') = 'service_role' THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
    END IF;

    FOR v_row IN
        SELECT value
        FROM jsonb_array_elements(
            CASE TG_OP
                WHEN 'INSERT' THEN jsonb_build_array(to_jsonb(NEW))
                WHEN 'DELETE' THEN jsonb_build_array(to_jsonb(OLD))
                ELSE jsonb_build_array(to_jsonb(OLD), to_jsonb(NEW))
            END
        ) AS row_versions(value)
    LOOP
        v_warehouse_id := NULL;

        CASE TG_TABLE_NAME
            WHEN 'purchase_orders',
                 'goods_receipts',
                 'inventory_movements',
                 'inventory_balances',
                 'stock_opname_sessions' THEN
                v_warehouse_id := NULLIF(v_row ->> 'warehouse_id', '')::uuid;

            WHEN 'product_units' THEN
                -- Warehouse scope may be cleared only when the unit enters a
                -- terminal location state that is defined by product_units:
                -- sold or in_transit. All other transitions retain warehouse scope.
                v_warehouse_id := NULLIF(v_row ->> 'warehouse_id', '')::uuid;
                IF v_warehouse_id IS NULL THEN
                    IF COALESCE(v_row ->> 'unit_status', '') IN ('sold', 'in_transit') THEN
                        CONTINUE;
                    END IF;
                    IF TG_OP = 'UPDATE'
                       AND NULLIF(to_jsonb(OLD) ->> 'warehouse_id', '') IS NOT NULL THEN
                        RAISE EXCEPTION 'Product Unit warehouse scope cannot be cleared'
                            USING ERRCODE = '42501';
                    END IF;
                    CONTINUE;
                END IF;

            WHEN 'purchase_order_items' THEN
                SELECT po.warehouse_id
                  INTO v_warehouse_id
                  FROM public.purchase_orders po
                 WHERE po.id = NULLIF(v_row ->> 'purchase_order_id', '')::uuid;
                IF NOT FOUND THEN
                    RAISE EXCEPTION 'Warehouse scope parent Purchase Order not found'
                        USING ERRCODE = '42501';
                END IF;

            WHEN 'goods_receipt_items' THEN
                SELECT gr.warehouse_id
                  INTO v_warehouse_id
                  FROM public.goods_receipts gr
                 WHERE gr.id = NULLIF(v_row ->> 'goods_receipt_id', '')::uuid;
                IF NOT FOUND THEN
                    RAISE EXCEPTION 'Warehouse scope parent Goods Receipt not found'
                        USING ERRCODE = '42501';
                END IF;

            WHEN 'goods_receipt_units' THEN
                SELECT gr.warehouse_id
                  INTO v_warehouse_id
                  FROM public.goods_receipt_items gri
                  JOIN public.goods_receipts gr ON gr.id = gri.goods_receipt_id
                 WHERE gri.id = NULLIF(v_row ->> 'goods_receipt_item_id', '')::uuid;
                IF NOT FOUND THEN
                    RAISE EXCEPTION 'Warehouse scope parent Goods Receipt item not found'
                        USING ERRCODE = '42501';
                END IF;

            WHEN 'goods_receipt_unit_identifiers' THEN
                SELECT gr.warehouse_id
                  INTO v_warehouse_id
                  FROM public.goods_receipt_units gru
                  JOIN public.goods_receipt_items gri ON gri.id = gru.goods_receipt_item_id
                  JOIN public.goods_receipts gr ON gr.id = gri.goods_receipt_id
                 WHERE gru.id = NULLIF(v_row ->> 'goods_receipt_unit_id', '')::uuid;
                IF NOT FOUND THEN
                    RAISE EXCEPTION 'Warehouse scope parent Goods Receipt unit not found'
                        USING ERRCODE = '42501';
                END IF;

            WHEN 'product_unit_identifiers' THEN
                SELECT pu.warehouse_id
                  INTO v_warehouse_id
                  FROM public.product_units pu
                 WHERE pu.id = NULLIF(v_row ->> 'product_unit_id', '')::uuid;
                IF NOT FOUND THEN
                    RAISE EXCEPTION 'Warehouse scope parent product unit not found'
                        USING ERRCODE = '42501';
                END IF;
                IF v_warehouse_id IS NULL THEN CONTINUE; END IF;

            WHEN 'stock_opname_items' THEN
                SELECT s.warehouse_id
                  INTO v_warehouse_id
                  FROM public.stock_opname_sessions s
                 WHERE s.id = NULLIF(v_row ->> 'session_id', '')::uuid;
                IF NOT FOUND THEN
                    RAISE EXCEPTION 'Warehouse scope parent Stock Opname session not found'
                        USING ERRCODE = '42501';
                END IF;

            WHEN 'stock_opname_unit_counts' THEN
                SELECT s.warehouse_id
                  INTO v_warehouse_id
                  FROM public.stock_opname_items i
                  JOIN public.stock_opname_sessions s ON s.id = i.session_id
                 WHERE i.id = NULLIF(v_row ->> 'opname_item_id', '')::uuid;
                IF NOT FOUND THEN
                    RAISE EXCEPTION 'Warehouse scope parent Stock Opname item not found'
                        USING ERRCODE = '42501';
                END IF;

            ELSE
                RAISE EXCEPTION 'Warehouse scope trigger is not configured for table %', TG_TABLE_NAME
                    USING ERRCODE = '22023';
        END CASE;

        IF v_warehouse_id IS NULL THEN
            RAISE EXCEPTION 'Warehouse scope could not be resolved for table %', TG_TABLE_NAME
                USING ERRCODE = '42501';
        END IF;

        IF NOT public.has_warehouse_access(v_warehouse_id) THEN
            RAISE EXCEPTION 'Warehouse access denied for table %', TG_TABLE_NAME
                USING ERRCODE = '42501';
        END IF;
    END LOOP;

    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION private.enforce_warehouse_scope() IS
  'Enforces warehouse access while allowing warehouse_id to be NULL only for product_units in sold or in_transit states.';
