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
  draft: "border-slate-600 bg-slate-600 text-white",
  confirmed: "border-blue-600 bg-blue-600 text-white",
  partially_delivered: "border-amber-600 bg-amber-600 text-white",
  delivered: "border-emerald-600 bg-emerald-600 text-white",
  cancelled: "border-red-600 bg-red-600 text-white",
  partially_returned: "border-orange-600 bg-orange-600 text-white",
  returned: "border-violet-600 bg-violet-600 text-white",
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
                <span data-sales-status={row.status} style={{ color: "#FFFFFF", WebkitTextFillColor: "#FFFFFF" }} className={`hexa-sales-status-badge inline-flex items-center justify-center whitespace-nowrap rounded-md border px-3 py-1 text-xs font-semibold text-white ${statusStyles[row.status] ?? "border-slate-600 bg-slate-600 text-white"}`}>{statusLabels[row.status] ?? row.status}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
