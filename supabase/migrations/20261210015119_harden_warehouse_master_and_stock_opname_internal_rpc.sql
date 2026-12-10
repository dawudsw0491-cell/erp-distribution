-- Keep warehouse master authorization aligned with the active-user boundary
-- used by the canonical permission helper.
CREATE OR REPLACE FUNCTION public.can_manage_warehouse_master()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT
    COALESCE((
      SELECT up.is_active
      FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
    ), FALSE)
    AND (
      public.is_owner()
      OR EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = (SELECT auth.uid())
          AND r.role_code = 'admin_1'
          AND r.is_active = TRUE
      )
    );
$function$;

COMMENT ON FUNCTION public.can_manage_warehouse_master() IS
'Warehouse master write access for active Super Admin and active Admin 1 users only.';

-- Reconciliation is an internal workflow step called by submit_stock_opname_review.
-- It must not be callable directly as an authenticated RPC, because reconciliation
-- is only valid as part of the review submission transaction.
REVOKE ALL ON FUNCTION public.reconcile_stock_opname(uuid)
FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.reconcile_stock_opname(uuid) IS
'Internal Stock Opname reconciliation step. Invoke through submit_stock_opname_review only.';
