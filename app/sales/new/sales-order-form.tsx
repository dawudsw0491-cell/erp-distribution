"use client";
import Link from "next/link";
import {useMemo,useState} from "react";
import {createSalesOrderAction,updateDraftSalesOrderAction} from "../actions";
type Customer={id:string;customer_code:string;customer_name:string};
type Warehouse={id:string;warehouse_code:string;warehouse_name:string};
type Variant={id:string;variant_sku:string;variant_name:string|null;product_name:string;tracking_type:string;stockByWarehouse:Record<string,{available:number}>;unitsByWarehouse?:Record<string,Array<{id:string;unit_code:string;identifier:string}>>};
type Item={product_variant_id:string;quantity:string;unit_price:string;unit_ids:string[]};
function compactSku(sku:string){const match=sku.match(/^([A-Z]{2,3})-(\\d{6})-(\\d{2})$/);return match?`${match[1].slice(0,2)}${match[2].slice(-3)}-${Number(match[3])}`:sku;}
const money=(value:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value);
const numberFormat=(value:number)=>new Intl.NumberFormat("id-ID",{maximumFractionDigits:3}).format(value);
export default function SalesOrderForm({customers,warehouses,variants,mode="create",salesOrderId,initial}:{customers:Customer[];warehouses:Warehouse[];variants:Variant[];mode?:"create"|"edit";salesOrderId?:string;initial?:{customerId:string;warehouseId:string;orderDate:string;notes:string;paymentScheme:string;paymentDueDate:string|null;items:Item[]}}) {
 const [warehouseId,setWarehouseId]=useState(initial?.warehouseId??warehouses[0]?.id??"");
 const availableVariants=useMemo(()=>mode==="edit"?variants:variants.filter(v=>{
  const stock=v.stockByWarehouse[warehouseId];
  const tracked=v.tracking_type==="imei"||v.tracking_type==="serial";
  const availableUnits=v.unitsByWarehouse?.[warehouseId]??[];
  return tracked?availableUnits.length>0:(stock?.available??0)>0;
 }),[variants,warehouseId,mode]);
 const [items,setItems]=useState<Item[]>(initial?.items?.length?initial.items:[{product_variant_id:availableVariants[0]?.id??"",quantity:"1",unit_price:"0",unit_ids:[]}]);
 const usedVariantIds=useMemo(()=>new Set(items.map(item=>item.product_variant_id).filter(Boolean)),[items]);
 const canAddItem=availableVariants.some(variant=>!usedVariantIds.has(variant.id));
 const totalUnits=useMemo(()=>items.reduce((sum,item)=>{const variant=variants.find(v=>v.id===item.product_variant_id);const tracked=variant?.tracking_type==="imei"||variant?.tracking_type==="serial";return sum+(tracked?item.unit_ids.length:Number(item.quantity||0));},0),[items,variants]);
 const normalizedItems=useMemo(()=>items.map(item=>{const variant=variants.find(v=>v.id===item.product_variant_id);const tracked=variant?.tracking_type==="imei"||variant?.tracking_type==="serial";return {...item,quantity:tracked?String(item.unit_ids.length):item.quantity};}),[items,variants]);
 const [paymentScheme,setPaymentScheme]=useState(initial?.paymentScheme??"");
 const [paymentDueDate,setPaymentDueDate]=useState(initial?.paymentDueDate??"");
 const total=useMemo(()=>items.reduce((sum,item)=>{const variant=variants.find(v=>v.id===item.product_variant_id);const tracked=variant?.tracking_type==="imei"||variant?.tracking_type==="serial";const quantity=tracked?item.unit_ids.length:Number(item.quantity||0);return sum+quantity*Number(item.unit_price||0);},0),[items,variants]);
 const update=(index:number,key:keyof Item,value:string)=>setItems(rows=>rows.map((row,i)=>{
  if(i!==index)return row;
  if(key==="product_variant_id"){if(rows.some((other,otherIndex)=>otherIndex!==i&&other.product_variant_id===value))return row;return {...row,product_variant_id:value,unit_ids:[],quantity:"1"};}
  if(key==="quantity"){
   const variant=variants.find(v=>v.id===row.product_variant_id);
   const tracked=variant?.tracking_type==="imei"||variant?.tracking_type==="serial";
   const quantity=Number(value);
   return {...row,quantity:value,unit_ids:tracked&&Number.isInteger(quantity)&&quantity>=0?row.unit_ids.slice(0,quantity):row.unit_ids};
  }
  return {...row,[key]:value};
 }));
 const changeWarehouse=(nextWarehouse:string)=>{
  setWarehouseId(nextWarehouse);
  const nextAvailable=variants.filter(v=>{
   const stock=v.stockByWarehouse[nextWarehouse];
   const tracked=v.tracking_type==="imei"||v.tracking_type==="serial";
   const availableUnits=v.unitsByWarehouse?.[nextWarehouse]??[];
   return tracked?availableUnits.length>0:(stock?.available??0)>0;
  });
  setItems(rows=>{const used=new Set<string>();return rows.map(row=>{const keep=nextAvailable.some(v=>v.id===row.product_variant_id)&&!used.has(row.product_variant_id);const next=keep?row.product_variant_id:(nextAvailable.find(v=>!used.has(v.id))?.id??"");if(next)used.add(next);return {...row,product_variant_id:next,unit_ids:[],quantity:"1"};});});
 };
 const addItem=()=>setItems(rows=>{const used=new Set(rows.map(row=>row.product_variant_id));const next=availableVariants.find(variant=>!used.has(variant.id));return next?[...rows,{product_variant_id:next.id,quantity:"1",unit_price:"0",unit_ids:[]}]:rows;});
 const removeItem=(index:number)=>setItems(rows=>rows.filter((_,rowIndex)=>rowIndex!==index));
 const allUnitIds=items.flatMap(item=>item.unit_ids);
 const invalid=!customers.length||!warehouses.length||!availableVariants.length||items.length===0||new Set(items.map(item=>item.product_variant_id)).size!==items.length||new Set(allUnitIds).size!==allUnitIds.length||items.some(item=>{
  const variant=variants.find(v=>v.id===item.product_variant_id);
  const quantity=Number(item.quantity);
  return !variant||!Number.isFinite(quantity)||quantity<=0||(mode==="create"&&(variant.tracking_type==="imei"||variant.tracking_type==="serial")&&(!Number.isInteger(quantity)||item.unit_ids.length!==quantity))||!Number.isFinite(Number(item.unit_price))||Number(item.unit_price)<0;
 })||!paymentScheme||(paymentScheme==="credit"&&(!paymentDueDate||paymentDueDate<(initial?.orderDate??new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Jakarta"}))));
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
 <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Detail Penjualan</h2><p className="text-xs text-slate-500">Produk menggunakan Product Variant kanonis.</p></div><button type="button" onClick={addItem} disabled={!canAddItem} className="rounded-lg border border-blue-600 px-4 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-50 active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-40">+ Tambah Baris</button></div>
  <div className="mt-4 hidden lg:grid-cols-[minmax(360px,1fr)_160px_112px_140px_88px] items-center gap-3 border-y border-slate-200 bg-slate-50 px-3 py-3 text-center text-[11px] font-bold uppercase tracking-wide text-slate-600 lg:grid">
   <span className="text-left">Produk / IMEI</span><span className="text-right">Harga jual / unit</span><span className="text-right">Kuantitas</span><span className="text-right">Subtotal</span><span className="text-right">Aksi</span>
  </div>
  <div className="mt-3 space-y-3">
   {items.map((item,index)=>{
    const variant=variants.find(row=>row.id===item.product_variant_id);
    const stock=variant?.stockByWarehouse[warehouseId];
    const units=variant?.unitsByWarehouse?.[warehouseId]??[];
    const tracked=variant?.tracking_type==="imei"||variant?.tracking_type==="serial";
    const availableCount=tracked?units.length:(stock?.available??0);
    const selectedUnits=units.filter(unit=>item.unit_ids.includes(unit.id));
    return <div key={index} className="grid min-w-0 grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-3 lg:grid-cols-[minmax(360px,1fr)_160px_112px_140px_88px] lg:items-center lg:gap-3 lg:rounded-none lg:border-x-0 lg:border-t-0 lg:px-3 lg:py-4 lg:shadow-none">
     <div className="min-w-0 text-left">
      <label className="flex min-w-0 flex-col gap-1 text-left text-xs font-semibold text-slate-700">Produk / SKU
       <select value={item.product_variant_id} onChange={event=>update(index,"product_variant_id",event.target.value)} className="w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2.5 text-sm font-normal text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100">
        {availableVariants.filter(option=>option.id===item.product_variant_id||!items.some((other,otherIndex)=>otherIndex!==index&&other.product_variant_id===option.id)).map(option=><option key={option.id} value={option.id}>{option.product_name} · {option.variant_name??"Standar"} · {compactSku(option.variant_sku)} · {((option.tracking_type==="imei"||option.tracking_type==="serial")?(option.unitsByWarehouse?.[warehouseId]?.length??0):(option.stockByWarehouse[warehouseId]?.available??0))} Unit</option>)}
       </select>
      </label>
      <div className="mt-2 flex flex-nowrap items-center justify-center gap-x-3 whitespace-nowrap text-[11px]"><span className="font-semibold text-slate-700">{variant?compactSku(variant.variant_sku):"SKU"}</span><span className="text-slate-600">Tersedia: <strong className={availableCount>0?"text-emerald-700":"text-red-600"}>{availableCount} Unit</strong></span>{availableCount<=0&&<span className="font-semibold text-red-600">Stok kosong</span>}</div>
      {availableVariants.length===0&&<p className="mt-2 text-xs font-medium text-amber-700">Tidak ada SKU dengan stok tersedia di warehouse ini.</p>}
      {mode==="create"&&tracked&&<div className="mt-3 min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3 text-left">
       <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold text-slate-700">Pilih IMEI untuk SKU ini</span><span className="text-[11px] font-semibold tabular-nums text-slate-600">{item.unit_ids.length} dari {item.quantity||0} dipilih</span></div>
       <div className="max-h-40 overflow-auto border-y border-slate-200"><div className="min-w-max divide-y divide-slate-200">
        {units.map(unit=><label key={unit.id} className="grid grid-cols-[28px_max-content] items-center gap-2 whitespace-nowrap py-2 pr-3 text-left transition hover:bg-blue-50"><input aria-label={"Pilih IMEI "+unit.identifier} className="ml-1 h-4 w-4 accent-blue-600" type="checkbox" checked={item.unit_ids.includes(unit.id)} onChange={event=>setItems(rows=>rows.map((row,rowIndex)=>{if(rowIndex!==index)return row;const next=event.target.checked?[...row.unit_ids.filter(id=>id!==unit.id),unit.id]:row.unit_ids.filter(id=>id!==unit.id);return {...row,unit_ids:next,quantity:String(next.length)};}))}/><span className="whitespace-nowrap text-left font-mono text-xs font-semibold tabular-nums text-slate-800">{unit.identifier}</span></label>)}
       </div></div>
       {units.length===0&&<p className="py-2 text-xs text-amber-700">Tidak ada IMEI/unit berstatus tersedia di gudang ini.</p>}
       {selectedUnits.length>0&&<div className="mt-2 text-[11px] text-slate-700"><span className="font-semibold">Terpilih:</span> {selectedUnits.map(unit=>unit.identifier).join(", ")}</div>}
       <p className="mt-2 text-xs leading-relaxed text-slate-600">Centang nomor IMEI yang tercatat untuk SKU ini. Jumlah IMEI terpilih harus sama dengan kuantitas. SO tidak mengurangi stok; stok berkurang saat DO diposting.</p>
      </div>}
     </div>
     <label className="ml-auto flex w-full max-w-[190px] flex-col gap-1 text-right text-xs font-semibold text-slate-700 lg:items-end lg:justify-self-end">Harga jual / unit<input type="number" min="0" step="0.01" value={item.unit_price} onChange={event=>update(index,"unit_price",event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-right text-sm font-normal tabular-nums text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"/></label>
     {tracked?<div className="text-right lg:justify-self-end"><span className="block text-xs font-semibold text-slate-700">Kuantitas</span><span className="mt-2 block text-sm font-bold tabular-nums text-slate-800">{item.unit_ids.length} unit</span></div>:<label className="ml-auto flex w-full max-w-[190px] flex-col gap-1 text-right text-xs font-semibold text-slate-700 lg:items-end lg:justify-self-end">Kuantitas<input type="number" min="0.001" step="0.001" value={item.quantity} onChange={event=>update(index,"quantity",event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-right text-sm font-normal tabular-nums text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"/></label>}
     <div className="text-right lg:justify-self-end"><span className="block text-xs font-semibold text-slate-500 lg:hidden">Subtotal</span><span className="text-sm font-bold tabular-nums text-slate-800">{money(Number(item.quantity||0)*Number(item.unit_price||0))}</span></div>
     <div className="flex justify-end lg:justify-self-end"><button type="button" onClick={()=>removeItem(index)} className="min-w-[72px] rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 hover:text-red-700">Hapus</button></div>
    </div>;
   })}
   {items.length===0&&<div className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">Belum ada baris produk. Tekan <strong>Tambah Baris</strong> untuk memasukkan produk.</div>}
  </div>
  <div className="mt-5 grid gap-3 border-t pt-4 sm:grid-cols-2"><div className="rounded-lg bg-slate-50 p-3 text-right"><p className="text-xs font-semibold text-slate-500">Total Unit</p><p className="text-xl font-bold tabular-nums text-slate-900">{numberFormat(totalUnits)} Unit</p></div><div className="rounded-lg bg-blue-50 p-3 text-right"><p className="text-xs font-semibold text-blue-700">Total Penjualan</p><p className="text-xl font-bold tabular-nums text-slate-900">{money(total)}</p></div></div>
 </section>
 <input type="hidden" name="items" value={JSON.stringify(normalizedItems)}/><div className="flex flex-wrap justify-end gap-3"><Link href="/sales" className="rounded-lg border bg-white px-4 py-2.5 text-sm font-semibold">Batal</Link><button type="submit" disabled={invalid} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{mode==="edit"?"Simpan Perubahan":"Simpan SO"}</button></div>
 </form>;
}
