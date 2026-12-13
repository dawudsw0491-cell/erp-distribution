-- Purchasing flow: PO is active immediately; Goods Receipt posts atomically on save.
-- No approval/confirmation action is required after the user records actual received goods.

DO $migration$
DECLARE
  v_def text;
BEGIN
  -- New Purchase Orders are active immediately after their validated creation.
  v_def := pg_get_functiondef('public.create_purchase_order(uuid,uuid,date,date,text,jsonb,numeric)'::regprocedure);
  IF position('        ''draft'',' in v_def) > 0 THEN
    v_def := replace(v_def, '        ''draft'',', '        ''approved'',');
  ELSIF position('        ''approved'',' in v_def) = 0 THEN
    RAISE EXCEPTION 'Unexpected create_purchase_order status implementation';
  END IF;
  EXECUTE v_def;

  -- Purchasing creation permission replaces approval permission for receipt posting.
  v_def := pg_get_functiondef('public.post_goods_receipt(uuid)'::regprocedure);
  v_def := replace(v_def, 'public.has_permission(''purchasing.approve'')', 'public.has_permission(''purchasing.create'')');
  v_def := replace(v_def,
    'v_po.status NOT IN (''approved'', ''partially_received'')',
    'v_po.status NOT IN (''draft'', ''approved'', ''partially_received'')');
  EXECUTE v_def;

  v_def := pg_get_functiondef('public.post_inventory_movement(uuid,numeric)'::regprocedure);
  v_def := replace(v_def, 'public.has_permission(''purchasing.approve'')', 'public.has_permission(''purchasing.create'')');
  EXECUTE v_def;

  v_def := pg_get_functiondef('public.post_inventory_movement_unlocked(uuid,numeric)'::regprocedure);
  v_def := replace(v_def, 'public.has_permission(''purchasing.approve'')', 'public.has_permission(''purchasing.create'')');
  EXECUTE v_def;

  -- Purchase movements are created only through the Goods Receipt workflow.
  v_def := pg_get_functiondef('public.create_inventory_movement(uuid,uuid,character varying,numeric,character varying,uuid,character varying,character varying,text)'::regprocedure);
  v_def := replace(v_def,
    'IF NOT public.has_permission(''inventory.update'') THEN',
    'IF NOT (public.has_permission(''inventory.update'') OR (p_movement_type = ''purchase'' AND public.has_permission(''purchasing.create''))) THEN');
  v_def := replace(v_def,
    'p_movement_type NOT IN (''adjustment'', ''status_change'')',
    'p_movement_type NOT IN (''adjustment'', ''status_change'', ''purchase'')');
  v_def := replace(v_def,
    E'ELSIF v_tracking_type = ''imei'' THEN\n      IF p_product_unit_id IS NOT NULL THEN\n        RAISE EXCEPTION\n          ''Adjustment unit IMEI individual tidak boleh melalui mutasi agregat. Gunakan workflow unit khusus.'';\n      END IF;\n\n      IF p_quantity_delta <> TRUNC(p_quantity_delta) THEN\n        RAISE EXCEPTION ''Mutasi IMEI agregat harus menggunakan bilangan bulat.'';\n      END IF;\n    ELSIF v_tracking_type = ''serial'' THEN\n      RAISE EXCEPTION\n        ''Adjustment serial individual tidak tersedia melalui mutasi agregat. Gunakan workflow unit khusus.'';',
    E'ELSIF v_tracking_type = ''imei'' THEN\n      IF p_product_unit_id IS NOT NULL AND p_movement_type <> ''purchase'' THEN\n        RAISE EXCEPTION ''Unit IMEI individual hanya boleh dibuat melalui Goods Receipt.'';\n      END IF;\n      IF p_product_unit_id IS NOT NULL AND ABS(p_quantity_delta) <> 1 THEN\n        RAISE EXCEPTION ''Movement unit IMEI individual harus satu unit.'';\n      END IF;\n      IF p_product_unit_id IS NULL AND p_quantity_delta <> TRUNC(p_quantity_delta) THEN\n        RAISE EXCEPTION ''Mutasi IMEI agregat harus menggunakan bilangan bulat.'';\n      END IF;\n    ELSIF v_tracking_type = ''serial'' THEN\n      IF p_movement_type <> ''purchase'' OR p_product_unit_id IS NULL OR ABS(p_quantity_delta) <> 1 THEN\n        RAISE EXCEPTION ''Unit serial hanya boleh dibuat satu pergerakan melalui Goods Receipt.'';\n      END IF;');
  EXECUTE v_def;

  -- The Goods Receipt and its inventory posting share one PostgreSQL transaction.
  v_def := pg_get_functiondef('public.create_goods_receipt(uuid,date,text,jsonb)'::regprocedure);
  IF position('    PERFORM public.post_goods_receipt(v_receipt_id);' in v_def) = 0 THEN
    IF position('    RETURN v_receipt_id;' in v_def) = 0 THEN
      RAISE EXCEPTION 'Unexpected create_goods_receipt implementation';
    END IF;
    v_def := replace(v_def,
      '    RETURN v_receipt_id;',
      '    PERFORM public.post_goods_receipt(v_receipt_id);' || E'\n\n    RETURN v_receipt_id;');
  END IF;
  EXECUTE v_def;

  -- Remove approval terminology from posting permission failures.
  v_def := pg_get_functiondef('public.post_goods_receipt(uuid)'::regprocedure);
  v_def := replace(v_def, 'Permission denied: purchasing.approve', 'Permission denied: purchasing.create');
  EXECUTE v_def;

  v_def := pg_get_functiondef('public.post_inventory_movement(uuid,numeric)'::regprocedure);
  v_def := replace(v_def, 'Permission denied: inventory, sales or purchasing approval required.', 'Permission denied: inventory, sales or purchasing permission required.');
  EXECUTE v_def;

  v_def := pg_get_functiondef('public.post_inventory_movement_unlocked(uuid,numeric)'::regprocedure);
  v_def := replace(v_def, 'Movement purchase hanya dapat diposting melalui Goods Receipt yang valid oleh approver Purchasing.', 'Movement purchase hanya dapat diposting melalui Goods Receipt yang valid oleh pengguna Purchasing yang berwenang.');
  EXECUTE v_def;

  -- Existing draft PO records are treated as active and may be cancelled before any GR.
  v_def := pg_get_functiondef('public.cancel_purchase_order(uuid,text)'::regprocedure);
  v_def := replace(v_def,
    'IF v_po.status <> ''approved'' THEN',
    'IF v_po.status NOT IN (''draft'', ''approved'') THEN');
  v_def := replace(v_def,
    'Hanya PO berstatus approved yang dapat dibatalkan. Status saat ini: %',
    'Hanya PO aktif yang belum memiliki penerimaan dapat dibatalkan. Status saat ini: %');
  EXECUTE v_def;

  -- Approval/posting RPCs are no longer directly callable by application users.
  REVOKE EXECUTE ON FUNCTION public.approve_purchase_order(uuid) FROM PUBLIC, anon, authenticated;
  REVOKE EXECUTE ON FUNCTION public.reject_purchase_order(uuid,text) FROM PUBLIC, anon, authenticated;
  REVOKE EXECUTE ON FUNCTION public.post_goods_receipt(uuid) FROM PUBLIC, anon, authenticated;
END
$migration$;
