import StatusBadge from "@/components/ui/status-badge";
import Link from "next/link";
import { UserRound } from "lucide-react";
import {notFound,redirect} from "next/navigation";
import {connection} from "next/server";
import ErpSidebar from "@/components/layout/erp-sidebar";
import ProductBackButton from "@/app/products/product-back-button";
import {getAuthorizationContext} from "@/lib/auth/authorization";
import {cancelSalesOrderAction,completeDeliveryOrderAction,cancelDeliveryOrderAction} from "../actions";
import DeliveryOrderComposer from "./delivery-order-composer";

export const instant = false;

export const metadata={title:"Detail Penjualan | HEXA CORE ERP"};

const statusLabels:Record<string,string>={draft:"Draft",confirmed:"Dikonfirmasi",partially_delivered:"Terkirim Sebagian",delivered:"Selesai",partially_returned:"Retur Sebagian",returned:"Diretur",cancelled:"Dibatalkan"};
export default async function SalesDetailPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{error?:string;created?:string;updated?:string;confirmed?:string;cancelled?:string;posted?:string;do_cancelled?:string}>}) {
 await connection();
 const {id}=await params, notice=await searchParams;
 const {supabase,user,profile,authorized}=await getAuthorizationContext("sales.view");
 if(!user) redirect("/login");
 if(!profile||!authorized) redirect("/sales?error=permission_denied");
 const {data:order,error}=await supabase.from("sales_orders").select("id,sales_order_number,order_date,status,notes,subtotal,payment_scheme,payment_due_date,cancellation_reason,customer_id,warehouse_id,customers(customer_code,customer_name),warehouses(warehouse_code,warehouse_name)").eq("id",id).maybeSingle();
 if(error){console.error("Sales detail query failed",error);return <div className="p-8">Gagal memuat detail penjualan.</div>;}
 if(!order) notFound();
 const [linesResult,fulfillmentResult,deliveriesResult,createPermission,unitsPermission]=await Promise.all([
  supabase.from("sales_order_items").select("id,product_id,product_variant_id,quantity,unit_price,products(product_name,tracking_type),product_variants(variant_sku,variant_name)").eq("sales_order_id",id).order("created_at"),
  supabase.from("sales_order_line_fulfillment").select("sales_order_item_id,ordered_quantity,delivered_quantity,outstanding_quantity").eq("sales_order_id",id),
  supabase.from("delivery_orders").select("id,delivery_order_number,delivery_date,status,posted_at,cancellation_reason,delivery_order_items(id,sales_order_item_id,quantity,product_unit_id,inventory_movement_id)").eq("sales_order_id",id).order("created_at",{ascending:false}),
  supabase.rpc("has_permission",{required_permission:"sales.create"}),
  supabase.rpc("has_permission",{required_permission:"inventory.view"}),
 ]);
 if(linesResult.error||fulfillmentResult.error||deliveriesResult.error){
  console.error("Sales detail relation query failed",{lines:linesResult.error,fulfillment:fulfillmentResult.error,deliveries:deliveriesResult.error});
  return <div className="min-h-screen bg-slate-100 p-8"><p className="rounded-lg border border-red-200 bg-white p-5 text-sm text-red-700">Detail penjualan tidak dapat dimuat lengkap. Tidak ada data transaksi yang diubah. Periksa izin baca dan relasi database.</p></div>;
 }
 const lines=linesResult.data??[], fulfillment=fulfillmentResult.data??[];
 const serializedVariantIds=[...new Set(lines.filter((line)=>{const product=Array.isArray(line.products)?line.products[0]:line.products;return product?.tracking_type==="serial"||product?.tracking_type==="imei";}).map((line)=>line.product_variant_id).filter((value):value is string=>Boolean(value)))];
 const [soUnitsResult,unitsResult]=await Promise.all([
  lines.length?supabase.from("sales_order_item_units").select("sales_order_item_id,product_unit_id,product_units(id,unit_code,unit_status,product_unit_identifiers(identifier_type,identifier_value))").in("sales_order_item_id",lines.map(x=>x.id)):Promise.resolve({data:[],error:null}),
  unitsPermission.data===true&&serializedVariantIds.length?supabase.from("product_units").select("id,product_variant_id,unit_code,unit_status").eq("warehouse_id",order.warehouse_id).eq("unit_status","available").in("product_variant_id",serializedVariantIds):Promise.resolve({data:[],error:null})
 ]);
 if(soUnitsResult.error){console.error("Sales Order unit mapping query failed",soUnitsResult.error);return <div className="p-8 text-red-700">Identitas unit Sales Order gagal dimuat.</div>;}
 const deliveryUnitIds=[...new Set((deliveriesResult.data??[]).flatMap((delivery)=>(delivery.delivery_order_items??[]).map((item)=>item.product_unit_id).filter((value):value is string=>Boolean(value))))];
 const deliveryUnitsResult=deliveryUnitIds.length
  ? await supabase.from("product_units").select("id,product_variant_id,unit_code,unit_status,product_unit_identifiers(identifier_type,identifier_value)").in("id",deliveryUnitIds)
  : {data:[],error:null};
 if(deliveryUnitsResult.error){
  console.error("Delivery Order unit identifiers query failed",deliveryUnitsResult.error);
 }
 const identifierText=(unit:{unit_code:string|null;product_unit_identifiers?:{identifier_type:string;identifier_value:string}[]}|null|undefined)=>{
  if(!unit)return "—";
  const identifiers=(unit.product_unit_identifiers??[]).slice().sort((a,b)=>{
   const rank=(value:string)=>value==="IMEI_1"?0:value==="IMEI_2"?1:value==="SERIAL_NUMBER"?2:3;
   return rank(a.identifier_type)-rank(b.identifier_type);
  }).map((item)=>item.identifier_value.trim()).filter(Boolean);
  return identifiers.join(" / ")||unit.unit_code||"—";
 };
 const customer=Array.isArray(order.customers)?order.customers[0]:order.customers;
 const warehouse=Array.isArray(order.warehouses)?order.warehouses[0]:order.warehouses;
 const outstanding=new Map(fulfillment.map((f)=>[f.sales_order_item_id,Number(f.outstanding_quantity)]));
 const units=(unitsResult.data??[]).map((u)=>({id:u.id,product_variant_id:u.product_variant_id,unit_code:u.unit_code??u.id.slice(0,8)}));
 const selectedUnitsByLine:Record<string,string[]>={};
 const soUnitIdentityByLine:Record<string,string[]>={};
 for(const row of soUnitsResult.data??[]){
  const unit=Array.isArray(row.product_units)?row.product_units[0]:row.product_units;
  if(unit?.unit_status==="available")selectedUnitsByLine[row.sales_order_item_id]=[...(selectedUnitsByLine[row.sales_order_item_id]??[]),row.product_unit_id];
  if(unit)soUnitIdentityByLine[row.sales_order_item_id]=[...(soUnitIdentityByLine[row.sales_order_item_id]??[]),identifierText(unit)];
 }
 const deliveryUnitMap=new Map((deliveryUnitsResult.data??[]).map((unit)=>[unit.id,unit]));
 const lineModels=lines.map((line)=>({id:line.id,product_variant_id:line.product_variant_id,product_name:(Array.isArray(line.products)?line.products[0]:line.products)?.product_name??"Produk",variant_sku:(Array.isArray(line.product_variants)?line.product_variants[0]:line.product_variants)?.variant_sku??"—",variant_name:(Array.isArray(line.product_variants)?line.product_variants[0]:line.product_variants)?.variant_name??"",tracking_type:(Array.isArray(line.products)?line.products[0]:line.products)?.tracking_type??"quantity",ordered:Number(line.quantity),delivered:Number(fulfillment.find((f)=>f.sales_order_item_id===line.id)?.delivered_quantity??0),outstanding:Number(outstanding.get(line.id)??0),unit_price:Number(line.unit_price)}));
 const canCreate=createPermission.data===true;
 const requiresUnitLookup=lineModels.some((l)=>l.tracking_type==="serial"||l.tracking_type==="imei");
 const canLoadUnits=unitsPermission.data===true&&!unitsResult.error;
 const money=(v:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(v);
 return <div className="min-h-screen bg-slate-100 md:flex"><ErpSidebar activePath="/sales"/><main className="hexa-sales-module min-w-0 flex-1 p-4 md:p-8"><div className="mx-auto max-w-7xl space-y-6">
 <header className="flex flex-wrap items-start justify-between gap-4"><div><div className="hexa-submodule-title-row"><ProductBackButton href="/sales" label="Kembali ke Penjualan" /><h1 className="hexa-primary-title hexa-page-title-person flex items-center gap-4 text-2xl font-bold"><UserRound aria-hidden="true" className="h-5 w-5 shrink-0 text-slate-600" strokeWidth={2.2}/><span>{order.sales_order_number}</span></h1></div><p className="mt-1 text-sm text-slate-600">{customer?.customer_name??"—"} · {warehouse?.warehouse_name??"—"} · {new Date(order.order_date).toLocaleDateString("id-ID")}</p></div><StatusBadge status={order.status} label={statusLabels[order.status]??order.status} /></header>
 {notice.error&&<p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{notice.error==="cancel_do_invoice_active"?"DO tidak dapat dibatalkan karena masih memiliki invoice aktif. Void invoice terlebih dahulu.":notice.error==="cancel_do_unit_moved"?"DO tidak dapat dibatalkan otomatis karena unit serial sudah mengalami pergerakan lain. Periksa histori unit.":notice.error==="cancel_do_reversal_blocked"?"Reversal stok dihentikan karena histori movement atau valuasi tidak konsisten. Tidak ada perubahan transaksi yang disimpan.":`Aksi gagal: ${notice.error}. Periksa status transaksi, izin, dan stok.`}</p>}
 {(notice.created||notice.updated||notice.confirmed||notice.cancelled||notice.posted||notice.do_cancelled)&&<p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">Perubahan berhasil disimpan.</p>}
 <section className="rounded-xl border bg-white p-5"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Detail Penjualan</h2><div className="flex items-center gap-3"><strong>{money(Number(order.subtotal??0))}</strong>{order.status==="draft"&&canCreate&&<Link href={`/sales/${id}/edit`} className="rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700">Edit Draft</Link>}</div></div><div className="mt-4 mb-4 grid gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-2"><div><p className="text-xs text-slate-500">Skema Pembayaran</p><p className="font-semibold">{order.payment_scheme==="cash"?"Cash / Tunai":order.payment_scheme==="bank_transfer"?"Transfer Bank":order.payment_scheme==="credit"?"Kredit / Termin":"Belum ditentukan"}</p></div><div><p className="text-xs text-slate-500">Jatuh Tempo</p><p className="font-semibold">{order.payment_scheme==="credit"?(order.payment_due_date??"Belum ditentukan"):"Hari yang sama dengan invoice"}</p></div></div><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[1100px] text-left text-sm"><thead className="bg-slate-50"><tr><th className="px-3 py-2 text-center align-middle">Produk</th><th className="px-3 py-2 text-center align-middle">SKU Varian</th><th className="px-3 py-2 text-center align-middle">Tracking</th><th className="px-3 py-2 text-center align-middle">IMEI / Serial Terpilih</th><th className="px-3 py-2 text-center align-middle">Dipesan</th><th className="px-3 py-2 text-center align-middle">Terkirim</th><th className="px-3 py-2 text-center align-middle">Sisa</th><th className="px-3 py-2 text-center align-middle">Harga</th></tr></thead><tbody className="divide-y">{lineModels.map((l)=><tr key={l.id}><td className="px-3 py-2 text-center align-middle"><p className="font-semibold">{l.product_name}</p><p className="text-xs text-slate-500">{l.variant_name||"—"}</p></td><td className="px-3 py-2 text-center align-middle font-medium">{l.variant_sku}</td><td className="px-3 py-2 text-center align-middle">{l.tracking_type}</td><td className="px-3 py-2 text-center align-middle">{(soUnitIdentityByLine[l.id]??[]).length?<div className="space-y-1">{(soUnitIdentityByLine[l.id]??[]).map((identity,index)=><p key={`${l.id}-unit-${index}`} className="font-mono text-xs break-all">{identity}</p>)}</div>:l.tracking_type==="quantity"?<span className="text-xs text-slate-400">Tidak menggunakan IMEI / Serial</span>:<span className="text-xs text-amber-700">Belum dialokasikan</span>}</td><td className="px-3 py-2 text-center align-middle">{l.ordered}</td><td className="px-3 py-2 text-center align-middle">{l.delivered}</td><td className="px-3 py-2 text-center font-semibold align-middle">{l.outstanding}</td><td className="px-3 py-2 text-center align-middle">{money(l.unit_price)}</td></tr>)}</tbody></table></div>{order.notes&&<p className="mt-4 text-sm text-slate-600">Catatan: {order.notes}</p>}{order.status==="cancelled"&&order.cancellation_reason&&<p className="mt-3 text-xs font-medium text-red-700">Alasan pembatalan: {order.cancellation_reason}</p>}</section>
 {canCreate&&["draft","confirmed"].includes(order.status)&&<form action={cancelSalesOrderAction} className="flex w-fit flex-col items-start gap-2"><input type="hidden" name="sales_order_id" value={id}/><input name="cancellation_reason" required minLength={5} placeholder="Alasan pembatalan SO" className="!w-40 !min-w-0 !max-w-[160px] rounded-lg border border-slate-300 px-3 py-2 text-xs"/><button type="submit" className="inline-flex w-fit items-center justify-center rounded-lg border border-rose-300/80 !bg-gradient-to-b !from-rose-500 !via-red-600 !to-red-700 px-5 py-2.5 text-sm font-bold !text-white shadow-[0_4px_10px_rgba(190,18,48,0.28)] transition hover:brightness-105">Batalkan SO</button></form>}
 {canCreate&&["confirmed","partially_delivered"].includes(order.status)&&lineModels.some((l)=>l.outstanding>0)&&requiresUnitLookup&&!canLoadUnits&&<p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Izin inventory.view diperlukan untuk membaca Product Unit. Pengiriman produk IMEI/serial belum dapat disusun dengan aman.</p>}
 {canCreate&&["confirmed","partially_delivered"].includes(order.status)&&lineModels.some((l)=>l.outstanding>0)&&(!requiresUnitLookup||canLoadUnits)&&<DeliveryOrderComposer salesOrderId={id} lines={lineModels.filter((l)=>l.outstanding>0)} units={units} selectedUnitsByLine={selectedUnitsByLine}/>}
 <section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Delivery Order</h2>{!deliveriesResult.data?.length?<p className="mt-3 text-sm text-slate-500">Belum ada Delivery Order.</p>:<div className="mt-3 space-y-3">{deliveriesResult.data.map((d)=><div key={d.id} className="rounded-lg border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{d.delivery_order_number}</p><p className="mt-1 text-xs text-slate-500">{d.delivery_date}</p></div><StatusBadge status={d.status==="posted"?"delivered":d.status} label={d.status==="posted"?"Selesai":d.status==="draft"?"Draft":d.status==="cancelled"?"Dibatalkan":d.status} /></div>{d.status==="draft"&&canCreate?<div className="mt-3 flex flex-wrap items-center justify-end gap-2"><form action={completeDeliveryOrderAction}><input type="hidden" name="delivery_order_id" value={d.id}/><input type="hidden" name="sales_order_id" value={id}/><button className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">Selesaikan Pengiriman</button></form><form action={cancelDeliveryOrderAction} className="hexa-do-cancel-form"><input type="hidden" name="delivery_order_id" value={d.id}/><input type="hidden" name="sales_order_id" value={id}/><input name="cancellation_reason" required minLength={5} maxLength={500} placeholder="Alasan pembatalan DO (wajib)" className="hexa-do-cancel-reason"/><button type="submit" className="hexa-do-cancel-button">Batalkan DO</button></form></div>:d.status==="posted"&&canCreate?<form action={cancelDeliveryOrderAction} className="hexa-do-cancel-form mt-3"><input type="hidden" name="delivery_order_id" value={d.id}/><input type="hidden" name="sales_order_id" value={id}/><input name="cancellation_reason" required minLength={5} maxLength={500} placeholder="Alasan pembatalan DO (wajib)" className="hexa-do-cancel-reason"/><button type="submit" className="hexa-do-cancel-button">Batalkan DO</button></form>:null}{d.status==="cancelled"&&d.cancellation_reason&&<p className="mt-2 text-xs font-medium text-red-700">Alasan: {d.cancellation_reason}</p>}<div className="mt-3 overflow-x-auto"><table className="w-full min-w-[780px] text-sm"><thead className="bg-slate-50"><tr><th className="px-3 py-2 text-center">Produk</th><th className="px-3 py-2 text-center">SKU Varian</th><th className="px-3 py-2 text-center">IMEI / Serial</th><th className="px-3 py-2 text-center">Qty</th></tr></thead><tbody className="divide-y">{(d.delivery_order_items??[]).map((item)=>{const line=lineModels.find((candidate)=>candidate.id===item.sales_order_item_id);const unit=item.product_unit_id?deliveryUnitMap.get(item.product_unit_id):null;return <tr key={item.id}><td className="px-3 py-2 text-center">{line?.product_name??"Produk"}</td><td className="px-3 py-2 text-center font-medium">{line?.variant_sku??"—"}</td><td className="px-3 py-2 text-center font-mono text-xs">{unit?identifierText(unit):line?.tracking_type==="quantity"?"—":"Identitas unit tidak tersedia"}</td><td className="px-3 py-2 text-center">{item.quantity}</td></tr>;})}</tbody></table></div></div>)}</div>}</section>
 </div></main></div>;
}
