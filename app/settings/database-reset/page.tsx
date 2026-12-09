import Link from "next/link";
import { connection } from "next/server";
import { requireSettingsOwner } from "../settings-admin-guard";
import { resetDatabaseAction } from "./actions";

type PageProps = {
  searchParams: Promise<{ error?: string; reset?: string; deleted?: string }>;
};

const errorMessages: Record<string, string> = {
  invalid_pin: "PIN Owner harus terdiri dari 4 digit.",
  confirmation_mismatch: "Teks konfirmasi tidak sesuai.",
  security_config: "Konfigurasi keamanan server belum tersedia.",
  owner_credential_unavailable: "Kredensial Owner tidak tersedia atau akun tidak aktif.",
  pin_locked: "Akun Owner sedang terkunci sementara karena percobaan PIN gagal.",
  invalid_owner_pin: "PIN Owner tidak valid. Reset dibatalkan.",
  storage_cleanup_failed: "Pembersihan file logo gagal; sebagian file mungkin sudah terhapus. Reset tabel database tidak dijalankan.",
  reset_failed: "Reset tabel database gagal dan transaksinya dibatalkan. Pembersihan logo mungkin sudah terjadi; referensi logo dibersihkan. Periksa log server.",
};

export default async function Page({ searchParams }: PageProps) {
  await connection();
  await requireSettingsOwner();
  const params = await searchParams;

  return (
    <main className="min-h-screen bg-slate-100 p-5 md:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header>
          <Link href="/settings" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700">
            ← Kembali
          </Link>
          <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-blue-700">Database Administration</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Reset Database</h1>
          <p className="mt-2 text-sm text-slate-600">Hapus data bisnis dan kembalikan sistem ke kondisi awal tanpa menghapus akun akses.</p>
        </header>

        {params.reset === "success" && (
          <section role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            Reset database berhasil. {Number(params.deleted ?? 0).toLocaleString("id-ID")} baris data telah dihapus dari tabel sasaran. Verifikasi database dilakukan dalam transaksi reset.
          </section>
        )}
        {params.error && (
          <section role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {errorMessages[params.error] ?? "Reset tidak dapat dijalankan."}
          </section>
        )}

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
          <h2 className="font-semibold text-slate-900">Data yang akan dihapus</h2>
          <p className="mt-1 text-sm text-slate-600">Reset mencakup seluruh data yang dimasukkan melalui modul bisnis HEXA CORE.</p>
          <ul className="mt-4 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
            <li>• Identitas usaha, nama, alamat, pajak, dan logo</li>
            <li>• Produk, kategori, merek, model, varian, atribut, SKU</li>
            <li>• Pelanggan, supplier, kontak, alamat, rekening</li>
            <li>• Gudang dan akses gudang pengguna</li>
            <li>• Purchase Order dan Goods Receipt</li>
            <li>• Stock, inventory movement, valuasi, IMEI, serial</li>
            <li>• Stock opname dan hasil perhitungan</li>
            <li>• Sales Order, Delivery Order, invoice, pembayaran</li>
            <li>• Retur penjualan dan penerimaan</li>
            <li>• Data staging impor wilayah</li>
          </ul>
          <div className="mt-5 rounded-lg border border-blue-200 bg-blue-50 p-4">
            <h3 className="text-sm font-semibold text-blue-900">Data yang dipertahankan</h3>
            <p className="mt-1 text-sm leading-6 text-blue-800">
              Akun login dan PIN pengguna, profil pengguna, role, permission, konfigurasi integrasi, referensi wilayah Indonesia, audit keamanan pengguna, serta struktur database dan sistem.
            </p>
          </div>
        </section>

        <section className="rounded-xl border border-red-300 bg-white p-5 shadow-sm md:p-6">
          <h2 className="font-semibold text-red-800">Konfirmasi reset permanen</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            Backup tidak diwajibkan. Semua data bisnis pada daftar di atas akan dihapus permanen dan tidak dapat dipulihkan dari fitur ini. Pastikan tindakan ini memang diperlukan.
          </p>

          <form action={resetDatabaseAction} className="mt-5 space-y-4">
            <div>
              <label htmlFor="owner_pin" className="mb-1.5 block text-sm font-medium text-slate-700">PIN Owner (4 digit)</label>
              <input
                id="owner_pin"
                name="owner_pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4}"
                minLength={4}
                maxLength={4}
                autoComplete="off"
                required
                className="w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2.5 text-sm tracking-[0.35em] outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                placeholder="••••"
              />
            </div>
            <div>
              <label htmlFor="confirmation" className="mb-1.5 block text-sm font-medium text-slate-700">Ketik RESET HEXA CORE untuk mengonfirmasi</label>
              <input
                id="confirmation"
                name="confirmation"
                type="text"
                autoComplete="off"
                required
                className="w-full max-w-sm rounded-lg border border-slate-300 px-3 py-2.5 text-sm uppercase outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                placeholder="RESET HEXA CORE"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center rounded-lg bg-red-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-800 active:scale-[0.98] active:bg-red-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
            >
              Reset Seluruh Data Bisnis
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
