import Link from "next/link";
import {redirect} from "next/navigation";
import {connection} from "next/server";
import ErpSidebar from "@/components/layout/erp-sidebar";
import ProductBackButton from "@/app/products/product-back-button";
import {getAuthorizationContext} from "@/lib/auth/authorization";

export const instant=false;
export const metadata={title:"Invoice Penjualan | HEXA CORE ERP"};
const money=(v:number|string)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(v??0));
const labels:Record<string,string>={issued:"Belum lunas",partially_paid:"Dibayar sebagian",paid:"Lunas",void:"Void"};
const invoiceStatusStyles:Record<string,string>={issued:"border-[#D68A43] text-[#A85A16]",partially_paid:"border-[#20A0A4] text-[#087F83]",paid:"border-[#16A36A] text-[#087A4B]",void:"border-[#D34B55] text-[#C12D3A]",not_created:"border-slate-400 text-slate-600"};

type InvoiceRow={id:string;invoice_number:string;invoice_date:string;due_date:string|null;status:string;subtotal:number|string;paid_amount:number|string;customers:{customer_name:string}|{customer_name:string}[]|null;sales_invoice_items:{delivery_order_items:{delivery_orders:{delivery_order_number:string;sales_orders:{sales_order_number:string}|{sales_order_number:string}[]|null}|{delivery_order_number:string;sales_orders:{sales_order_number:string}|{sales_order_number:string}[]|null}[]|null}|{delivery_orders:{delivery_order_number:string;sales_orders:{sales_order_number:string}|{sales_order_number:string}[]|null}|{delivery_order_number:string;sales_orders:{sales_order_number:string}|{sales_order_number:string}[]|null}[]|null}[]|null}[]};
type OpenDo={id:string;delivery_order_number:string;delivery_date:string;customers:{customer_name:string}|{customer_name:string}[]|null;sales_orders:{sales_order_number:string}|{sales_order_number:string}[]|null;delivery_order_items:{quantity:number|string;sales_order_items:{unit_price:number|string}|{unit_price:number|string}[]|null;sales_invoice_items:{quantity:number|string;sales_invoices:{status:string}|{status:string}[]|null}[]}[]};

