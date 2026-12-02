import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import ErpSidebar from "@/components/layout/erp-sidebar";
import SalesOrdersTable from "./sales-orders-table";
import { getAuthorizationContext } from "@/lib/auth/authorization";

export const metadata={title:"Penjualan | HEXA CORE ERP",description:"Pengelolaan Sales Order dan Delivery Order"};

const labels:Record<string,string>={draft:"Draft",confirmed:"Dikonfirmasi",partially_delivered:"Terkirim Sebagian",delivered:"Selesai",cancelled:"Dibatalkan"};

export default async function SalesPage({searchParams}:{searchParams:Promise<{q?:string;status?:string;page?:string;error?:string}>}) {
  await connection();
  const {supabase,user,profile,authorized}=await getAuthorizationContext("sales.view");
  if(!user) redirect("/login");
  if(!profile||!authorized) return <div className="min-h-screen bg-slate-100 md:flex"><ErpSidebar activePath="/sales"/><main className="hexa-sales-theme p-8">Akses penjualan ditolak.</main></div>;
  const params=await searchParams;
  const q=(params.q??"").trim().replace(/[,%()]/g,"").slice(0,80);
  const pageSize=50, requestedPage=Number.parseInt(params.page??"1",10);
  const page=Number.isSafeInteger(requestedPage)&&requestedPage>0?requestedPage:1;
  const allowed=["draft","confirmed","partially_delivered","delivered","cancelled"];
  const status=allowed.includes(params.status??"")?params.status:"";
  const countQuery=(value?:string)=>{const q=supabase.from("sales_orders").select("id",{count:"exact",head:true});return value?q.eq("status",value):q;};
  let query=supabase.from("sales_orders").select("id,sales_order_number,order_date,status,subtotal,payment_scheme,created_at,customers(customer_code,customer_name),warehouses(warehouse_code,warehouse_name)",{count:"exact"}).order("created_at",{ascending:false}).range((page-1)*pageSize,page*pageSize-1);
  if(q) query=query.ilike("sales_order_number",`%${q}%`);
  if(status) query=query.eq("status",status);
  const [{data,error,count},createPermission,allCount,draftCount,confirmedCount,partialCount,doneCount,cancelledCount]=await Promise.all([
    query,supabase.rpc("has_permission",{required_permission:"sales.create"}),countQuery(),countQuery("draft"),countQuery("confirmed"),countQuery("partially_delivered"),countQuery("delivered"),countQuery("cancelled")
  ]);
  const tabs=[{key:"",label:"Semua Pesanan",count:allCount.count??0,icon:"☷"},{key:"draft",label:"Draft",count:draftCount.count??0,icon:"▤"},{key:"confirmed",label:"Dikonfirmasi",count:confirmedCount.count??0,icon:"✓"},{key:"partially_delivered",label:"Terkirim Sebagian",count:partialCount.count??0,icon:"▱"},{key:"delivered",label:"Selesai",count:doneCount.count??0,icon:"✓"},{key:"cancelled",label:"Dibatalkan",count:cancelledCount.count??0,icon:"⊗"}];
  const tabHref=(key:string)=>`/sales?${new URLSearchParams({... (q?{q}:{}),...(key?{status:key}:{})}).toString()}`;
  return <div className="min-h-screen bg-slate-100 md:flex md:h-screen md:overflow-hidden"><ErpSidebar activePath="/sales"/><main className="hexa-sales-theme min-w-0 flex-1 overflow-y-auto p-4 md:p-7"><div className="mx-auto max-w-[1600px] space-y-3">
    {params.error&&<p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">Permintaan tidak dapat diproses ({params.error}). Periksa hak akses dan status transaksi.</p>}
    <header className="flex flex-wrap items-center justify-between gap-3 pb-3"><div><h1 className="hexa-primary-title text-[26px] font-bold leading-tight text-slate-900">Penjualan</h1><p className="mt-1 text-sm text-slate-600">Pencatatan pesanan penjualan, pemenuhan barang, dan pemantauan proses pengiriman.</p></div>{createPermission.data===true&&<div className="flex flex-wrap items-center gap-3"><Link href="/sales/invoices" className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-800 shadow-sm hover:bg-slate-50">Invoice</Link><Link href="/sales/new" className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white shadow-md transition hover:bg-blue-800 active:scale-[0.98]"><span className="text-xl leading-none">＋</span>Buat Penjualan</Link></div>}</header>
    <nav aria-label="Filter status penjualan" className="grid grid-cols-2 gap-2 rounded-2xl border border-blue-100 bg-white p-2 shadow-sm sm:grid-cols-3 xl:grid-cols-6">{tabs.map(tab=><Link key={tab.key||"all"} href={tabHref(tab.key)} aria-current={status===tab.key?"page":undefined} className={`flex min-h-[54px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-center text-sm font-bold transition active:scale-[0.98] ${status===tab.key?"border-blue-700 bg-blue-700 text-white shadow-md":"border-slate-100 bg-slate-50 text-slate-600 hover:border-blue-200 hover:bg-blue-50"}`}><span className="text-xl leading-none">{tab.icon}</span><span className="whitespace-nowrap">{tab.label}</span><span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${status===tab.key?"bg-white/20 text-white":"bg-slate-200 text-slate-600"}`}>{tab.count}</span></Link>)}</nav>
    <form className="flex flex-wrap items-center gap-3 rounded-2xl border border-blue-100 bg-white p-3 shadow-sm"><label className="flex min-w-[220px] flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3"><span className="text-xl text-slate-400">⌕</span><input name="q" defaultValue={q} placeholder="Cari nomor SO, pelanggan, atau warehouse..." className="w-full min-w-0 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"/></label><select name="status" defaultValue={status} aria-label="Filter semua status" className="min-w-[180px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700"><option value="">Semua Status</option>{allowed.map(s=><option key={s} value={s}>{labels[s]}</option>)}</select><button aria-label="Terapkan filter" title="Terapkan filter" className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-xl font-bold text-slate-700 shadow-sm transition hover:bg-blue-50 active:scale-95">☷</button></form>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">{error?<p className="p-6 text-sm text-red-700">Data penjualan gagal dimuat. Periksa permission dan migrasi database.</p>:!data?.length?<div className="p-12 text-center"><p className="font-semibold">Belum ada transaksi penjualan</p><p className="mt-1 text-sm text-slate-500">Buat transaksi penjualan pertama.</p></div>:<SalesOrdersTable rows={data.map((row)=>({id:row.id,sales_order_number:row.sales_order_number,customer:(Array.isArray(row.customers)?row.customers[0]:row.customers)?.customer_name??"—",warehouse:(Array.isArray(row.warehouses)?row.warehouses[0]:row.warehouses)?.warehouse_name??"—",order_date:row.order_date,total:row.subtotal,payment:row.payment_scheme==="cash"?"Cash":row.payment_scheme==="bank_transfer"?"Transfer":row.payment_scheme==="credit"?"Termin":"—",status:row.status}))} />}{!error&&(count??0)>pageSize&&<div className="flex items-center justify-between border-t px-5 py-3 text-sm"><span className="text-slate-500">Halaman {page} dari {Math.ceil((count??0)/pageSize)}</span><div className="flex gap-2">{page>1&&<Link className="rounded-lg border px-3 py-2" href={`/sales?${new URLSearchParams({... (q?{q}:{}),...(status?{status}:{}),page:String(page-1)}).toString()}`}>Sebelumnya</Link>}{page<Math.ceil((count??0)/pageSize)&&<Link className="rounded-lg border px-3 py-2" href={`/sales?${new URLSearchParams({... (q?{q}:{}),...(status?{status}:{}),page:String(page+1)}).toString()}`}>Berikutnya</Link>}</div></div>}</section>
  </div></main></div>;
}
