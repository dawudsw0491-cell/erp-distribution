import StatusBadge from "@/components/ui/status-badge";
import {notFound,redirect} from "next/navigation";
import {connection} from "next/server";
import ErpSidebar from "@/components/layout/erp-sidebar";
import ProductBackButton from "@/app/products/product-back-button";
import {getAuthorizationContext} from "@/lib/auth/authorization";
import InvoicePrintButton from "../print-button";
import PaymentEntryForm from "./payment-entry-form";

export const instant = false;

export const metadata={title:"Detail Invoice | HEXA CORE ERP"};
const money=(v:number|string)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(v??0));
const status:Record<string,string>={issued:"Belum lunas",partially_paid:"Dibayar sebagian",paid:"Lunas",void:"Void"};
const paymentLabels:Record<string,string>={cash:"Cash / Tunai",bank_transfer:"Transfer Bank",credit:"Kredit / Termin",unspecified:"Tidak ditentukan"};
export default async function InvoiceDetailPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{error?:string;created?:string;paid?:string}>}) {
 await connection();
 const {id}=await params,notice=await searchParams;
 const {supabase,user,profile,authorized}=await getAuthorizationContext("sales.view");
 if(!user) redirect("/login");
 if(!profile||!authorized) redirect("/sales/invoices?error=permission_denied");
 const {data:invoice,error}=await supabase.from("sales_invoices").select("*,customers(customer_code,customer_name,phone,email,address,tax_number),warehouses(warehouse_name)").eq("id",id).maybeSingle();
 if(error){return <div className="p-8 text-red-700">Invoice gagal dimuat.</div>;}
 if(!invoice) notFound();
 const [{data:lines,error:linesError},{data:payments,error:paymentsError},canPay,{data:companyProfile}]=await Promise.all([
  supabase.from("sales_invoice_items").select("id,delivery_order_item_id,product_name_snapshot,variant_sku_snapshot,variant_name_snapshot,quantity,unit_price,line_total").eq("invoice_id",id).order("created_at"),
  supabase.from("sales_invoice_payments").select("*").eq("invoice_id",id).order("payment_date",{ascending:false}),
  supabase.rpc("has_permission",{required_permission:"sales.create"}),
  supabase.from("company_profile").select("company_name,legal_name,logo_url,address,phone,email,website,tax_number").eq("id",1).maybeSingle()
 ]);
 const deliveryItemIds=[...new Set((lines??[]).map((line)=>line.delivery_order_item_id).filter((value):value is string=>Boolean(value)))];
 const deliveryItemsResult=deliveryItemIds.length
  ? await supabase.from("delivery_order_items").select("id,product_unit_id,product_units(id,unit_code,unit_status,product_unit_identifiers(identifier_type,identifier_value))").in("id",deliveryItemIds)
  : {data:[],error:null};
 if(deliveryItemsResult.error) console.error("Invoice unit identifier lookup failed",deliveryItemsResult.error);
 const deliveryItemMap=new Map((deliveryItemsResult.data??[]).map((item)=>[item.id,item]));
 const invoiceIdentity=(deliveryItemId:string)=>{
  const deliveryItem=deliveryItemMap.get(deliveryItemId);
  const unitRelation=deliveryItem?.product_units;
  const unit=Array.isArray(unitRelation)?unitRelation[0]:unitRelation;
  if(!unit)return {identifier:null as string|null,status:null as string|null};
  const identifiers=(unit.product_unit_identifiers??[]).slice().sort((a,b)=>{
   const rank=(value:string)=>value==="IMEI_1"?0:value==="IMEI_2"?1:value==="SERIAL_NUMBER"?2:3;
   return rank(a.identifier_type)-rank(b.identifier_type);
  }).map((item)=>item.identifier_value.trim()).filter(Boolean);
  return {identifier:identifiers.join(" / ")||unit.unit_code,status:unit.unit_status};
 };
 const customer=Array.isArray(invoice.customers)?invoice.customers[0]:invoice.customers;
 const warehouse=Array.isArray(invoice.warehouses)?invoice.warehouses[0]:invoice.warehouses;
 const balance=Number(invoice.subtotal)-Number(invoice.paid_amount);
 return <div className="min-h-screen bg-slate-100 md:flex print:min-h-0 print:bg-white"><div className="print:hidden"><ErpSidebar activePath="/sales"/></div><main className="hexa-sales-module min-w-0 flex-1 p-4 md:p-8 print:p-0"><div className="mx-auto max-w-5xl space-y-5 print:max-w-none print:space-y-0">
 <div className="flex flex-wrap items-center justify-between gap-3 print:hidden"><ProductBackButton href="/sales/invoices" label="Kembali ke Daftar Invoice" /><InvoicePrintButton invoiceId={id}/></div>
 {notice.error&&<p className="rounded-lg border border-red-200 bg-white p-3 text-sm text-red-700">Aksi gagal ({notice.error}).</p>}{notice.created&&<p className="rounded-lg border border-emerald-200 bg-white p-3 text-sm text-emerald-700">Invoice diterbitkan.</p>}{notice.paid&&<p className="rounded-lg border border-emerald-200 bg-white p-3 text-sm text-emerald-700">Pembayaran dicatat.</p>}
 <article id="invoice-print" className="border bg-white p-8 shadow-sm print:m-0 print:w-full print:border-0 print:p-0 print:shadow-none">
  <div className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-slate-900 pb-6"><div className="max-w-[60%]">{companyProfile?.logo_url && <img src={companyProfile.logo_url} alt={companyProfile.company_name} className="mb-3 max-h-16 max-w-40 object-contain" />}<p className="text-xl font-bold text-slate-900">{companyProfile?.company_name??"Nama Usaha Belum Diatur"}</p>{companyProfile?.legal_name && <p className="text-xs text-slate-600">{companyProfile.legal_name}</p>}{companyProfile?.address && <p className="mt-1 whitespace-pre-line text-xs text-slate-600">{companyProfile.address}</p>}{companyProfile?.phone && <p className="text-xs text-slate-600">{companyProfile.phone}</p>}{companyProfile?.email && <p className="text-xs text-slate-600">{companyProfile.email}</p>}{companyProfile?.tax_number && <p className="text-xs text-slate-600">NPWP: {companyProfile.tax_number}</p>}<h1 className="mt-3 text-3xl font-black tracking-wide">INVOICE</h1><p className="mt-1 text-sm text-slate-500">Dokumen penagihan penjualan</p></div><div className="text-right"><p className="text-sm text-slate-500">Nomor Invoice</p><p className="text-xl font-bold">{invoice.invoice_number}</p><p className="mt-2 text-sm">Tanggal: {invoice.invoice_date}</p><p className="text-sm">Jatuh tempo: {invoice.due_date??"—"}</p><p className="text-sm">Skema: {paymentLabels[invoice.payment_scheme]??invoice.payment_scheme}</p><div className="mt-2"><StatusBadge status={invoice.status} label={status[invoice.status]??invoice.status} /></div></div></div>
  <div className="grid gap-6 py-6 sm:grid-cols-2"><div><p className="mb-2 text-xs font-bold uppercase text-slate-500">Ditagihkan kepada</p><p className="font-bold">{customer?.customer_name??"—"}</p><p className="text-sm">{customer?.customer_code??""}</p><p className="whitespace-pre-line text-sm text-slate-600">{customer?.address??""}</p><p className="text-sm text-slate-600">{customer?.phone??""}</p><p className="text-sm text-slate-600">NPWP: {customer?.tax_number??"—"}</p></div><div><p className="mb-2 text-xs font-bold uppercase text-slate-500">Informasi Pengiriman</p><p className="text-sm">Warehouse: {warehouse?.warehouse_name??"—"}</p><p className="text-sm">Sumber: Delivery Order</p><p className="text-sm">Catatan: {invoice.notes??"—"}</p></div></div>
  {linesError?<p className="text-sm text-red-700">Rincian invoice gagal dimuat.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-left text-sm text-slate-700"><thead className="border-y bg-slate-50"><tr><th className="px-3 py-2 text-center align-middle">Produk</th><th className="px-3 py-2 text-center align-middle">SKU Varian</th><th className="px-3 py-2 text-center align-middle">IMEI / Serial</th><th className="px-3 py-2 text-center align-middle">Qty</th><th className="px-3 py-2 text-center align-middle">Harga</th><th className="px-3 py-2 text-center align-middle">Jumlah</th></tr></thead><tbody className="divide-y divide-slate-100">{(lines??[]).map((line)=>{const identity=invoiceIdentity(line.delivery_order_item_id);return <tr key={line.id} className="transition-colors hover:bg-blue-50/40"><td className="px-3 py-2 align-middle text-center"><p className="font-medium">{line.product_name_snapshot}</p><p className="text-xs text-slate-500">{line.variant_name_snapshot}</p></td><td className="px-3 py-2 align-middle text-center font-semibold">{line.variant_sku_snapshot}</td><td className="px-3 py-2 text-center align-middle">{identity.identifier?<div><p className="font-mono text-xs break-all">{identity.identifier}</p>{identity.status&&<p className="mt-1 text-[10px] text-slate-500">{identity.status}</p>}</div>:<span className="text-xs text-slate-400">—</span>}</td><td className="px-3 py-2 text-center align-middle">{line.quantity} Unit</td><td className="px-3 py-2 text-center align-middle">{money(line.unit_price)}</td><td className="px-3 py-2 text-center align-middle">{money(line.line_total)}</td></tr>;})}</tbody></table></div>}
  <div className="ml-auto mt-6 max-w-sm space-y-2 border-t pt-4 text-sm"><div className="flex justify-between"><span>Subtotal</span><strong>{money(invoice.subtotal)}</strong></div><div className="flex justify-between"><span>Sudah dibayar</span><strong>{money(invoice.paid_amount)}</strong></div><div className="flex justify-between border-t pt-3 text-base"><span>Sisa tagihan</span><strong>{money(balance)}</strong></div></div>
  <div className="mt-12 grid grid-cols-2 gap-8 text-center text-sm"><div><p>Disiapkan oleh,</p><div className="h-20"/><p className="border-t pt-2">{companyProfile?.company_name??"Perwakilan Usaha"}</p></div><div><p>Diterima oleh,</p><div className="h-20"/><p className="border-t pt-2">Pelanggan</p></div></div>
 <p className="mt-8 text-center text-[10px] text-slate-400">Powered by HEXA CORE</p>
  {invoice.status!=="paid"&&invoice.status!=="void"&&balance>0&&<div className="mt-8 border-t border-slate-200 bg-transparent p-0 pt-6 shadow-none print:hidden"><h2 className="font-semibold">Riwayat Pembayaran</h2>{paymentsError?<p className="mt-3 text-sm text-red-700">Riwayat pembayaran gagal dimuat.</p>:!payments?.length?<p className="mt-3 text-sm text-slate-500">Belum ada pembayaran.</p>:<div className="mt-3 overflow-x-auto"><table className="w-full text-sm text-slate-700"><thead><tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600"><th className="p-2 align-middle text-center">Nomor</th><th className="p-2 align-middle text-center">Tanggal</th><th className="p-2 align-middle text-center">Metode</th><th className="p-2 align-middle text-center">Referensi</th><th className="p-2 text-center align-middle">Nominal</th></tr></thead><tbody>{payments.map((p)=><tr key={p.id} className="border-b border-slate-200"><td className="p-2 align-middle text-center">{p.payment_number}</td><td className="p-2 align-middle text-center">{p.payment_date}</td><td className="p-2 align-middle text-center">{p.payment_method}</td><td className="p-2 align-middle text-center">{p.reference_number??"—"}</td><td className="p-2 text-center align-middle">{money(p.amount)}</td></tr>)}</tbody></table></div>}
 {canPay.data===true&&invoice.status!=="void"&&balance>0&&<PaymentEntryForm invoiceId={id} balance={balance}/>}
  </div>}
 </article>

 </div></main></div>;
}
