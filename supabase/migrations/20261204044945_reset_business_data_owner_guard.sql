-- Reset only business-entered data. Preserve authentication, roles, permissions,
-- system configuration, audit/security history, and Indonesian reference geography.
create or replace function public.reset_business_data(p_requested_by uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_table text;
  v_count bigint;
  v_before jsonb := '{}'::jsonb;
  v_after jsonb := '{}'::jsonb;
  v_total bigint := 0;
  v_tables text[] := array[
    'product_categories',
    'brands',
    'products',
    'warehouses',
    'suppliers',
    'customers',
    'supplier_addresses',
    'supplier_contacts',
    'supplier_bank_accounts',
    'product_suppliers',
    'product_variants',
    'product_attributes',
    'product_attribute_values',
    'category_attribute_templates',
    'product_attribute_assignments',
    'product_variant_attribute_values',
    'sku_registry',
    'product_models',
    'product_units',
    'product_unit_identifiers',
    'inventory_movements',
    'inventory_balances',
    'inventory_valuation_logs',
    'purchase_orders',
    'purchase_order_items',
    'goods_receipts',
    'goods_receipt_items',
    'goods_receipt_units',
    'goods_receipt_unit_identifiers',
    'stock_opname_sessions',
    'stock_opname_items',
    'stock_opname_unit_counts',
    'user_warehouse_access',
    'sales_orders',
    'sales_order_items',
    'delivery_orders',
    'delivery_order_items',
    'sales_invoices',
    'sales_invoice_items',
    'sales_invoice_payments',
    'sales_order_item_units',
    'sales_returns',
    'sales_return_items',
    'company_profile',
    'import_indonesia_provinces',
    'import_indonesia_regencies'
  ];
begin
  if p_requested_by is null or not exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    join public.user_profiles up on up.id = ur.user_id
    where ur.user_id = p_requested_by
      and r.role_code = 'owner'
      and r.is_active = true
      and up.is_active = true
  ) then
    raise exception 'Active owner role required for database reset'
      using errcode = '42501';
  end if;

  foreach v_table in array v_tables loop
    execute format('select count(*) from public.%I', v_table) into v_count;
    v_before := v_before || jsonb_build_object(v_table, v_count);
    v_total := v_total + v_count;
  end loop;

  truncate table
  public.product_categories,
  public.brands,
  public.products,
  public.warehouses,
  public.suppliers,
  public.customers,
  public.supplier_addresses,
  public.supplier_contacts,
  public.supplier_bank_accounts,
  public.product_suppliers,
  public.product_variants,
  public.product_attributes,
  public.product_attribute_values,
  public.category_attribute_templates,
  public.product_attribute_assignments,
  public.product_variant_attribute_values,
  public.sku_registry,
  public.product_models,
  public.product_units,
  public.product_unit_identifiers,
  public.inventory_movements,
  public.inventory_balances,
  public.inventory_valuation_logs,
  public.purchase_orders,
  public.purchase_order_items,
  public.goods_receipts,
  public.goods_receipt_items,
  public.goods_receipt_units,
  public.goods_receipt_unit_identifiers,
  public.stock_opname_sessions,
  public.stock_opname_items,
  public.stock_opname_unit_counts,
  public.user_warehouse_access,
  public.sales_orders,
  public.sales_order_items,
  public.delivery_orders,
  public.delivery_order_items,
  public.sales_invoices,
  public.sales_invoice_items,
  public.sales_invoice_payments,
  public.sales_order_item_units,
  public.sales_returns,
  public.sales_return_items,
  public.company_profile,
  public.import_indonesia_provinces,
  public.import_indonesia_regencies
  restart identity;

  foreach v_table in array v_tables loop
    execute format('select count(*) from public.%I', v_table) into v_count;
    v_after := v_after || jsonb_build_object(v_table, v_count);
    if v_count <> 0 then
      raise exception 'Reset verification failed for table %', v_table;
    end if;
  end loop;

  return jsonb_build_object(
    'status', 'completed',
    'deleted_total', v_total,
    'deleted_counts', v_before,
    'remaining_counts', v_after,
    'tables_reset', to_jsonb(v_tables)
  );
end;
$function$;

revoke all on function public.reset_business_data(uuid) from public;
revoke all on function public.reset_business_data(uuid) from anon;
revoke all on function public.reset_business_data(uuid) from authenticated;
grant execute on function public.reset_business_data(uuid) to service_role;
