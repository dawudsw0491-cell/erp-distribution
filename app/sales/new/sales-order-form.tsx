"use client";
import Link from "next/link";
import {useMemo,useState} from "react";
import {createSalesOrderAction,updateDraftSalesOrderAction} from "../actions";
type Customer={id:string;customer_code:string;customer_name:string};
type Warehouse={id:string;warehouse_code:string;warehouse_name:string};
type Variant={id:string;variant_sku:string;variant_name:string|null;product_name:string;tracking_type:string;stockByWarehouse:Record<string,{available:number;reserved:number}>;unitsByWarehouse?:Record<string,Array<{id:string;unit_code:string}>>};
type Item={product_variant_id:string;quantity:string;unit_price:string;unit_ids:string[]};
function compactSku(sku:string){const match=sku.match(/^([A-Z]{2,3})-(\d{6})-(\d{2})$/);return match?`${match[1].slice(0,2)}${match[2].slice(-3)}-${Number(match[3])}`:sku;}
export default function SalesOrderForm({customers,warehouses,variants,mode="create",salesOrderId,initial}:{customers:Customer[];warehouses:Warehouse[];variants:Variant[];mode?:"create"|"edit";salesOrderId?:string;initial?:{customerId:string;warehouseId:string;orderDate:string;notes:string;paymentScheme:string;paymentDueDate:string|null;items:Item[]}}) {
 const [warehouseId,setWarehouseId]=useState(initial?.warehouseId??warehouses[0]?.id??"");
 const availableVariants=useMemo(()=>mode==="edit"?variants:variants.filter(v=>{
  const stock=v.stockByWarehouse[warehouseId];
  const tracked=v.tracking_type==="imei"||v.tracking_type==="serial";
  const availableUnits=v.unitsByWarehouse?.[warehouseId]??[];
  return tracked?availableUnits.length>0:(stock?.available??0)>0;
 }),[variants,warehouseId,mode]);
 const [items,setItems]=useState<Item[]>(initial?.items?.length?initial.items:[{product_variant_id:availableVariants[0]?.id??"",quantity:"1",unit_price:"0",unit_ids:[]} ]);
 const [paymentScheme,setPaymentScheme]=useState(initial?.paymentScheme??"");
 const [paymentDueDate,setPaymentDueDate]=useState(initial?.paymentDueDate??"");
 const total=useMemo(()=>items.reduce((s,i)=>s+Number(i.quantity||0)*Number(i.unit_price||0),0),[items]);
 const update=(index:number,key:keyof Item,value:string)=>setItems(rows=>rows.map((r,i)=>i===index?{...r,[key]:value,...(key==="product_variant_id"?{unit_ids:[]}:{})}:r));
 const changeWarehouse=(nextWarehouse:string)=>{
  setWarehouseId(nextWarehouse);
  const nextAvailable=variants.filter(v=>{
   const stock=v.stockByWarehouse[nextWarehouse];
   const tracked=v.tracking_type==="imei"||v.tracking_type==="serial";
   const availableUnits=v.unitsByWarehouse?.[nextWarehouse]??[];
   return tracked?availableUnits.length>0:(stock?.available??0)>0;
  });
  setItems(rows=>rows.map(row=>({...row,product_variant_id:nextAvailable.some(v=>v.id===row.product_variant_id)?row.product_variant_id:(nextAvailable[0]?.id??""),unit_ids:[]})));
 };
 const invalid=!customers.length||!warehouses.length||!availableVariants.length||items.some(i=>{const variant=variants.find(v=>v.id===i.product_variant_id);const quantity=Number(i.quantity);return !variant||!Number.isFinite(quantity)||quantity<=0||(mode==="create"&&(variant.tracking_type==="imei"||variant.tracking_type==="serial")&&(!Number.isInteger(quantity)||i.unit_ids.length!==quantity))||!Number.isFinite(Number(i.unit_price))||Number(i.unit_price)<0;})||!paymentScheme||(paymentScheme==="credit"&&(!paymentDueDate||paymentDueDate<(initial?.orderDate??new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Jakarta"}))));
 return <form action={mode==="edit"?updateDraftSalesOrderAction:createSalesOrderAction} className="space-y-5">
 {mode==="edit"&&salesOrderId&&<input type="hidden" name="sales_order_id" value={salesOrderId}/>}
 <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold">Informasi Penjualan</h2><div className="mt-4 grid gap-4 md:grid-cols-2">
 <label className="text-sm font-medium">Pelanggan<select name="customer_id" required defaultValue={initial?.customerId} className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">{customers.map(c=><option key={c.id} value={c.id}>{c.customer_code} — {c.customer_name}</option>)}</select></label>
 <label className="text-sm font-medium">Warehouse<select name="warehouse_id" required value={warehouseId} onChange={e=>changeWarehouse(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">{warehouses.map(w=><option key={w.id} value={w.id}>{w.warehouse_code} — {w.warehouse_name}</option>)}</select></label>
 <label className="text-sm font-medium">Tanggal Penjualan<input name="order_date" type="date" required defaultValue={initial?.orderDate??new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Jakarta"})} className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"/></label>
 <label className="text-sm font-medium">Skema Pembayaran<select name="payment_scheme" required value={paymentScheme} onChange={e=>{setPaymentScheme(e.target.value);if(e.target.value!=="credit")setPaymentDueDate("");}} className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"><option value="">Pilih skema pembayaran</option><option value="cash">Cash / Tunai</option><option value="bank_transfer">Transfer Bank</option><option value="credit">Kredit / Termin</option></select></label>
 {paymentScheme==="credit"&&<label className="text-sm font-medium">Jatuh Tempo Termin<input name="payment_due_date" type="date" min={initial?.orderDate??new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Jakarta"})} value={paymentDueDate} onChange={e=>setPaymentDueDate(e.target.value)} required className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"/></label>}
 <label className="text-sm font-medium md:col-span-2">Catatan<textarea name="notes" defaultValue={initial?.notes??""} maxLength={2000} rows={2} className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"/></label>
 </div></section>
 <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">Detail Penjualan</h2><p className="text-xs text-slate-500">Produk menggunakan Product Variant kanonis.</p></div><button type="button" onClick={()=>setItems(r=>[...r,{product_variant_id:availableVariants[0]?.id??"",quantity:"1",unit_price:"0",unit_ids:[]}])} disabled={!availableVariants.length} className="rounded-lg border border-blue-600 px-4 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-50 active:scale-[.97]">+ Tambah Baris</button></div>
 <div className="mt-4 overflow-x-auto">
  <table className="w-full min-w-[760px] border-collapse text-left">
   <thead className="border-y border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
    <tr>
     <th className="px-3 py-2 text-center align-middle">Produk / SKU dan unit</th>
     <th className="w-28 px-3 py-2 text-center align-middle">Kuantitas</th>
     <th className="w-40 px-3 py-2 text-center align-middle">Harga jual</th>
     <th className="w-32 px-3 py-2 text-center align-middle">Subtotal</th>
     <th className="w-20 px-3 py-2 text-center align-middle">Aksi</th>
    </tr>
   </thead>
   <tbody className="divide-y divide-slate-200">
    {items.map((item,index)=>{
     const variant=variants.find(row=>row.id===item.product_variant_id);
     const stock=variant?.stockByWarehouse[warehouseId];
     const units=variant?.unitsByWarehouse?.[warehouseId]??[];
     const tracked=variant?.tracking_type==="imei"||variant?.tracking_type==="serial";
     const availableCount=tracked?units.length:(stock?.available??0);
     return <tr key={index} className="align-top">
      <td className="min-w-0 px-3 py-2 text-center align-middle">
       <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold">
        Produk / SKU
        <select value={item.product_variant_id} onChange={event=>update(index,"product_variant_id",event.target.value)} className="w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2.5 text-sm font-normal text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
         {availableVariants.map(option=><option key={option.id} value={option.id}>{option.product_name} · {option.variant_name??"Standar"} · {compactSku(option.variant_sku)} · {((option.tracking_type==="imei"||option.tracking_type==="serial")?(option.unitsByWarehouse?.[warehouseId]?.length??0):(option.stockByWarehouse[warehouseId]?.available??0))} Unit</option>)}
        </select>
       </label>
       {availableVariants.length===0&&<p className="mt-2 text-xs font-medium text-amber-700">Tidak ada SKU dengan stok tersedia di warehouse ini.</p>}
       <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 pb-2 text-[11px]">
        <span className="font-semibold text-slate-700">{variant?compactSku(variant.variant_sku):"SKU"}</span>
        <span className="text-slate-600">Tersedia: <strong className={availableCount>0?"text-emerald-700":"text-red-600"}>{availableCount} Unit</strong></span>
        <span className="text-slate-500">Reserved: {stock?.reserved??0}</span>
        {availableCount<=0&&<span className="font-semibold text-red-600">Stok kosong</span>}
       </div>
       {mode==="create"&&tracked&&<div className="mt-3">
        <div className="mb-2 flex items-center justify-between gap-3">
         <span className="text-xs font-semibold text-slate-700">IMEI / Unit tersedia</span>
         <span className="text-[11px] font-semibold tabular-nums text-slate-600">{item.unit_ids.length} / {item.quantity||0} dipilih · {units.length} tersedia</span>
        </div>
        <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 border-y border-slate-200">
         {units.map(unit=><label key={unit.id} className="grid grid-cols-[28px_minmax(0,1fr)] items-center gap-2 py-2 pr-2 text-left transition hover:bg-blue-50">
          <input aria-label={"Pilih IMEI "+unit.unit_code} className="ml-1 h-4 w-4 accent-blue-600" type="checkbox" checked={Number(item.quantity)===1?item.unit_ids[0]===unit.id:item.unit_ids.includes(unit.id)} onChange={event=>setItems(rows=>rows.map((row,rowIndex)=>{if(rowIndex!==index)return row;const maxUnits=Math.max(1,Math.floor(Number(row.quantity)||1));if(!event.target.checked)return {...row,unit_ids:row.unit_ids.filter(id=>id!==unit.id)};if(maxUnits===1)return {...row,unit_ids:[unit.id]};const next=row.unit_ids.filter(id=>id!==unit.id);return {...row,unit_ids:next.length>=maxUnits?[...next.slice(0,maxUnits-1),unit.id]:[...next,unit.id]};}))}/>
          <span className="text-left font-mono text-xs font-semibold tabular-nums text-slate-800">{unit.unit_code}</span>
         </label>)}
        </div>
        {units.length===0&&<p className="py-2 text-xs text-amber-700">Tidak ada IMEI/unit berstatus tersedia di gudang ini.</p>}
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500">Pilih satu IMEI/unit untuk setiap kuantitas. Alokasi unit akan digunakan saat membuat DO.</p>
       </div>}
      </td>
      <td className="px-3 py-2 text-center align-middle">
       <label className="flex flex-col gap-1 text-right text-xs font-semibold">Kuantitas
        <input type="number" min="0.001" step="0.001" value={item.quantity} onChange={event=>update(index,"quantity",event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm font-normal text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"/>
       </label>
      </td>
      <td className="px-3 py-2 text-center align-middle">
       <label className="flex flex-col gap-1 text-right text-xs font-semibold">Harga jual
        <input type="number" min="0" step="0.01" value={item.unit_price} onChange={event=>update(index,"unit_price",event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"/>
       </label>
      </td>
      <td className="px-3 py-2 text-sm font-bold tabular-nums text-slate-800 text-center align-middle">{new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(item.quantity||0)*Number(item.unit_price||0))}</td>
      <td className="px-3 py-2 text-center align-middle">
       <button type="button" disabled={items.length===1} onClick={()=>setItems(rows=>rows.filter((_,rowIndex)=>rowIndex!==index))} className="text-xs font-semibold text-red-600 transition hover:text-red-700 disabled:opacity-30">Hapus</button>
      </td>
     </tr>;
    })}
   </tbody>
  </table>
 </div>
 <div className="mt-5 flex justify-end border-t pt-4"><div className="text-right"><p className="text-xs text-slate-500">Subtotal</p><p className="text-xl font-bold">{new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(total)}</p></div></div></section>
 <input type="hidden" name="items" value={JSON.stringify(items)}/><div className="flex justify-end gap-3"><Link href="/sales" className="rounded-lg border bg-white px-4 py-2.5 text-sm font-semibold">Batal</Link><button disabled={invalid} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{mode==="edit"?"Simpan Perubahan":"Simpan SO"}</button></div>
 </form>;
}
