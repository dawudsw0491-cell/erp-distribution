import StatusBadge from "@/components/ui/status-badge";
import Link from "next/link";

type SalesRow = {
  id: string;
  sales_order_number: string;
  customer: string;
  warehouse: string;
  order_date: string;
  total: number | string | null;
  units: number;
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
const money = (value: number | string | null) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value ?? 0));
const date = (value: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));

export default function SalesOrdersTable({ rows }: { rows: SalesRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] border-separate border-spacing-0 text-center text-sm">
        <thead className="bg-slate-50">
          <tr className="text-xs font-bold text-slate-700">
            <th className="px-3 py-2 text-center align-middle">Nomor SO</th>
            <th className="px-3 py-2 text-center align-middle">Pelanggan</th>
            <th className="px-3 py-2 text-center align-middle">Warehouse</th>
            <th className="px-3 py-2 text-center align-middle">Tanggal</th>
            <th className="px-3 py-2 text-center align-middle">Total Unit</th>
            <th className="px-3 py-2 text-center align-middle">Nilai SO</th>
            <th className="px-3 py-2 text-center align-middle">Pembayaran</th>
            <th className="px-3 py-2 text-center align-middle">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-slate-200 even:bg-slate-50/70 hover:bg-blue-50/50">
              <td className="border-b border-slate-200 px-3 py-2 text-center align-middle font-semibold">
                <Link href={`/sales/${row.id}`} className="text-blue-700 hover:underline">{row.sales_order_number}</Link>
              </td>
              <td className="border-b border-slate-200 px-3 py-2 text-center align-middle text-slate-800">{row.customer}</td>
              <td className="border-b border-slate-200 px-3 py-2 text-center align-middle text-slate-700">{row.warehouse}</td>
              <td className="border-b border-slate-200 px-3 py-2 text-center align-middle whitespace-nowrap text-slate-700">{date(row.order_date)}</td>
              <td className="border-b border-slate-200 px-3 py-2 text-center align-middle whitespace-nowrap font-semibold tabular-nums text-slate-800">{new Intl.NumberFormat("id-ID",{maximumFractionDigits:3}).format(row.units)} Unit</td>
              <td className="border-b border-slate-200 px-3 py-2 text-center align-middle whitespace-nowrap font-medium tabular-nums text-slate-900">{money(row.total)}</td>
              <td className="border-b border-slate-200 px-3 py-2 text-center align-middle text-slate-700">{row.payment}</td>
              <td className="border-b border-slate-200 px-3 py-2 text-center align-middle">
                <StatusBadge status={row.status} label={statusLabels[row.status] ?? row.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
