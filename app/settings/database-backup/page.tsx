import Link from "next/link";
import { connection } from "next/server";
import { requireSettingsOwner } from "../settings-admin-guard";


export default async function DatabaseBackupPage() {
  await connection();
  await requireSettingsOwner();
  return (
    <main className="min-h-screen bg-slate-100 p-5 md:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header>
          <Link href="/settings" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700">← Kembali</Link>
          <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-blue-700">Database Administration</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Backup Database</h1>
          <p className="mt-2 text-sm text-slate-600">Ekspor data terpilih dari database aktif. Proses hanya membaca data dan tidak mengubah tabel sumber.</p>
        </header>
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-slate-900">Unduh Backup</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Workbook mencakup ringkasan, log backup, master data, inventory, pembelian, penjualan, role & akses, serta audit dan identitas usaha.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a href="/settings/database-backup/export" className="inline-flex rounded-lg bg-[#071D36] px-5 py-2.5 text-sm font-semibold !text-white">Download Spreadsheet</a>
            <a href="/settings/database-backup/report" target="_blank" rel="noreferrer" className="inline-flex rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800">Buka Laporan PDF</a>
          </div>
          <p className="mt-4 text-xs text-slate-500">Spreadsheet menggunakan format XML Spreadsheet yang dapat dibuka di Microsoft Excel. Laporan PDF dibuka pada halaman cetak browser; pilih Save as PDF.</p>
        </section>
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-semibold text-amber-900">Batas backup</h2>
          <p className="mt-2 text-sm leading-6 text-amber-800">Backup ini mencakup tabel aplikasi yang didaftarkan. Tidak mencakup binary Storage, konfigurasi proyek, secret, maupun sistem internal Supabase Auth. Periksa sheet Log Backup untuk status baca setiap tabel.</p>
        </section>
      </div>
    </main>
  );
}
