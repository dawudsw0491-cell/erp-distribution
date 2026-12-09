import Link from "next/link";
import {redirect} from "next/navigation";
import {connection} from "next/server";
import ErpSidebar from "@/components/layout/erp-sidebar";
import ProductBackButton from "@/app/products/product-back-button";
import {getAuthorizationContext} from "@/lib/auth/authorization";
import InvoiceComposer from "../invoice-composer";

export const metadata={title:"Buat Invoice | HEXA CORE ERP"};
type InvoiceLine={id:string;delivered:number;already_invoiced:number;product_name:string;variant_sku:string;variant_name:string;unit_price:number};
type SourceItem={
 id:string;quantity:number|string;
 sales_order_items:{unit_price:number|string;products:{product_name:string}|{product_name:string}[]|null;product_variants:{variant_sku:string;variant_name:string}|{variant_sku:string;variant_name:string}[]|null}|{unit_price:number|string;products:{product_name:string}|{product_name:string}[]|null;product_variants:{variant_sku:string;variant_name:string}|{variant_sku:string;variant_name:string}[]|null}[]|null;
 sales_invoice_items:{quantity:number|string;sales_invoices:{status:string}|{status:string}[]|null}[];
};
type SourceOrder={
 id:string;delivery_order_number:string;delivery_date:string;
 customers:{customer_name:string}|{customer_name:string}[]|null;
 sales_orders:{id:string;sales_order_number:string;payment_scheme:string;payment_due_date:string|null}|{id:string;sales_order_number:string;payment_scheme:string;payment_due_date:string|null}[]|null;
 delivery_order_items:SourceItem[];
};
const money=(value:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value);

export default async function NewInvoicePage(){
 await connection();
 const {supabase,user,profile,authorized}=await getAuthorizationContext("sales.create");
 if(!user) redirect("/login");
 if(!profile||!authorized) redirect("/sales/invoices?error=permission_denied");
 const {data,error}=await supabase.from("delivery_orders")
  .select("id,delivery_order_number,delivery_date,customers(customer_name),sales_orders(id,sales_order_number,payment_scheme,payment_due_date),delivery_order_items(id,quantity,sales_order_items(unit_price,products(product_name),product_variants(variant_sku,variant_name)),sales_invoice_items(quantity,sales_invoices(status)))")
  .eq("status","posted").order("created_at",{ascending:false}).limit(100);
 if(error){console.error("Load posted DO invoice sources failed:",error);return <PageError message="Daftar Delivery Order selesai gagal dimuat."/>;}
 const sources=((data??[]) as unknown as SourceOrder[]).map(source=>{
  const lines:InvoiceLine[]=source.delivery_order_items.map(item=>{
   const invoiced=item.sales_invoice_items.filter(invoiceItem=>{
    const invoice=Array.isArray(invoiceItem.sales_invoices)?invoiceItem.sales_invoices[0]:invoiceItem.sales_invoices;
    return invoice&&invoice.status!=="void";
   }).reduce((sum,item)=>sum+Number(item.quantity),0);
   const so=Array.isArray(item.sales_order_items)?item.sales_order_items[0]:item.sales_order_items;
   const product=Array.isArray(so?.products)?so.products[0]:so?.products;
   const variant=Array.isArray(so?.product_variants)?so.product_variants[0]:so?.product_variants;
   return {id:item.id,delivered:Number(item.quantity),already_invoiced:invoiced,product_name:product?.product_name??"Produk",variant_sku:variant?.variant_sku??"—",variant_name:variant?.variant_name??"",unit_price:Number(so?.unit_price??0)};
  }).filter(line=>line.delivered>line.already_invoiced);
  const salesOrder=Array.isArray(source.sales_orders)?source.sales_orders[0]:source.sales_orders;
  const customer=Array.isArray(source.customers)?source.customers[0]:source.customers;
  const amount=lines.reduce((sum,line)=>sum+(line.delivered-line.already_invoiced)*line.unit_price,0);
  return {...source,lines,salesOrder,customer,amount};
 }).filter(source=>source.lines.length>0);
 return <div className="min-h-screen bg-slate-100 md:flex"><ErpSidebar activePath="/sales"/><main className="hexa-sales-module min-w-0 flex-1 p-4 md:p-8"><div className="mx-auto max-w-7xl space-y-5">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><ProductBackButton href="/sales/invoices" label="Kembali ke Daftar Invoice"/><h1 className="mt-3 text-2xl font-bold">Buat Invoice</h1><p className="mt-1 text-sm text-slate-500">Pilih DO selesai dan terbitkan invoice langsung pada halaman ini. DO yang sudah seluruhnya ditagihkan tidak ditampilkan.</p></div></div>
  {!sources.length?<section className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">Tidak ada Delivery Order selesai dengan sisa kuantitas yang dapat ditagihkan.</section>:<div className="space-y-5">{sources.map(source=><section key={source.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
   <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-slate-50 px-5 py-4"><div><p className="font-bold text-slate-800">{source.delivery_order_number}</p><p className="mt-1 text-xs text-slate-500">{source.salesOrder?.sales_order_number??"—"} · {source.customer?.customer_name??"—"} · {source.delivery_date}</p></div><div className="text-right"><p className="text-xs text-slate-500">Sisa belum ditagihkan</p><p className="font-bold text-slate-800">{money(source.amount)}</p></div></div>
   <div className="p-4 md:p-5"><InvoiceComposer key={source.id} deliveryOrderId={source.id} lines={source.lines} paymentScheme={(["cash","bank_transfer","credit"].includes(source.salesOrder?.payment_scheme??"")?source.salesOrder?.payment_scheme:"credit") as "cash"|"bank_transfer"|"credit"} paymentDueDate={source.salesOrder?.payment_due_date??null}/></div>
  </section>)}</div>}
 </div></main></div>;
}
function PageError({message}:{message:string}){return <div className="min-h-screen bg-slate-100 md:flex"><ErpSidebar activePath="/sales"/><main className="hexa-sales-module min-w-0 flex-1 p-6"><div className="mx-auto max-w-4xl space-y-4"><ProductBackButton href="/sales" label="Kembali ke Penjualan"/><p role="alert" className="rounded-lg border border-red-200 bg-white p-4 text-sm text-red-700">{message}</p></div></main></div>}
