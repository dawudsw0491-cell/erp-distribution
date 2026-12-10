-- Warehouse audit remediation: allow dedicated status managers to update only is_active.
-- Normal master.update users retain their existing full-row update capability.
DROP POLICY IF EXISTS master_update_warehouses ON public.warehouses;
CREATE POLICY master_update_warehouses
ON public.warehouses
FOR UPDATE
TO authenticated
USING (
  public.has_permission('master.update')
  OR public.has_permission('master.manage_status')
  OR public.is_owner()
)
WITH CHECK (
  public.has_permission('master.update')
  OR public.has_permission('master.manage_status')
  OR public.is_owner()
);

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

DROP TRIGGER IF EXISTS trg_guard_status_warehouses ON public.warehouses;
CREATE TRIGGER trg_guard_status_warehouses
BEFORE INSERT OR UPDATE ON public.warehouses
FOR EACH ROW EXECUTE FUNCTION public.guard_master_data_status_change();

COMMENT ON POLICY master_update_warehouses ON public.warehouses IS
'Allows master.update users to edit warehouse records and master.manage_status users to change only is_active; trigger enforces column scope.';
