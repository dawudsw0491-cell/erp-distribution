import StatusBadge from "@/components/ui/status-badge";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import ErpSidebar from "@/components/layout/erp-sidebar";
import ProductBackButton from "@/app/products/product-back-button";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import { approveReturnAction, cancelReturnDraftAction, processReturnAction, restockReturnedUnitAction } from "../actions";

export const metadata = { title: "Detail Retur | HEXA CORE ERP" };
const labels:Record<string,string>={draft:"Draft",approved:"Menunggu Proses",posted:"Selesai",cancelled:"Dibatalkan"};

export default async function ReturnDetailPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{error?:string;created?:string;approved?:string;posted?:string;restocked?:string}>}) {
  await connection();
  const {id}=await params, notice=await searchParams;
  const {supabase,user,profile}=await getAuthorizationContext("sales.view");
  if(!user) redirect("/login");
  if(!profile) redirect("/returns?error=permission_denied");
  const {data:row,error}=await supabase.from("sales_returns").select("*,customers(customer_code,customer_name),suppliers(supplier_code,supplier_name),warehouses(warehouse_name),delivery_orders(delivery_order_number,sales_order_id),goods_receipts(receipt_number,purchase_order_id)").eq("id",id).maybeSingle();
  if(error) return <div className="p-8 text-red-700">Data retur gagal dimuat. Pastikan akses tabel dan Data API tersedia.</div>;
  if(!row) notFound();
  const [{data:lines,error:linesError},canPost,canApproveCustomer,canApproveSupplier,canRestock]=await Promise.all([
    supabase.from("sales_return_items").select("*").eq("return_id",id).order("created_at"),
    supabase.rpc("has_permission",{required_permission:"finance.approve"}),
    supabase.rpc("has_permission",{required_permission:"sales.return"}),
    supabase.rpc("has_permission",{required_permission:"purchasing.approve"}),
    supabase.rpc("has_permission",{required_permission:"inventory.update"})
  ]);
  const returnUnitIds=[...new Set((lines??[]).map((line)=>line.product_unit_id).filter((value):value is string=>Boolean(value)))];
  const returnUnitsResult=returnUnitIds.length
    ? await supabase.from("product_units").select("id,unit_code,unit_status,product_unit_identifiers(identifier_type,identifier_value)").in("id",returnUnitIds)
    : {data:[],error:null};
  if(returnUnitsResult.error) console.error("Return unit identity query failed",returnUnitsResult.error);
  const returnUnitMap=new Map((returnUnitsResult.data??[]).map((unit)=>[unit.id,unit]));
  const identifierText=(unit:{unit_code:string|null;product_unit_identifiers?:{identifier_type:string;identifier_value:string}[]}|null|undefined)=>{
    if(!unit)return null;
    const identifiers=(unit.product_unit_identifiers??[]).slice().sort((a,b)=>{
      const rank=(value:string)=>value==="IMEI_1"?0:value==="IMEI_2"?1:value==="SERIAL_NUMBER"?2:3;
      return rank(a.identifier_type)-rank(b.identifier_type);
    }).map((item)=>item.identifier_value.trim()).filter(Boolean);
    return identifiers.join(" / ")||unit.unit_code;
  };
  const party=row.return_type==="customer"?(Array.isArray(row.customers)?row.customers[0]:row.customers):(Array.isArray(row.suppliers)?row.suppliers[0]:row.suppliers);
  const warehouse=Array.isArray(row.warehouses)?row.warehouses[0]:row.warehouses;
  const canApprove=row.return_type==="customer"?canApproveCustomer.data===true:canApproveSupplier.data===true;
  const canPostReturn=canPost.data===true&&(row.return_type==="customer"?canApproveCustomer.data===true:canApproveSupplier.data===true);
  return <div className="min-h-screen bg-slate-100 md:flex"><ErpSidebar activePath="/returns"/><main className="min-w-0 flex-1 p-4 md:p-8"><div className="mx-auto max-w-6xl space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><ProductBackButton href="/returns" label="Kembali ke Daftar Returns" /><h1 className="hexa-primary-title mt-2 text-2xl font-bold">{row.return_number}</h1><p className="mt-1 text-sm text-slate-500">{row.return_type==="customer"?"Customer Return":"Supplier Return"}</p><div className="mt-2"><StatusBadge status={row.status} label={labels[row.status]??row.status} /></div></div><div className="flex flex-wrap gap-2">
      {row.status==="draft"&&<><form action={cancelReturnDraftAction}><input type="hidden" name="return_id" value={id}/><button className="rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700">Batalkan Draft</button></form>{canApprove&&<form action={approveReturnAction}><input type="hidden" name="return_id" value={id}/><button className="hexa-primary-action rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold">Approve Retur</button></form>}</>}
      {row.status==="approved"&&canPostReturn&&<form action={processReturnAction}><input type="hidden" name="return_id" value={id}/><button className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">Proses Retur</button></form>}
    </div></div>
    {notice.error&&<p className="rounded-lg border border-red-200 bg-white p-3 text-sm text-red-700">Aksi gagal ({notice.error}). Periksa status transaksi, pemisahan tugas, permission, dan warehouse.</p>}
    {notice.created&&<p className="rounded-lg border border-blue-200 bg-white p-3 text-sm text-blue-700">Draft retur berhasil dibuat. Stok belum berubah.</p>}
    {notice.approved&&<p className="rounded-lg border border-blue-200 bg-white p-3 text-sm text-blue-700">Retur telah disetujui. Menunggu petugas berbeda untuk memprosesnya.</p>}
    {notice.posted&&<p className="rounded-lg border border-blue-200 bg-white p-3 text-sm text-blue-700">Retur berhasil diproses. Unit IMEI masuk quarantine.</p>}
    {notice.restocked&&<p className="rounded-lg border border-blue-200 bg-white p-3 text-sm text-blue-700">Unit lolos pemeriksaan dan dipindahkan ke available.</p>}
    <section className="grid gap-4 rounded-xl border bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
      <div><p className="text-xs text-slate-500">Pihak</p><p className="mt-1 font-semibold">{party?.customer_name??party?.supplier_name??"—"}</p><p className="text-xs text-slate-500">{party?.customer_code??party?.supplier_code??""}</p></div>
      <div><p className="text-xs text-slate-500">Warehouse</p><p className="mt-1 font-semibold">{warehouse?.warehouse_name??"—"}</p></div>
      <div><p className="text-xs text-slate-500">Tanggal Retur</p><p className="mt-1 font-semibold">{row.return_date}</p></div>
      <div><p className="text-xs text-slate-500">Dokumen Sumber</p>{row.return_type==="customer"?<Link href={`/sales/${(Array.isArray(row.delivery_orders)?row.delivery_orders[0]:row.delivery_orders)?.sales_order_id}`} className="mt-1 inline-block font-semibold text-blue-700">{(Array.isArray(row.delivery_orders)?row.delivery_orders[0]:row.delivery_orders)?.delivery_order_number??"Delivery Order"}</Link>:<Link href={`/purchases/${(Array.isArray(row.goods_receipts)?row.goods_receipts[0]:row.goods_receipts)?.purchase_order_id}`} className="mt-1 inline-block font-semibold text-blue-700">{(Array.isArray(row.goods_receipts)?row.goods_receipts[0]:row.goods_receipts)?.receipt_number??"Goods Receipt"}</Link>}</div>
      <div className="sm:col-span-2"><p className="text-xs text-slate-500">Alasan</p><p className="mt-1 font-medium">{row.reason}</p></div>
      <div className="sm:col-span-2"><p className="text-xs text-slate-500">Catatan</p><p className="mt-1">{row.notes??"—"}</p></div>
      <div><p className="text-xs text-slate-500">Dibuat</p><p className="mt-1 text-sm">{row.created_at}</p></div>
      <div><p className="text-xs text-slate-500">Disetujui</p><p className="mt-1 text-sm">{row.approved_at??"—"}</p></div>
      <div><p className="text-xs text-slate-500">Diproses</p><p className="mt-1 text-sm">{row.posted_at??"—"}</p></div>
    </section>
    <section className="overflow-hidden rounded-xl border bg-white"><div className="border-b px-5 py-4"><h2 className="font-semibold">Rincian Barang</h2><p className="mt-1 text-xs text-slate-500">Snapshot produk dari dokumen sumber; stok berubah setelah retur diproses.</p></div>
      {linesError?<p className="p-5 text-sm text-red-700">Detail baris retur gagal dimuat.</p>:!lines?.length?<p className="p-8 text-sm text-slate-500">Tidak ada baris retur.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[1150px] text-sm"><thead className="bg-slate-50"><tr><th className="px-3 py-2 text-center align-middle">Produk</th><th className="px-3 py-2 text-center align-middle">SKU Varian</th><th className="px-3 py-2 text-center align-middle">Qty</th><th className="px-3 py-2 text-center align-middle">Bucket Retur</th><th className="px-3 py-2 text-center align-middle">IMEI / Serial</th><th className="px-3 py-2 text-center align-middle">Status Unit</th><th className="px-3 py-2 text-center align-middle">Inventory Movement</th><th className="px-3 py-2 text-center align-middle">Tindakan</th></tr></thead><tbody className="divide-y">{lines.map((line)=>{const unit=line.product_unit_id?returnUnitMap.get(line.product_unit_id):null;return <tr key={line.id}><td className="px-3 py-2 font-medium text-center align-middle"><p>{line.product_name_snapshot}</p><p className="text-xs text-slate-500">{line.variant_name_snapshot}</p></td><td className="px-3 py-2 text-center align-middle font-semibold">{line.variant_sku_snapshot}</td><td className="px-3 py-2 text-center align-middle">{line.quantity} Unit</td><td className="px-3 py-2 text-center align-middle">{line.inventory_status}</td><td className="px-3 py-2 font-mono text-xs text-center align-middle">{line.product_unit_id?identifierText(unit)??"Identitas unit tidak tersedia":"Agregat SKU"}</td><td className="px-3 py-2 text-center align-middle">{unit?.unit_status??(line.product_unit_id?"Unit tidak ditemukan":"—")}</td><td className="px-3 py-2 font-mono text-xs text-center align-middle">{line.inventory_movement_id??"Belum diproses"}{line.restock_movement_id&&<p className="mt-1 text-emerald-700">Restock tercatat</p>}</td><td className="px-3 py-2 text-center align-middle">{row.return_type==="customer"&&row.status==="posted"&&line.product_unit_id&&!line.restock_movement_id&&canRestock.data===true&&canApproveCustomer.data===true?<form action={restockReturnedUnitAction}><input type="hidden" name="return_id" value={id}/><input type="hidden" name="return_item_id" value={line.id}/><button className="rounded-md border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-700">Lolos QC · Restok</button></form>:line.restock_movement_id?<span className="text-xs text-emerald-700">Available</span>:<span className="text-xs text-slate-400">—</span>}</td></tr>;})}</tbody></table></div>}
    </section>
    {row.status==="approved"&&<p className="text-xs text-slate-500">Pemisahan tugas aktif: pembuat dan penyetuju harus berbeda. Petugas pemroses juga harus berbeda dari penyetuju dan memiliki izin yang sesuai.</p>}
  </div></main></div>;
}
