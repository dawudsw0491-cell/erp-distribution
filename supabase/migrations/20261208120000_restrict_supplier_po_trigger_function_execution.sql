-- Trigger-only SECURITY DEFINER functions are not public RPC endpoints.
-- PostgreSQL does not require API roles to hold EXECUTE to fire an installed trigger.
REVOKE EXECUTE ON FUNCTION public.enforce_purchase_order_supplier_product_mapping() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_purchase_order_supplier_change() FROM PUBLIC, anon, authenticated;