export default async function InvoiceListPage({searchParams}:{searchParams:Promise<{error?:string}>}){
 await connection();
 const {supabase,user,profile,authorized}=await getAuthorizationContext("sales.view");
 if(!user)redirect("/login");
 if(!profile||!authorized)return <div className="p-8">Akses invoice ditolak.</div>;
 const params=await searchParams;
 const [invoiceResult,openDoResult,createPermission]=await Promise.all([
  supabase.from("sales_invoices").select("id,invoice_number,invoice_date,due_date,status,subtotal,paid_amount,customers(customer_name),sales_invoice_items(delivery_order_items(delivery_orders(delivery_order_number,sales_orders(sales_order_number))))").order("invoice_date",{ascending:false}).limit(100),
  supabase.from("delivery_orders").select("id,delivery_order_number,delivery_date,customers(customer_name),sales_orders(sales_order_number),delivery_order_items(quantity,sales_order_items(unit_price),sales_invoice_items(quantity,sales_invoices(status)))").eq("status","posted").order("created_at",{ascending:false}).limit(100),
  supabase.rpc("has_permission",{required_permission:"sales.create"})
 ]);
 const {data,error}=invoiceResult;
 const invoices=((data??[]) as unknown as InvoiceRow[]).map(row=>{
  const soNumbers=new Set<string>(),doNumbers=new Set<string>();
  for(const item of row.sales_invoice_items??[]){
   const link=item.delivery_order_items;
   const dos=Array.isArray(link)?link:link?[link]:[];
   for(const doRow of dos){
    const orders=Array.isArray(doRow.delivery_orders)?doRow.delivery_orders:doRow.delivery_orders?[doRow.delivery_orders]:[];
    for(const d of orders){doNumbers.add(d.delivery_order_number);const sos=Array.isArray(d.sales_orders)?d.sales_orders:d.sales_orders?[d.sales_orders]:[];for(const so of sos)soNumbers.add(so.sales_order_number);}
   }
  }
  return {kind:"invoice" as const,id:row.id,invoiceNumber:row.invoice_number,soNumber:[...soNumbers].join(", ")||"—",doNumber:[...doNumbers].join(", "),customer:(Array.isArray(row.customers)?row.customers[0]:row.customers)?.customer_name??"—",date:row.invoice_date,due:row.due_date??"—",total:Number(row.subtotal),paid:Number(row.paid_amount),balance:Math.max(0,Number(row.subtotal)-Number(row.paid_amount)),status:row.status};
 });
 const unbilled=((openDoResult.data??[]) as unknown as OpenDo[]).map(d=>{
  const remaining=d.delivery_order_items.reduce((acc,item)=>{
   const invoiced=item.sales_invoice_items.reduce((sum,invoiceItem)=>{const invoice=Array.isArray(invoiceItem.sales_invoices)?invoiceItem.sales_invoices[0]:invoiceItem.sales_invoices;return sum+(invoice&&invoice.status!=="void"?Number(invoiceItem.quantity):0);},0);
   const soItem=Array.isArray(item.sales_order_items)?item.sales_order_items[0]:item.sales_order_items;
   const qty=Math.max(0,Number(item.quantity)-invoiced);
   return {qty:acc.qty+qty,amount:acc.amount+qty*Number(soItem?.unit_price??0)};
  },{qty:0,amount:0});
  const so=Array.isArray(d.sales_orders)?d.sales_orders[0]:d.sales_orders;
  const customer=Array.isArray(d.customers)?d.customers[0]:d.customers;
  return {kind:"unbilled" as const,id:d.id,invoiceNumber:"Belum dibuat",soNumber:so?.sales_order_number??"—",doNumber:d.delivery_order_number,customer:customer?.customer_name??"—",date:d.delivery_date,due:"—",total:remaining.amount,paid:0,balance:remaining.amount,status:"not_created",qty:remaining.qty};
 }).filter(row=>row.qty>0);
 const rows=[...invoices,...unbilled].sort((a,b)=>b.date.localeCompare(a.date));
 return <div className="min-h-screen bg-slate-100 md:flex"><ErpSidebar activePath="/sales"/><main className="hexa-sales-module min-w-0 flex-1 p-4 md:p-8"><div className="mx-auto max-w-7xl space-y-6">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><div className="hexa-submodule-title-row"><ProductBackButton href="/sales" label="Kembali ke Penjualan"/><h1 className="text-2xl font-bold">Invoice Penjualan</h1></div><p className="mt-1 text-sm text-slate-500">Daftar invoice, status pelunasan, dan Sales Order yang masih menunggu penagihan.</p></div>{createPermission.data===true&&<Link href="/sales/invoices/new" className="hexa-customer-primary-action inline-flex items-center justify-center rounded-lg border px-5 py-2.5 text-sm font-semibold">+ Buat Invoice</Link>}</div>
  {params.error&&<p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">Permintaan gagal ({params.error}).</p>}
  <section className="overflow-hidden rounded-xl border bg-white"><div className="border-b px-5 py-4 font-semibold">Daftar Invoice & Penagihan <span className="font-normal text-slate-500">· {rows.length} data</span></div>{error?<p className="p-6 text-sm text-red-700">Invoice gagal dimuat. Pastikan akses Data API tersedia.</p>:!rows.length?<div className="p-12 text-center text-sm text-slate-500">Belum ada invoice atau DO yang dapat ditagihkan.</div>:<div className="overflow-x-auto"><table className="w-full min-w-max table-auto text-sm text-slate-700"><thead className="bg-slate-50"><tr><th className="px-3 py-2 text-center align-middle">NOMOR SO</th><th className="px-3 py-2 text-center align-middle">NOMOR INVOICE</th><th className="px-3 py-2 text-center align-middle">PELANGGAN</th><th className="px-3 py-2 text-center align-middle">TANGGAL</th><th className="px-3 py-2 text-center align-middle">JATUH TEMPO</th><th className="px-3 py-2 text-center align-middle">NILAI</th><th className="px-3 py-2 text-center align-middle">DIBAYAR</th><th className="px-3 py-2 text-center align-middle">SISA</th><th className="px-3 py-2 text-center align-middle">STATUS</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map(row=><tr key={row.kind+row.id} className="transition-colors hover:bg-blue-50/40"><td className="whitespace-nowrap px-3 py-2 text-left align-middle"><span className="font-semibold">{row.soNumber}</span><span className="text-xs font-normal text-slate-500"> · {row.doNumber}</span></td><td className="px-3 py-2 font-semibold text-center align-middle">{row.kind==="invoice"?<Link className="text-blue-700 hover:underline" href={`/sales/invoices/${row.id}`}>{row.invoiceNumber}</Link>:<span className="text-slate-400">{row.invoiceNumber}</span>}</td><td className="px-3 py-2 text-center align-middle">{row.customer}</td><td className="px-3 py-2 text-center align-middle">{row.date}</td><td className="px-3 py-2 text-center align-middle">{row.due}</td><td className="px-3 py-2 text-center align-middle">{money(row.total)}</td><td className="px-3 py-2 text-center align-middle">{money(row.paid)}</td><td className="px-3 py-2 font-semibold text-center align-middle">{money(row.balance)}</td><td className="px-3 py-2 text-center align-middle"><span className={`inline-flex min-h-6 min-w-[76px] items-center justify-center whitespace-nowrap rounded-md border bg-transparent px-2.5 py-1 text-center text-[11px] font-semibold leading-none ${invoiceStatusStyles[row.kind==="invoice"?row.status:"not_created"]??"border-slate-400 text-slate-600"}`}>{row.kind==="invoice"?labels[row.status]??row.status:"Belum dibuat"}</span></td></tr>)}</tbody></table></div>}</section>
 </div></main></div>;
}
