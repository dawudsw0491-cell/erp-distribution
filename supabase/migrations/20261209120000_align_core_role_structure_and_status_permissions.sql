-- Align the active ERP role structure to three core roles.
-- Existing role UUIDs and user assignments are preserved.
-- Finance, Sales, Warehouse, and Auditor remain available but inactive.
UPDATE public.roles SET role_code='super_admin', role_name='Super Admin', description='Administrasi penuh seluruh sistem dan pengelolaan akses.' WHERE role_code='owner';
UPDATE public.roles SET role_code='admin_1', role_name='Admin 1', description='Pengawasan operasional, persetujuan transaksi, laporan, dan pengelolaan status master data.' WHERE role_code='manager';
UPDATE public.roles SET role_code='admin', role_name='Admin', description='Operasional harian, pengelolaan master data, supplier, dan pembelian.' WHERE role_code='purchasing';
UPDATE public.roles SET is_active=FALSE WHERE role_code IN ('finance','sales','warehouse','auditor') AND is_active IS DISTINCT FROM FALSE;
INSERT INTO public.permissions (permission_code, permission_name, module_name, description) VALUES ('master.manage_status','Mengelola Status Master Data','Master Data','Mengaktifkan dan menonaktifkan produk, SKU, pelanggan, dan warehouse.') ON CONFLICT (permission_code) DO NOTHING;
INSERT INTO public.role_permissions (role_id,permission_id) SELECT r.id,p.id FROM public.roles r CROSS JOIN public.permissions p WHERE r.role_code IN ('super_admin','admin_1') AND p.permission_code='master.manage_status' ON CONFLICT (role_id,permission_id) DO NOTHING;
CREATE OR REPLACE FUNCTION public.is_owner() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
SELECT COALESCE((SELECT up.is_active FROM public.user_profiles up WHERE up.id=(SELECT auth.uid())),FALSE)
AND EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id=(SELECT auth.uid()) AND r.role_code='super_admin' AND r.is_active=TRUE);
$function$;
CREATE OR REPLACE FUNCTION public.has_warehouse_access(target_warehouse_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
SELECT target_warehouse_id IS NOT NULL
AND EXISTS (SELECT 1 FROM public.warehouses w WHERE w.id=target_warehouse_id AND w.is_active=TRUE)
AND COALESCE((SELECT up.is_active FROM public.user_profiles up WHERE up.id=(SELECT auth.uid())),FALSE)
AND (public.is_owner()
OR EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id=(SELECT auth.uid()) AND r.is_active=TRUE AND r.role_code IN ('admin_1','admin','finance'))
OR EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id JOIN public.user_warehouse_access uwa ON uwa.user_id=ur.user_id WHERE ur.user_id=(SELECT auth.uid()) AND r.role_code='warehouse' AND r.is_active=TRUE AND uwa.warehouse_id=target_warehouse_id AND uwa.is_active=TRUE));
$function$;
CREATE OR REPLACE FUNCTION public.guard_master_data_status_change() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $function$
DECLARE required_permission text; allowed boolean;
BEGIN
  IF TG_TABLE_NAME='suppliers' THEN required_permission:='suppliers.manage_status'; ELSE required_permission:='master.manage_status'; END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.is_active IS DISTINCT FROM TRUE THEN
      allowed:=public.has_permission(required_permission);
      IF NOT COALESCE(allowed,FALSE) THEN RAISE EXCEPTION 'Permission denied: % is required to create inactive master data.',required_permission USING ERRCODE='42501'; END IF;
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.is_active IS DISTINCT FROM NEW.is_active THEN
    allowed:=public.has_permission(required_permission);
    IF NOT COALESCE(allowed,FALSE) THEN RAISE EXCEPTION 'Permission denied: % is required to change master data status.',required_permission USING ERRCODE='42501'; END IF;
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS trg_guard_status_customers ON public.customers;
CREATE TRIGGER trg_guard_status_customers BEFORE INSERT OR UPDATE OF is_active ON public.customers FOR EACH ROW EXECUTE FUNCTION public.guard_master_data_status_change();
DROP TRIGGER IF EXISTS trg_guard_status_products ON public.products;
CREATE TRIGGER trg_guard_status_products BEFORE INSERT OR UPDATE OF is_active ON public.products FOR EACH ROW EXECUTE FUNCTION public.guard_master_data_status_change();
DROP TRIGGER IF EXISTS trg_guard_status_product_variants ON public.product_variants;
CREATE TRIGGER trg_guard_status_product_variants BEFORE INSERT OR UPDATE OF is_active ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.guard_master_data_status_change();
DROP TRIGGER IF EXISTS trg_guard_status_warehouses ON public.warehouses;
CREATE TRIGGER trg_guard_status_warehouses BEFORE INSERT OR UPDATE OF is_active ON public.warehouses FOR EACH ROW EXECUTE FUNCTION public.guard_master_data_status_change();
DROP TRIGGER IF EXISTS trg_guard_status_suppliers ON public.suppliers;
CREATE TRIGGER trg_guard_status_suppliers BEFORE INSERT OR UPDATE OF is_active ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.guard_master_data_status_change();
COMMENT ON FUNCTION public.guard_master_data_status_change() IS 'Enforces dedicated status-management permissions for master data and supplier active flags.';
