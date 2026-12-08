CREATE OR REPLACE FUNCTION public.set_supplier_primary_bank_account(
  p_supplier_id uuid,
  p_bank_account_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_target_active boolean;
  v_result_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.has_permission('suppliers.manage_bank') THEN
    RAISE EXCEPTION 'Permission denied'
      USING ERRCODE = '42501';
  END IF;

  IF p_supplier_id IS NULL OR p_bank_account_id IS NULL THEN
    RAISE EXCEPTION 'Supplier ID and bank account ID are required'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_supplier_id::text, 0)
  );

  PERFORM 1
  FROM public.suppliers
  WHERE id = p_supplier_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Supplier not found'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT is_active
  INTO v_target_active
  FROM public.supplier_bank_accounts
  WHERE id = p_bank_account_id
    AND supplier_id = p_supplier_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bank account not found for this supplier'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_target_active THEN
    RAISE EXCEPTION 'Inactive bank account cannot be set as primary'
      USING ERRCODE = '23514';
  END IF;

  UPDATE public.supplier_bank_accounts
  SET is_primary = false,
      updated_at = pg_catalog.now()
  WHERE supplier_id = p_supplier_id
    AND is_primary = true
    AND id <> p_bank_account_id;

  UPDATE public.supplier_bank_accounts
  SET is_primary = true,
      updated_at = pg_catalog.now()
  WHERE id = p_bank_account_id
    AND supplier_id = p_supplier_id
  RETURNING id INTO v_result_id;

  RETURN v_result_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.set_supplier_primary_bank_account(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_supplier_primary_bank_account(uuid, uuid) TO authenticated;
