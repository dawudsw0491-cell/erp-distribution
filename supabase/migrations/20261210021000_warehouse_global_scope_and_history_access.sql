-- Warehouse governance: global operational scope for Admin/Admin 1, assignment scope for Warehouse users,
-- historical reads from inactive warehouses, and write protection for inactive warehouse destinations.

CREATE OR REPLACE FUNCTION public.can_manage_warehouse_master()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT public.is_owner()
    OR EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.user_id = (SELECT auth.uid())
        AND r.role_code = 'admin_1'
        AND r.is_active = TRUE
    );
$function$;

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
      SELECT 1 FROM public.warehouses w WHERE w.id = target_warehouse_id
    )
    AND COALESCE((
      SELECT up.is_active FROM public.user_profiles up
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

-- Admin and Admin 1 retain global operational access to active warehouses.
-- The helper deliberately remains active-only: all writes and operational scope checks
-- continue to reject inactive warehouses.
CREATE OR REPLACE FUNCTION public.has_warehouse_access(target_warehouse_id uuid)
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
        AND w.is_active = TRUE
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

-- Give Admin 1 full Warehouse master maintenance while keeping the shared
-- master-data status guard restrictive for other master-data tables.
CREATE OR REPLACE FUNCTION public.guard_master_data_status_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  required_permission text;
  can_manage_status boolean;
  can_update_record boolean;
BEGIN
  IF TG_TABLE_NAME = 'suppliers' THEN
    required_permission := 'suppliers.manage_status';
    can_update_record := public.has_permission('suppliers.update');
  ELSIF TG_TABLE_NAME = 'warehouses' THEN
    required_permission := 'master.manage_status';
    can_update_record := public.can_manage_warehouse_master();
  ELSE
    required_permission := 'master.manage_status';
    can_update_record := public.has_permission('master.update');
  END IF;

  can_manage_status := public.has_permission(required_permission);

  IF TG_OP = 'INSERT' THEN
    IF NEW.is_active IS DISTINCT FROM TRUE AND NOT COALESCE(can_manage_status, FALSE) THEN
      RAISE EXCEPTION 'Permission denied: % is required to create inactive master data.', required_permission
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.is_active IS DISTINCT FROM NEW.is_active
       AND NOT COALESCE(can_manage_status, FALSE) THEN
      RAISE EXCEPTION 'Permission denied: % is required to change master data status.', required_permission
        USING ERRCODE = '42501';
    END IF;

    IF NOT COALESCE(can_update_record, FALSE)
       AND COALESCE(can_manage_status, FALSE)
       AND (to_jsonb(OLD) - 'is_active') IS DISTINCT FROM (to_jsonb(NEW) - 'is_active') THEN
      RAISE EXCEPTION 'Permission denied: update permission is required to modify master data fields.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP POLICY IF EXISTS master_insert_warehouses ON public.warehouses;
CREATE POLICY master_insert_warehouses ON public.warehouses
FOR INSERT TO authenticated
WITH CHECK (public.can_manage_warehouse_master());

DROP POLICY IF EXISTS master_update_warehouses ON public.warehouses;
CREATE POLICY master_update_warehouses ON public.warehouses
FOR UPDATE TO authenticated
USING (public.can_manage_warehouse_master())
WITH CHECK (public.can_manage_warehouse_master());

DROP POLICY IF EXISTS master_delete_warehouses ON public.warehouses;
CREATE POLICY master_delete_warehouses ON public.warehouses
FOR DELETE TO authenticated
USING (public.can_manage_warehouse_master());

-- Historical read access is separate from operational/write access.
-- Rewrite only SELECT policies that currently depend on the active-only helper.
DO $migration$
DECLARE
  p record;
  v_qual text;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname, roles, qual, permissive
    FROM pg_policies
    WHERE schemaname = 'public'
      AND cmd = 'SELECT'
      AND qual ILIKE '%has_warehouse_access%'
  LOOP
    v_qual := replace(p.qual, 'has_warehouse_access(', 'has_warehouse_history_access(');
    EXECUTE format(
      'DROP POLICY %I ON %I.%I',
      p.policyname, p.schemaname, p.tablename
    );
    EXECUTE format(
      'CREATE POLICY %I ON %I.%I AS %s FOR SELECT TO %s USING (%s)',
      p.policyname,
      p.schemaname,
      p.tablename,
      CASE WHEN p.permissive = 'PERMISSIVE' THEN 'PERMISSIVE' ELSE 'RESTRICTIVE' END,
      (SELECT string_agg(quote_ident(x), ', ')
       FROM unnest(p.roles::text[]) AS x),
      v_qual
    );
  END LOOP;
END;
$migration$;

COMMENT ON FUNCTION public.has_warehouse_access(uuid) IS
'Operational access to active warehouses only. Use has_warehouse_history_access for SELECT-only historical visibility.';
COMMENT ON FUNCTION public.has_warehouse_history_access(uuid) IS
'Read-only historical access: includes inactive warehouses for global Admin/Admin 1/Finance and assigned Warehouse users.';
COMMENT ON FUNCTION public.can_manage_warehouse_master() IS
'Warehouse master write access for Super Admin and Admin 1 only.';
