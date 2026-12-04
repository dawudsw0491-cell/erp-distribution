"use client";

import Link from "next/link";

const tools = [
  { title: "Reset Database", description: "Kelola penghapusan data operasional dengan backup dan konfirmasi berlapis.", href: "/settings/database-reset" },
  { title: "Reset Role & Akses", description: "Pulihkan konfigurasi akses berbasis role tanpa menghapus akun pengguna.", href: "/settings/role-reset" },
  { title: "Backup Database", description: "Ekspor data sistem ke spreadsheet terstruktur dan laporan PDF.", href: "/settings/database-backup" },
];

export default function SettingsDataTools() {
  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
      <div>
        <h2 className="font-semibold text-slate-900">Database & Keamanan</h2>
        <p className="mt-1 text-sm text-slate-500">Administrasi data terpisah dari modul operasional.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {tools.map((item) => (
          <Link key={item.href} href={item.href} className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300 hover:shadow-md">
            <h3 className="font-semibold text-slate-900 group-hover:text-blue-700">{item.title}</h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">{item.description}</p>
            <span className="mt-4 inline-flex text-sm font-semibold text-blue-700">Buka submodul →</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
