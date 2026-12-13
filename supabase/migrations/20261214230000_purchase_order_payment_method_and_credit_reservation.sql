-- Add explicit cash/credit mode to PO creation and reserve credit limit atomically.
create or replace function public.create_purchase_order(
 p_supplier_id uuid,p_warehouse_id uuid,p_order_date date,p_expected_date date,
 p_notes text,p_items jsonb,p_shipping_cost numeric,p_payment_method text
) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_po_id uuid; v_credit_limit numeric(18,2); v_credit_used numeric(18,2);
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if not public.has_permission('purchasing.create') then raise exception 'Permission denied: purchasing.create'; end if;
 if p_payment_method not in ('cash','credit') then raise exception 'Metode pembayaran PO harus cash atau credit'; end if;
 perform 1 from public.suppliers where id=p_supplier_id and is_active=true for update;
 if not found then raise exception 'Supplier not found or inactive'; end if;
 v_po_id:=public.create_purchase_order(p_supplier_id,p_warehouse_id,p_order_date,p_expected_date,p_notes,p_items,p_shipping_cost);
 update public.purchase_orders set payment_method=p_payment_method where id=v_po_id;
 if p_payment_method='credit' then
   select credit_limit into v_credit_limit from public.suppliers where id=p_supplier_id;
   select credit_used into v_credit_used from public.supplier_credit_summary where supplier_id=p_supplier_id;
   if coalesce(v_credit_used,0)>coalesce(v_credit_limit,0) then
     raise exception 'Limit kredit pemasok tidak mencukupi. Pemakaian menjadi % dari limit %',v_credit_used,v_credit_limit;
   end if;
 end if;
 return v_po_id;
end; $$;
revoke all on function public.create_purchase_order(uuid,uuid,date,date,text,jsonb,numeric,text) from public,anon;
grant execute on function public.create_purchase_order(uuid,uuid,date,date,text,jsonb,numeric,text) to authenticated;
