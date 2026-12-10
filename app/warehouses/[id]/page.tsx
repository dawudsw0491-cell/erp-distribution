import StatusBadge from "@/components/ui/status-badge";
import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import ErpSidebar from "@/components/layout/erp-sidebar";
import ProductBackButton from "@/app/products/product-back-button";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import { getWarehouseMasterContext } from "@/lib/auth/warehouse-authorization";

type PageProps = { params: Promise<{ id: string }> };

export default async function WarehouseDetailPage({ params }: PageProps) {
  await connection();
  const { id } = await params;
  const [auth, updateAuth] = await Promise.all([
    getAuthorizationContext("master.view"),
    getWarehouseMasterContext(),
  ]);
  if (!auth.user) redirect("/login");
  if (!auth.authorized) redirect("/");
  const { data: warehouse, error } = await auth.supabase
    .from("warehouses")
    .select("id, warehouse_code, warehouse_name, address, city, province, postal_code, contact_person, phone, is_active, created_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Gagal mengambil detail warehouse.");
  if (!warehouse) notFound();

  return (
    <div className="flex min-h-screen bg-slate-100">
      <ErpSidebar activePath="/warehouses" />
      <main className="min-w-0 flex-1 p-6 md:p-8 hexa-master-data-theme">
        <div className="mx-auto max-w-7xl">
          <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <ProductBackButton href="/warehouses" label="Kembali ke daftar warehouse" variant="purchase" />
                <h1 className="text-2xl font-bold text-slate-900">Detail Warehouse</h1>
              </div>
              <p className="mt-1 text-sm text-slate-600">Informasi lengkap lokasi penyimpanan warehouse.</p>
            </div>
            {updateAuth.authorized && (
              <Link href={`/warehouses/${id}/edit`} className="hexa-customer-primary-action inline-flex items-center justify-center rounded-lg border px-5 py-2.5 text-sm font-semibold transition active:scale-[0.97]">
                Edit Warehouse
              </Link>
            )}
          </header>

          <section className="mb-5 rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Kode Warehouse</p>
            <p className="mt-1 text-xl font-bold text-[#17365D]">{warehouse.warehouse_code}</p>
            <p className="mt-2 text-base font-semibold text-slate-900">{warehouse.warehouse_name}</p>
            <div className="mt-2"><StatusBadge status={warehouse.is_active ? "active" : "inactive"} label={warehouse.is_active ? "Aktif" : "Nonaktif"} /></div>
          </section>

          <div className="grid gap-5 md:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 font-semibold text-slate-900">Alamat Warehouse</h2>
              <dl className="space-y-3 text-sm">
                <div><dt className="text-slate-500">Alamat Lengkap</dt><dd className="mt-1 font-medium text-slate-900">{warehouse.address || "-"}</dd></div>
                <div><dt className="text-slate-500">Kota</dt><dd className="mt-1 font-medium text-slate-900">{warehouse.city || "-"}</dd></div>
                <div><dt className="text-slate-500">Provinsi</dt><dd className="mt-1 font-medium text-slate-900">{warehouse.province || "-"}</dd></div>
                <div><dt className="text-slate-500">Kode Pos</dt><dd className="mt-1 font-medium text-slate-900">{warehouse.postal_code || "-"}</dd></div>
              </dl>
            </section>
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 font-semibold text-slate-900">Informasi Kontak</h2>
              <dl className="space-y-3 text-sm">
                <div><dt className="text-slate-500">Contact Person</dt><dd className="mt-1 font-medium text-slate-900">{warehouse.contact_person || "-"}</dd></div>
                <div><dt className="text-slate-500">Nomor Telepon</dt><dd className="mt-1 font-medium text-slate-900">{warehouse.phone || "-"}</dd></div>
              </dl>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
