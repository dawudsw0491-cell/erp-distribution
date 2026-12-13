-- Reserve only the unreceived PO item value. Supplier freight is not a received-item payable.
create or replace view public.supplier_credit_summary with (security_invoker=true) as
with gr_items as (
  select gr.id,gr.supplier_id,po.payment_method,
         coalesce(sum(gri.line_total),0)::numeric(18,2) received_total
  from public.goods_receipts gr
  join public.purchase_orders po on po.id=gr.purchase_order_id
  left join public.goods_receipt_items gri on gri.goods_receipt_id=gr.id
  where gr.status='posted'
  group by gr.id,gr.supplier_id,po.payment_method
),
gr_totals as (
  select gi.*,
         coalesce((select sum(sp.amount) from public.supplier_payments sp where sp.goods_receipt_id=gi.id),0)::numeric(18,2) paid_total
  from gr_items gi
),
po_item_totals as (
  select poi.purchase_order_id,
         greatest(sum(poi.line_total)-coalesce(sum(received.received_total),0),0)::numeric(18,2) unreceived_commitment
  from public.purchase_order_items poi
  left join lateral (
    select sum(gri.line_total)::numeric(18,2) received_total
    from public.goods_receipt_items gri
    join public.goods_receipts gr on gr.id=gri.goods_receipt_id and gr.status='posted'
    where gri.purchase_order_item_id=poi.id
  ) received on true
  group by poi.purchase_order_id
),
po_commitments as (
  select po.id,po.supplier_id,po.payment_method,
         coalesce(pit.unreceived_commitment,0)::numeric(18,2) unreceived_commitment
  from public.purchase_orders po
  left join po_item_totals pit on pit.purchase_order_id=po.id
  where po.status not in ('cancelled','rejected')
),
supplier_usage as (
 select s.id supplier_id,
   coalesce((select sum(greatest(gt.received_total-gt.paid_total,0)) from gr_totals gt where gt.supplier_id=s.id and gt.payment_method='credit'),0)
   + coalesce((select sum(pc.unreceived_commitment) from po_commitments pc where pc.supplier_id=s.id and pc.payment_method='credit'),0) credit_used,
   coalesce((select sum(greatest(gt.received_total-gt.paid_total,0)) from gr_totals gt where gt.supplier_id=s.id and gt.payment_method='credit'),0) accounts_payable
 from public.suppliers s
)
select s.id supplier_id,s.credit_limit::numeric(18,2) credit_limit,
       su.credit_used::numeric(18,2) credit_used,
       greatest(s.credit_limit-su.credit_used,0)::numeric(18,2) credit_available,
       su.accounts_payable::numeric(18,2) accounts_payable
from public.suppliers s join supplier_usage su on su.supplier_id=s.id;
grant select on public.supplier_credit_summary to authenticated;
