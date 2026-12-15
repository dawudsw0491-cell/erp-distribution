
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import ErpSidebar from "@/components/layout/erp-sidebar";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import { getWarehouseMasterContext } from "@/lib/auth/warehouse-authorization";
import { updateWarehouseStatusAction } from "./actions";
import StatusSwitch from "@/app/products/status-switch";
import WarehouseSearchForm from "./warehouse-search-form";

type Warehouse = {
  id: string;
  warehouse_code: string;
  warehouse_name: string;
  address: string | null;
  city: string | null;
  province: string | null;
  postal_code: string | null;
  contact_person: string | null;
  phone: string | null;
  is_active: boolean;
  created_at: string;
};

type SearchParams = {
  q?: string;
  status?: string;
  page?: string;
  success?: string;
};

async function WarehousePageContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();

  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const status = params.status ?? "all";
  const currentPage = Math.min(100000, Math.max(1, Math.floor(Number(params.page) || 1)));
  const pageSize = 10;

  const [auth, warehouseMasterAuth] = await Promise.all([
    getAuthorizationContext("master.view"),
    getWarehouseMasterContext(),
  ]);

  if (!auth.user) redirect("/login");
  if (!auth.authorized) redirect("/");

  const canCreateWarehouse = warehouseMasterAuth.authorized;
  const canManageWarehouseStatus = warehouseMasterAuth.authorized;

  let query = auth.supabase
    .from("warehouses")
    .select(
      "id, warehouse_code, warehouse_name, address, city, province, postal_code, contact_person, phone, is_active, created_at",
      { count: "exact" }
    );

  if (q) {
    const safeSearch = q.replace(/[,%()]/g, " ");
    query = query.or(
      `warehouse_code.ilike.%${safeSearch}%,warehouse_name.ilike.%${safeSearch}%,city.ilike.%${safeSearch}%`
    );
  }

  if (status === "active") {
    query = query.eq("is_active", true);
  } else if (status === "inactive") {
    query = query.eq("is_active", false);
  }

  const from = (currentPage - 1) * pageSize;

  const [
    { data, error, count },
    { count: activeCount },
    { count: inactiveCount },
  ] = await Promise.all([
    query.order("warehouse_name", { ascending: true }).range(from, from + pageSize - 1),
    auth.supabase.from("warehouses").select("*", { count: "exact", head: true }).eq("is_active", true),
    auth.supabase.from("warehouses").select("*", { count: "exact", head: true }).eq("is_active", false),
  ]);

  if (error) {
    throw new Error("Gagal mengambil data warehouse.");
  }

  const warehouseList = (data ?? []) as Warehouse[];
  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  if (currentPage > totalPages) {
    const canonicalParams = new URLSearchParams();
    if (q) canonicalParams.set("q", q);
    if (status !== "all") canonicalParams.set("status", status);
    canonicalParams.set("page", String(totalPages));
    redirect(`/warehouses?${canonicalParams.toString()}`);
  }

  function pageUrl(page: number) {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (status !== "all") search.set("status", status);
    search.set("page", String(page));
    return `/warehouses?${search.toString()}`;
  }

  return (
    <div className="flex min-h-screen bg-slate-100">
      <ErpSidebar activePath="/warehouses" />

      <main className="min-w-0 flex-1 p-6 md:p-8 hexa-master-data-theme">
        <div className="mx-auto max-w-7xl">
          <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                MASTER WAREHOUSE
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Administrasi lokasi penyimpanan dan status gudang.
              </p>
            </div>

            {canCreateWarehouse && (
              <Link
                href="/warehouses/new"
                className="hexa-customer-primary-action inline-flex items-center justify-center rounded-lg border px-5 py-2.5 text-sm font-semibold transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
              >
                + Buat Warehouse
              </Link>
            )}
          </div>

          
{params.success === "created" && (
  <div className="mb-5 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
    Warehouse berhasil ditambahkan.
  </div>
)}

{params.success === "updated" && (
  <div className="mb-5 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
    Warehouse berhasil diperbarui.
  </div>
)}

          
          <div id="warehouse-stat-cards" className="mb-6 grid grid-cols-3 gap-2 sm:gap-4">
            <div className="hexa-warehouse-stat-card min-w-0 rounded-xl border p-3 sm:p-5">
              <p className="text-sm text-slate-500">Total Warehouse</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {activeCount !== null && inactiveCount !== null
                  ? activeCount + inactiveCount
                  : "-"}
              </p>
            </div>

            <div className="hexa-warehouse-stat-card min-w-0 rounded-xl border p-3 sm:p-5">
              <p className="text-sm text-slate-500">Warehouse Aktif</p>
              <p className="mt-2 text-2xl font-bold text-green-600">
                {activeCount ?? "-"}
              </p>
            </div>

            <div className="hexa-warehouse-stat-card min-w-0 rounded-xl border p-3 sm:p-5">
              <p className="text-sm font-semibold">Warehouse Nonaktif</p>
              <p className="mt-2 text-2xl font-bold">
                {inactiveCount ?? "-"}
              </p>
            </div>
          </div>

          <WarehouseSearchForm initialKeyword={q} initialStatus={status} />

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table id="warehouse-list-table" className="hexa-master-data-table w-full text-sm">
                <thead className="text-xs uppercase">
                  <tr>
                    <th className="px-3 py-2 text-center align-middle">Kode</th>
                    <th className="px-3 py-2 text-center align-middle">Nama Warehouse</th>
                    <th className="px-3 py-2 text-center align-middle">Lokasi</th>
                    <th className="px-3 py-2 text-center align-middle">Contact Person</th>
                    <th className="px-3 py-2 text-center align-middle">Telepon</th>
                    <th className="px-3 py-2 text-center align-middle">Status</th>
                    
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {warehouseList.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-12 text-center text-slate-500 align-middle"
                      >
                        Belum ada data warehouse.
                      </td>
                    </tr>
                  ) : (
                    warehouseList.map((warehouse) => (
                      <tr key={warehouse.id} className="transition-colors hover:bg-[#DCEAF5]">
                        <td className="whitespace-nowrap px-3 py-2 text-center font-semibold text-[#17365D] align-middle">
                          <Link href={`/warehouses/${warehouse.id}`} className="hover:underline">{warehouse.warehouse_code}</Link>
                        </td>
                        <td className="px-3 py-2 font-medium text-center align-middle">{warehouse.warehouse_name}</td>
                        <td className="px-3 py-2 text-center text-slate-600 align-middle">
                          {[warehouse.city, warehouse.province]
                            .filter(Boolean)
                            .join(", ") || "-"}
                        </td>
                        <td className="px-3 py-2 text-center text-slate-600 align-middle">
                          {warehouse.contact_person || "-"}
                        </td>
                        <td className="px-3 py-2 text-center text-slate-600 align-middle">
                          {warehouse.phone || "-"}
                        </td>
                        <td className="px-3 py-2 text-center align-middle">
                          {canManageWarehouseStatus ? (
                            <StatusSwitch
                              isActive={warehouse.is_active}
                              label={`Status warehouse ${warehouse.warehouse_code}`}
                              action={updateWarehouseStatusAction}
                              fields={{ warehouse_id: warehouse.id, is_active: warehouse.is_active ? "false" : "true" }}
                            />
                          ) : (
                            <span className="text-sm font-medium text-slate-600">
                              {warehouse.is_active ? "Aktif" : "Nonaktif"}
                            </span>
                          )}
                        </td>
                        




                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col justify-between gap-3 border-t border-slate-200 px-5 py-4 text-sm text-slate-600 sm:flex-row sm:items-center">
              <p>
                Menampilkan {total === 0 ? 0 : from + 1}–{Math.min(
                  from + pageSize,
                  total
                )} dari {total} warehouse
              </p>

              <div className="flex items-center gap-2">
                <Link
                  href={pageUrl(Math.max(1, currentPage - 1))}
                  aria-disabled={currentPage <= 1}
                  className={`rounded-lg border px-3 py-2 ${
                    currentPage <= 1
                      ? "pointer-events-none border-slate-200 text-slate-300"
                      : "border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  Sebelumnya
                </Link>
                <span>
                  {currentPage} / {totalPages}
                </span>
                <Link
                  href={pageUrl(Math.min(totalPages, currentPage + 1))}
                  aria-disabled={currentPage >= totalPages}
                  className={`rounded-lg border px-3 py-2 ${
                    currentPage >= totalPages
                      ? "pointer-events-none border-slate-200 text-slate-300"
                      : "border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  Berikutnya
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function WarehousesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={null}>
      <WarehousePageContent searchParams={searchParams} />
    </Suspense>
  );
}
