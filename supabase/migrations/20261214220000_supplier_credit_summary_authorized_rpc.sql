-- Expose supplier credit summary only to users authorized to view suppliers or purchasing.
create or replace function public.get_supplier_credit_summary(p_supplier_id uuid)
returns table (
 credit_limit numeric(18,2),
 credit_used numeric(18,2),
 credit_available numeric(18,2),
 accounts_payable numeric(18,2)
)
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not (public.has_permission('suppliers.view') or public.has_permission('purchasing.view')) then
   raise exception 'Permission denied';
 end if;
 return query
 select scs.credit_limit,scs.credit_used,scs.credit_available,scs.accounts_payable
 from public.supplier_credit_summary scs
 where scs.supplier_id=p_supplier_id;
end; $$;
revoke all on function public.get_supplier_credit_summary(uuid) from public,anon;
grant execute on function public.get_supplier_credit_summary(uuid) to authenticated;
