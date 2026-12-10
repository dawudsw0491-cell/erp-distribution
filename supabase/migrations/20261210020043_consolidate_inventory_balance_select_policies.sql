DROP POLICY IF EXISTS sales_stock_visibility ON public.inventory_balances;
DROP POLICY IF EXISTS inventory_balances_select ON public.inventory_balances;

CREATE POLICY inventory_balances_select
ON public.inventory_balances
FOR SELECT
TO authenticated
USING (
  (
    public.has_permission('inventory.view')
    OR public.has_permission('sales.create')
  )
  AND public.has_warehouse_history_access(warehouse_id)
);

COMMENT ON POLICY inventory_balances_select ON public.inventory_balances IS
'Single read policy for Inventory and Sales stock visibility, scoped to warehouses available for historical reads.';
