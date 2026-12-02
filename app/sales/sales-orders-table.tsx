import Link from "next/link";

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

const statusLabels: Record<string, string> = {
  draft: "Draft",
  confirmed: "Dikonfirmasi",
  partially_delivered: "Terkirim Sebagian",
  delivered: "Selesai",
  cancelled: "Dibatalkan",
  partially_returned: "Retur Sebagian",
  returned: "Diretur",
};
const statusStyles: Record<string, string> = {
  draft: "text-slate-600",
  confirmed: "text-blue-700",
  partially_delivered: "text-amber-700",
  delivered: "text-emerald-700",
  cancelled: "text-red-700",
  partially_returned: "text-orange-700",
  returned: "text-violet-700",
};
const money = (value: number | string | null) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value ?? 0));
const date = (value: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));

export default function SalesOrdersTable({ rows }: { rows: SalesRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] border-separate border-spacing-0 text-left text-sm">
        <thead className="bg-slate-50">
          <tr className="text-xs font-bold text-slate-700">
            <th className="px-5 py-3 text-left">Nomor SO</th>
            <th className="px-5 py-3 text-left">Pelanggan</th>
            <th className="px-5 py-3 text-left">Warehouse</th>
            <th className="px-5 py-3 text-center">Tanggal</th>
            <th className="px-5 py-3 text-right">Nilai</th>
            <th className="px-5 py-3 text-left">Pembayaran</th>
            <th className="px-5 py-3 text-center">Status</th>
            <th className="px-5 py-3 text-center">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-slate-200 even:bg-slate-50/70 hover:bg-blue-50/50">
              <td className="border-b border-slate-200 px-5 py-4 font-semibold">
                <Link href={`/sales/${row.id}`} className="text-blue-700 hover:underline">{row.sales_order_number}</Link>
              </td>
              <td className="border-b border-slate-200 px-5 py-4 text-slate-800">{row.customer}</td>
              <td className="border-b border-slate-200 px-5 py-4 text-slate-700">{row.warehouse}</td>
              <td className="border-b border-slate-200 px-5 py-4 text-center whitespace-nowrap text-slate-700">{date(row.order_date)}</td>
              <td className="border-b border-slate-200 px-5 py-4 text-right whitespace-nowrap font-medium tabular-nums text-slate-900">{money(row.total)}</td>
              <td className="border-b border-slate-200 px-5 py-4 text-slate-700">{row.payment}</td>
              <td className="border-b border-slate-200 px-5 py-4 text-center">
                <span className={`whitespace-nowrap font-semibold ${statusStyles[row.status] ?? "text-slate-700"}`}>{statusLabels[row.status] ?? row.status}</span>
              </td>
              <td className="border-b border-slate-200 px-5 py-4 text-center">
                <Link href={`/sales/${row.id}`} className="font-semibold text-blue-700 hover:underline">Detail</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
