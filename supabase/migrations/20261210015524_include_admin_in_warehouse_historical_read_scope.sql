CREATE OR REPLACE FUNCTION public.has_warehouse_history_access(target_warehouse_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT
    target_warehouse_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.warehouses w
      WHERE w.id = target_warehouse_id
    )
    AND COALESCE((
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
          AND r.is_active = TRUE
          AND r.role_code IN ('admin_1', 'admin', 'finance')
      )
      OR EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        JOIN public.user_warehouse_access uwa ON uwa.user_id = ur.user_id
        WHERE ur.user_id = (SELECT auth.uid())
          AND r.role_code = 'warehouse'
          AND r.is_active = TRUE
          AND uwa.warehouse_id = target_warehouse_id
          AND uwa.is_active = TRUE
      )
    );
$function$;

COMMENT ON FUNCTION public.has_warehouse_history_access(uuid) IS
'Read-only historical access: includes inactive warehouses for Super Admin, Admin 1, Admin, Finance and assigned Warehouse users.';
