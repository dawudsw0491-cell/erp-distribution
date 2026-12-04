import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import ErpSidebar from "@/components/layout/erp-sidebar";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import CompanyIdentityForm from "./company-identity-form";

type SettingItem = {
  title: string;
  description: string;
  href: string;
};

function SettingCard({
  item,
}: {
  item: SettingItem;
}) {
  return (
    <Link
      href={item.href}
      className="group flex min-h-[112px] items-start justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-300 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold text-slate-900 group-hover:text-blue-700">
            {item.title}
          </h2>
          <p className="mt-1.5 text-sm leading-5 text-slate-600">
            {item.description}
          </p>
        </div>
        <span aria-hidden="true" className="text-lg text-slate-400 group-hover:text-blue-600">
          →
        </span>
      </div>
    </Link>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await connection();
  const notice = await searchParams;

  const [
    usersAccess,
    masterAccess,
    auditAccess,
  ] = await Promise.all([
    getAuthorizationContext("users.manage"),
    getAuthorizationContext("master.view"),
    getAuthorizationContext("audit.view"),
  ]);

  const user = usersAccess.user ?? masterAccess.user ?? auditAccess.user;
  const profile = usersAccess.profile ?? masterAccess.profile ?? auditAccess.profile;

  if (!user) {
    redirect("/login");
  }

  const { data: companyProfile } = usersAccess.authorized
    ? await usersAccess.supabase.from("company_profile").select("company_name,legal_name,logo_url,address,phone,email,website,tax_number").eq("id", 1).maybeSingle()
    : { data: null };

  const availableItems: SettingItem[] = [];

  if (usersAccess.authorized) {
    availableItems.push({
      title: "Pengguna dan Akses",
      description: "Kelola akun, role, dan status pengguna.",
      href: "/users",
    });
  }

  if (masterAccess.authorized) {
    availableItems.push({
      title: "Master Data",
      description: "Kelola produk, pelanggan, supplier, dan referensi.",
      href: "/master-data",
    });

    availableItems.push({
      title: "Gudang",
      description: "Kelola gudang dan lokasi operasional.",
      href: "/warehouses",
      permissionLabel: "master.view",
    });
  }

  if (profile) {
    availableItems.push(
      {
        title: "Reset Database",
        description: "Administrasi reset data operasional.",
        href: "/settings/database-reset",
      },
      {
        title: "Reset Role & Akses",
        description: "Pemulihan konfigurasi role dan permission.",
        href: "/settings/role-reset",
      },
      {
        title: "Backup Database",
        description: "Ekspor data dan laporan backup.",
        href: "/settings/database-backup",
      },
    );
  }

  if (!profile || availableItems.length === 0) {
    return (
      <div className="flex min-h-screen bg-slate-100">
        <ErpSidebar activePath="/settings" />
        <main className="flex flex-1 items-center justify-center p-6">
          <section className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h1 className="text-xl font-bold text-slate-900">Akses Pengaturan Ditolak</h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Akun aktif tidak memiliki permission administrasi yang diperlukan untuk membuka Pengaturan.
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Kembali ke Dashboard
            </Link>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-100 md:h-screen md:min-h-0 md:overflow-hidden">
      <ErpSidebar activePath="/settings" />
      <main className="min-w-0 flex-1 overflow-y-auto p-5 md:p-8">
        <div className="mx-auto max-w-6xl space-y-7">
          <header>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
              Administration
            </p>
            <h1 className="hexa-primary-title mt-2 text-2xl font-bold text-slate-900">Pengaturan Sistem</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              Pusat akses ke konfigurasi dan administrasi yang sudah tersedia. Setiap menu tetap menggunakan permission dan validasi pada modul sumbernya.
            </p>
          </header>

          {usersAccess.authorized && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-5">
                <h2 className="font-semibold text-slate-900">Identitas Usaha</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">Kelola identitas penerbit invoice dan dokumen usaha. Perubahan nama dan informasi usaha digunakan pada tampilan invoice cetak.</p>
              </div>
              {notice.saved === "company_profile" && <p className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Identitas usaha berhasil disimpan.</p>}
              {notice.error && <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">Identitas usaha gagal diproses ({notice.error}). Periksa data dan izin akses.</p>}
              <CompanyIdentityForm profile={companyProfile} />
            </section>
          )}

          <section className="settings-admin-section space-y-4">
            <div>
              <h2 className="font-semibold text-slate-900">Administrasi Sistem</h2>
              <p className="mt-1 text-sm text-slate-500">
                Akses modul, master data, dan pengelolaan database.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {availableItems.map((item) => (
                <SettingCard key={item.href} item={item} />
              ))}
            </div>
          </section>

          {auditAccess.authorized && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-slate-900">Audit trail</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Permission audit.view tersedia, tetapi halaman penelusuran audit terpusat belum tersedia. Catatan audit yang sudah ada tetap dikelola melalui modul sumbernya.
              </p>
            </section>
          )}

          <section className="rounded-xl border border-amber-200 bg-amber-50 p-5">
            <h2 className="font-semibold text-amber-900">Konfigurasi sistem lanjutan belum tersedia</h2>
            <p className="mt-2 text-sm leading-6 text-amber-800">
              Penomoran dokumen, mata uang, pajak, periode akuntansi, dan preferensi operasional masih memerlukan rancangan dan validasi terpisah. Identitas usaha untuk invoice dikelola pada bagian di atas.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
