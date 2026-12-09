"use client";

import {useState} from "react";
import {recordInvoicePaymentAction} from "../actions";

const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Jakarta"});

export default function PaymentEntryForm({invoiceId,balance}:{invoiceId:string;balance:number}){
 const [amount,setAmount]=useState("");
 return <form action={recordInvoicePaymentAction} className="mt-5 grid gap-3 border-t border-slate-200 bg-transparent pt-5 shadow-none sm:grid-cols-2">
  <input type="hidden" name="invoice_id" value={invoiceId}/>
  <label className="text-sm">Tanggal<input type="date" name="payment_date" defaultValue={today()} required className="mt-1 w-full rounded-lg border px-3 py-2"/></label>
  <label className="text-sm">Nominal<div className="mt-1 flex gap-2"><input type="number" name="amount" min="1" max={balance} step="0.01" required value={amount} onChange={event=>setAmount(event.target.value)} className="min-w-0 flex-1 rounded-lg border px-3 py-2"/><button type="button" onClick={()=>setAmount(String(balance))} className="shrink-0 rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">Isi Sisa Tagihan</button></div></label>
  <label className="text-sm">Metode<select name="payment_method" className="mt-1 w-full rounded-lg border px-3 py-2"><option value="cash">Tunai</option><option value="bank_transfer">Transfer Bank</option><option value="card">Kartu</option><option value="other">Lainnya</option></select></label>
  <label className="text-sm">Nomor Referensi<input name="reference_number" maxLength={120} className="mt-1 w-full rounded-lg border px-3 py-2"/></label>
  <label className="text-sm sm:col-span-2">Catatan<input name="notes" maxLength={2000} className="mt-1 w-full rounded-lg border px-3 py-2"/></label>
  <div className="sm:col-span-2"><button className="hexa-invoice-payment-submit rounded-lg bg-[#071D36] px-5 py-2.5 text-sm font-semibold text-white">Catat Pembayaran</button></div>
 </form>;
}
