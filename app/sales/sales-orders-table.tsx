"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Check, ChevronDown, Copy, MoreHorizontal } from "lucide-react";

type SalesRow = {
  id: string;
  sales_order_number: string;
  customer: string;
  warehouse: string;
  order_date: string;
  total: number | string | null;
  payment: string;
  status: string;
};

const statusStyles: Record<string, string> = {
  draft: "bg-slate-200 text-slate-800",
  confirmed: "bg-sky-100 text-sky-800",
  partially_delivered: "bg-amber-100 text-amber-900",
  delivered: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-rose-100 text-rose-800",
  partially_returned: "bg-orange-100 text-orange-900",
  returned: "bg-violet-100 text-violet-800",
};
const statusLabels: Record<string, string> = {
  draft: "Draft",
  confirmed: "Dikonfirmasi",
  partially_delivered: "Terkirim Sebagian",
  delivered: "Selesai",
  cancelled: "Dibatalkan",
  partially_returned: "Retur Sebagian",
  returned: "Diretur",
};
const money = (value: number | string | null) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value ?? 0));
const date = (value: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));

export default function SalesOrdersTable({ rows }: { rows: SalesRow[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [menuId, setMenuId] = useState<string | null>(null);
  const allSelected = rows.length > 0 && rows.every((row) => selected.includes(row.id));
  const selectedRows = useMemo(() => rows.filter((row) => selected.includes(row.id)), [rows, selected]);

  function toggleOne(id: string) {
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }
  function toggleAll() {
    setSelected((current) => allSelected
      ? current.filter((id) => !rows.some((row) => row.id === id))
      : [...new Set([...current, ...rows.map((row) => row.id)])]);
  }
  async function copyNumbers(numbers: string[]) {
    try {
      await navigator.clipboard.writeText(numbers.join("\\n"));
    } catch {
      const field = document.createElement("textarea");
      field.value = numbers.join("\\n");
      document.body.appendChild(field);
      field.select();
      document.execCommand("copy");
      field.remove();
    }
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1120px] border-separate border-spacing-0 text-left text-sm">
        <thead>
          <tr className="bg-[#EAF1F7] text-[11px] font-bold uppercase tracking-wide text-[#17365D]">
            <th className="w-12 px-4 py-3 text-center">
              <input aria-label="Pilih semua penjualan pada halaman ini" type="checkbox" checked={allSelected} onChange={toggleAll} className="h-4 w-4 cursor-pointer accent-blue-700" />
            </th>
            <th className="px-4 py-3">Nomor SO</th>
            <th className="px-4 py-3">Pelanggan</th>
            <th className="px-4 py-3">Warehouse</th>
            <th className="px-4 py-3">Tanggal</th>
            <th className="px-4 py-3 text-right">Nilai</th>
            <th className="px-4 py-3">Pembayaran</th>
            <th className="px-4 py-3">Status</th>
            <th className="w-14 px-4 py-3 text-center">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const checked = selected.includes(row.id);
            return (
              <tr key={row.id} className={`group border-b border-slate-200 transition-colors hover:bg-blue-50/70 ${checked ? "bg-blue-50" : "bg-white even:bg-slate-50/70"}`}>
                <td className="border-b border-slate-200 px-4 py-3 text-center">
                  <input aria-label={`Pilih ${row.sales_order_number}`} type="checkbox" checked={checked} onChange={() => toggleOne(row.id)} className="h-4 w-4 cursor-pointer accent-blue-700" />
                </td>
                <td className="border-b border-slate-200 px-4 py-3 font-semibold">
                  <Link href={`/sales/${row.id}`} className="text-[#0759A5] hover:text-blue-800 hover:underline">{row.sales_order_number}</Link>
                </td>
                <td className="border-b border-slate-200 px-4 py-3 text-slate-800">{row.customer}</td>
                <td className="border-b border-slate-200 px-4 py-3 text-slate-700">{row.warehouse}</td>
                <td className="border-b border-slate-200 px-4 py-3 whitespace-nowrap text-slate-700">{date(row.order_date)}</td>
                <td className="border-b border-slate-200 px-4 py-3 whitespace-nowrap text-right font-medium tabular-nums text-slate-900">{money(row.total)}</td>
                <td className="border-b border-slate-200 px-4 py-3 text-slate-700">{row.payment}</td>
                <td className="border-b border-slate-200 px-4 py-3">
                  <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${statusStyles[row.status] ?? "bg-slate-200 text-slate-800"}`}>
                    <span className="mr-1.5">●</span>{statusLabels[row.status] ?? row.status}
                  </span>
                </td>
                <td className="relative border-b border-slate-200 px-4 py-3 text-center">
                  <button type="button" aria-label={`Menu ${row.sales_order_number}`} aria-expanded={menuId === row.id} onClick={() => setMenuId((current) => current === row.id ? null : row.id)} className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-200 hover:text-slate-900 active:scale-95">
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                  {menuId === row.id && (
                    <div className="absolute right-4 top-11 z-20 min-w-44 rounded-lg border border-slate-200 bg-white p-1 text-left shadow-lg">
                      <Link href={`/sales/${row.id}`} onClick={() => setMenuId(null)} className="block rounded-md px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">Lihat detail</Link>
                      <button type="button" onClick={() => { void copyNumbers([row.sales_order_number]); setMenuId(null); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"><Copy className="h-3.5 w-3.5" />Salin nomor SO</button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {selectedRows.length > 0 && (
        <div className="sticky bottom-3 z-10 mx-auto mt-3 flex w-fit max-w-full flex-wrap items-center gap-2 rounded-full bg-[#101321] px-4 py-2.5 text-white shadow-xl">
          <button type="button" aria-label="Batalkan pilihan" onClick={() => setSelected([])} className="rounded-full px-2 py-1 text-slate-300 transition hover:bg-white/10 active:scale-95">×</button>
          <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold tabular-nums">{selectedRows.length}</span>
          <span className="mr-2 text-sm font-semibold">transaksi dipilih</span>
          <button type="button" onClick={() => void copyNumbers(selectedRows.map((row) => row.sales_order_number))} className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold transition hover:bg-white/25 active:scale-95"><Copy className="h-4 w-4" />Salin nomor SO</button>
          <button type="button" onClick={() => setSelected([])} className="rounded-full px-3 py-2 text-sm font-semibold text-slate-300 transition hover:bg-white/10 active:scale-95">Selesai</button>
        </div>
      )}
    </div>
  );
}
