REVOKE ALL ON FUNCTION public.can_manage_warehouse_master() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_warehouse_history_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_warehouse_master() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_warehouse_history_access(uuid) TO authenticated, service_role;
COMMENT ON FUNCTION public.can_manage_warehouse_master() IS
'Warehouse master write access for Super Admin and Admin 1 only; callable by authenticated application users.';
COMMENT ON FUNCTION public.has_warehouse_history_access(uuid) IS
'Read-only historical access including inactive warehouses; callable by authenticated application users only.';