import Link from "next/link";
import { connection } from "next/server";
import { requireSettingsOwner } from "../settings-admin-guard";


export default async function Page() {
  await connection();
  await requireSettingsOwner();
  return (
    <main className="min-h-screen bg-slate-100 p-5 md:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header><Link href="/settings" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700">← Kembali</Link><p className="mt-5 text-xs font-semibold uppercase tracking-wider text-blue-700">Database Administration</p><h1 className="mt-2 text-2xl font-bold text-slate-900">Reset Database</h1><p className="mt-2 text-sm text-slate-600">Reset data operasional sistem dengan perlindungan data inti.</p></header>
        <section className="rounded-xl border border-amber-300 bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-amber-900">Tindakan reset dikunci</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">Daftar tabel transaksi yang aman untuk direset, dependensi foreign key, dan aturan mempertahankan master data belum ditetapkan sebagai baseline reset. Mengaktifkan penghapusan sekarang berisiko merusak histori transaksi dan sinkronisasi inventory.</p>
          <p className="mt-3 text-sm leading-6 text-slate-600">Tidak ada data yang dihapus atau diubah dari halaman ini. Fitur akan diaktifkan setelah baseline pemulihan tervalidasi dan backup penuh dapat dipulihkan.</p>
          <Link href="/settings/database-backup" className="mt-5 inline-flex rounded-lg bg-[#071D36] px-5 py-2.5 text-sm font-semibold !text-white">Buka Backup Database</Link>
        </section>
      </div>
    </main>
  );
}
