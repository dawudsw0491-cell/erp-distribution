-- Correct supplier credit aggregation and execute payment writes through a permission-checked RPC.
create or replace view public.supplier_credit_summary with (security_invoker=true) as
with gr_items as (
  select gr.id, gr.supplier_id, po.payment_method,
         coalesce(sum(gri.line_total),0)::numeric(18,2) as received_total
  from public.goods_receipts gr
  join public.purchase_orders po on po.id=gr.purchase_order_id
  left join public.goods_receipt_items gri on gri.goods_receipt_id=gr.id
  where gr.status='posted'
  group by gr.id,gr.supplier_id,po.payment_method
),
gr_totals as (
  select gi.*,
         coalesce((select sum(sp.amount) from public.supplier_payments sp where sp.goods_receipt_id=gi.id),0)::numeric(18,2) as paid_total
  from gr_items gi
),
po_commitments as (
  select po.id,po.supplier_id,po.payment_method,
         greatest(po.grand_total-coalesce(sum(case when gr.status='posted' then gri.line_total else 0 end),0),0)::numeric(18,2) as unreceived_commitment
  from public.purchase_orders po
  left join public.goods_receipts gr on gr.purchase_order_id=po.id
  left join public.goods_receipt_items gri on gri.goods_receipt_id=gr.id
  where po.status not in ('cancelled','rejected')
  group by po.id,po.supplier_id,po.payment_method,po.grand_total
),
supplier_usage as (
  select s.id as supplier_id,
    coalesce((select sum(greatest(gt.received_total-gt.paid_total,0)) from gr_totals gt where gt.supplier_id=s.id and gt.payment_method='credit'),0)
    + coalesce((select sum(pc.unreceived_commitment) from po_commitments pc where pc.supplier_id=s.id and pc.payment_method='credit'),0) as credit_used,
    coalesce((select sum(greatest(gt.received_total-gt.paid_total,0)) from gr_totals gt where gt.supplier_id=s.id and gt.payment_method='credit'),0) as accounts_payable
  from public.suppliers s
)
select s.id as supplier_id,s.credit_limit::numeric(18,2) as credit_limit,
       su.credit_used::numeric(18,2) as credit_used,
       greatest(s.credit_limit-su.credit_used,0)::numeric(18,2) as credit_available,
       su.accounts_payable::numeric(18,2) as accounts_payable
from public.suppliers s join supplier_usage su on su.supplier_id=s.id;
grant select on public.supplier_credit_summary to authenticated;

create or replace function public.record_supplier_payment(
 p_goods_receipt_id uuid,p_payment_date date,p_amount numeric,p_payment_method text,
 p_reference_number text default null,p_notes text default null
) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 v_user uuid:=auth.uid(); v_supplier uuid; v_po_method text; v_due numeric(18,2);
 v_payment_id uuid; v_number text;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if not public.has_permission('purchasing.create') then raise exception 'Permission denied: purchasing.create'; end if;
 if p_payment_date is null or p_amount is null or p_amount<=0 then raise exception 'Tanggal dan nominal pembayaran wajib valid'; end if;
 if p_payment_method not in ('cash','bank_transfer','other') then raise exception 'Metode pembayaran tidak valid'; end if;
 select gr.supplier_id,po.payment_method into v_supplier,v_po_method
 from public.goods_receipts gr join public.purchase_orders po on po.id=gr.purchase_order_id
 where gr.id=p_goods_receipt_id and gr.status='posted' for update of gr;
 if not found then raise exception 'GR posted tidak ditemukan'; end if;
 if v_po_method<>'credit' then raise exception 'Pembelian cash tidak memiliki piutang'; end if;
 select greatest(coalesce(sum(gri.line_total),0)-
   coalesce((select sum(sp.amount) from public.supplier_payments sp where sp.goods_receipt_id=p_goods_receipt_id),0),0)
 into v_due from public.goods_receipt_items gri where gri.goods_receipt_id=p_goods_receipt_id;
 if p_amount>v_due then raise exception 'Pembayaran melebihi sisa piutang'; end if;
 v_number:='SP-'||to_char(current_date,'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
 insert into public.supplier_payments(payment_number,supplier_id,goods_receipt_id,payment_date,amount,payment_method,reference_number,notes,created_by)
 values(v_number,v_supplier,p_goods_receipt_id,p_payment_date,p_amount,p_payment_method,nullif(trim(p_reference_number),''),nullif(trim(p_notes),''),v_user)
 returning id into v_payment_id;
 return v_payment_id;
end; $$;
revoke all on function public.record_supplier_payment(uuid,date,numeric,text,text,text) from public,anon;
grant execute on function public.record_supplier_payment(uuid,date,numeric,text,text,text) to authenticated;
