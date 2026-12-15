import StatusBadge from "@/components/ui/status-badge";

import { Suspense } from "react";
import SupplierSearchForm from "./supplier-search-form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import ErpSidebar from "@/components/layout/erp-sidebar";
import ProductBackButton from "@/app/products/product-back-button";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import StatusSwitch from "@/app/products/status-switch";
import { updateSupplierStatusAction } from "./actions";

export const metadata = {
  title: "Daftar Supplier | DAWUD ERP",
  description: "Master data supplier ERP Distribution",
};

type SuppliersPageProps = {
  searchParams: Promise<{
    q?: string;
    type?: string;
    status?: string;
    page?: string;
  }>;
};

const PAGE_SIZE = 10;

function formatCurrency(value: number | null, currency: string) {
  if (value === null) return "-";

  try {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 0,
    }).format(value);
  }
}

function buildPageUrl(
  page: number,
  filters: {
    q: string;
    type: string;
    status: string;
  }
) {
  const params = new URLSearchParams();

  if (filters.q) params.set("q", filters.q);
  if (filters.type) params.set("type", filters.type);
  if (filters.status) params.set("status", filters.status);

  params.set("page", String(page));

  return `/suppliers?${params.toString()}`;
}

async function SuppliersContent({
  searchParams,
}: SuppliersPageProps) {
  await connection();

  const [viewAuth, createAuth, statusAuth] = await Promise.all([
    getAuthorizationContext("suppliers.view"),
    getAuthorizationContext("suppliers.create"),
    getAuthorizationContext("suppliers.manage_status"),
  ]);
  const { supabase, user, profile, authorized } = viewAuth;

  if (!user) {
    redirect("/login");
  }

  if (!profile || !authorized) {
    return (
      <div className="flex min-h-screen flex-col md:flex-row">
        <ErpSidebar activePath="/suppliers" />

        <main className="flex flex-1 items-center justify-center bg-slate-100 px-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h1 className="text-xl font-bold text-slate-800">
              Akses Ditolak
            </h1>

            <p className="mt-3 text-sm text-slate-600">
              Anda tidak memiliki permission untuk melihat data supplier.
              Silakan hubungi administrator sistem.
            </p>

            <ProductBackButton href="/" label="Kembali ke Dashboard" />
          </div>
        </main>
      </div>
    );
  }

  const params = await searchParams;

  const keyword = (params.q ?? "").trim().slice(0, 100);

  const supplierType = ["company", "individual"].includes(
    params.type ?? ""
  )
    ? params.type!
    : "";

  const status = ["active", "inactive"].includes(
    params.status ?? ""
  )
    ? params.status!
    : "";

  const requestedPage = Math.max(
    1,
    Number.parseInt(params.page ?? "1", 10) || 1
  );

  const safeKeyword = keyword.replace(/[,%()]/g, "").trim();

  let supplierQuery = supabase
    .from("suppliers")
    .select(
      `
        id,
        supplier_code,
        supplier_type,
        supplier_name,
        phone,
        email,
        city,
        province,
        payment_term_days,
        credit_limit,
        currency_code,
        is_active
      `,
      { count: "exact" }
    )
    .order("created_at", { ascending: false });

  if (safeKeyword) {
    const pattern = `%${safeKeyword}%`;

    supplierQuery = supplierQuery.or(
      [
        `supplier_code.ilike.${pattern}`,
        `supplier_name.ilike.${pattern}`,
        `phone.ilike.${pattern}`,
        `email.ilike.${pattern}`,
      ].join(",")
    );
  }

  if (supplierType) {
    supplierQuery = supplierQuery.eq("supplier_type", supplierType);
  }

  if (status === "active") {
    supplierQuery = supplierQuery.eq("is_active", true);
  }

  if (status === "inactive") {
    supplierQuery = supplierQuery.eq("is_active", false);
  }

  const [
    totalResult,
    activeResult,
    inactiveResult,
  ] = await Promise.all([
    supabase
      .from("suppliers")
      .select("id", { count: "exact", head: true }),

    supabase
      .from("suppliers")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),

    supabase
      .from("suppliers")
      .select("id", { count: "exact", head: true })
      .eq("is_active", false),
  ]);

  if (
    totalResult.error ||
    activeResult.error ||
    inactiveResult.error
  ) {
    return (
      <div className="flex min-h-screen flex-col md:flex-row">
        <ErpSidebar activePath="/suppliers" />

        <main className="min-w-0 flex-1 bg-slate-100 p-6">
          <div className="mx-auto max-w-7xl rounded-xl border border-red-200 bg-white p-6">
            <h1 className="text-lg font-bold text-red-700">
              Gagal Memuat Ringkasan Supplier
            </h1>

            <p className="mt-2 text-sm text-slate-600">
              Terjadi kesalahan saat mengambil statistik supplier.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const totalSuppliers = totalResult.count ?? 0;
  const activeSuppliers = activeResult.count ?? 0;
  const inactiveSuppliers = inactiveResult.count ?? 0;

  const offset = (requestedPage - 1) * PAGE_SIZE;

  const {
    data: suppliers,
    error,
    count,
  } = await supplierQuery.range(
    offset,
    offset + PAGE_SIZE - 1
  );

  if (error) {
    return (
      <div className="flex min-h-screen flex-col md:flex-row">
        <ErpSidebar activePath="/suppliers" />

        <main className="min-w-0 flex-1 bg-slate-100 p-6">
          <div className="mx-auto max-w-7xl rounded-xl border border-red-200 bg-white p-6">
            <h1 className="text-lg font-bold text-red-700">
              Gagal Memuat Data Supplier
            </h1>

            <p className="mt-2 text-sm text-slate-600">
              Data supplier tidak dapat diambil dari database.
              Silakan periksa koneksi atau hubungi administrator.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const supplierIds = (suppliers ?? []).map((supplier) => supplier.id);
  const { data: primaryAddresses } = supplierIds.length > 0
    ? await supabase
        .from("supplier_addresses")
        .select("supplier_id, city, province, is_primary")
        .in("supplier_id", supplierIds)
        .eq("is_primary", true)
    : { data: [] };

  const primaryAddressBySupplier = new Map(
    (primaryAddresses ?? []).map((address) => [address.supplier_id, address])
  );

  const filteredTotal = count ?? 0;
  const totalPages = Math.ceil(filteredTotal / PAGE_SIZE);

  const currentPage = Math.min(
    requestedPage,
    Math.max(totalPages, 1)
  );

  if (requestedPage !== currentPage) {
    redirect(
      buildPageUrl(currentPage, {
        q: keyword,
        type: supplierType,
        status,
      })
    );
  }

  const filters = {
    q: keyword,
    type: supplierType,
    status,
  };

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <ErpSidebar activePath="/suppliers" />

      <main className="supplier-list-page w-full min-w-0 flex-1 p-5 md:p-8">
        <div className="mx-auto w-full min-w-0 max-w-7xl space-y-6">

          <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                Master Data Supplier
              </h1>

              <p className="mt-1 text-sm text-slate-600">
                Administrasi data pemasok, identitas usaha, kontak, dan status kerja sama.
              </p>
            </div>

            {createAuth.authorized && (
              <Link
                href="/suppliers/new"
                className="hexa-supplier-primary-action inline-flex items-center justify-center rounded-lg border px-5 py-2.5 text-sm font-semibold transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
              >
                + Buat Supplier
              </Link>
            )}
          </header>

          <section id="supplier-stat-cards" className="supplier-stat-grid grid grid-cols-3 gap-2 sm:gap-4">
            <div className="hexa-supplier-stat-card min-w-0 rounded-xl border p-3 sm:p-5">
              <p className="text-sm font-medium text-slate-600">
                Total Supplier
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {totalSuppliers}
              </p>
            </div>

            <div className="hexa-supplier-stat-card min-w-0 rounded-xl border p-3 sm:p-5">
              <p className="text-sm font-medium text-slate-600">
                Supplier Aktif
              </p>
              <p className="mt-2 text-2xl font-bold text-emerald-700">
                {activeSuppliers}
              </p>
            </div>

            <div className="hexa-supplier-stat-card min-w-0 rounded-xl border p-3 sm:p-5">
              <p className="text-sm font-semibold">Supplier Nonaktif</p>
              <p className="mt-2 text-2xl font-bold">
                {inactiveSuppliers}
              </p>
            </div>
          </section>

          <SupplierSearchForm initialKeyword={keyword} initialType={supplierType} initialStatus={status} />

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-semibold text-slate-900">
                  Daftar Supplier
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Menampilkan {filteredTotal === 0 ? 0 : offset + 1}
                  {" - "}
                  {Math.min(offset + PAGE_SIZE, filteredTotal)}
                  {" dari "}
                  {filteredTotal} supplier.
                </p>
              </div>

              <span className="text-xs font-medium text-slate-500">
                Maksimal {PAGE_SIZE} data per halaman
              </span>
            </div>

            {filteredTotal === 0 ? (
              <div className="px-5 py-16 text-center">
                <p className="font-semibold text-slate-800">
                  Data supplier tidak ditemukan
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  Ubah kata kunci atau filter pencarian.
                </p>
                <Link
                  href="/suppliers"
                  className="mt-4 inline-block text-sm font-semibold text-blue-700 hover:underline"
                >
                  Tampilkan semua supplier
                </Link>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-700">
                      <tr>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">
                          Kode
                        </th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">
                          Nama Supplier
                        </th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">
                          Jenis
                        </th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">
                          Kontak
                        </th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">
                          Lokasi
                        </th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">
                          Termin
                        </th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">
                          Limit Kredit
                        </th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">
                          Status
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {suppliers?.map((supplier) => (
                        <tr
                          key={supplier.id}
                          className="transition hover:bg-slate-50"
                        >
                          <td className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">
                            <Link
                              href={`/suppliers/${supplier.id}`}
                              className="text-[#17365D] hover:text-slate-900 hover:underline"
                            >
                              {supplier.supplier_code}
                            </Link>
                          </td>

                          <td className="px-3 py-2 font-medium text-slate-900 text-center align-middle">
                            {supplier.supplier_name}
                          </td>

                          <td className="whitespace-nowrap px-3 py-2 text-slate-700 text-center align-middle">
                            {supplier.supplier_type === "company"
                              ? "Perusahaan"
                              : "Perorangan"}
                          </td>

                          <td className="px-3 py-2 text-slate-700 text-center align-middle">
                            <div>{supplier.phone || "-"}</div>
                            <div className="mt-1 text-xs text-slate-500">
                              {supplier.email || "-"}
                            </div>
                          </td>

                          <td className="px-3 py-2 text-slate-700 text-center align-middle">
                            <div>{primaryAddressBySupplier.get(supplier.id)?.city || supplier.city || "-"}</div>
                            <div className="mt-1 text-xs text-slate-500">
                              {primaryAddressBySupplier.get(supplier.id)?.province || supplier.province || "-"}
                            </div>
                          </td>

                          <td className="whitespace-nowrap px-3 py-2 text-slate-700 text-center align-middle">
                            {supplier.payment_term_days} hari
                          </td>

                          <td className="whitespace-nowrap px-3 py-2 text-slate-700 text-center align-middle">
                            {formatCurrency(
                              supplier.credit_limit === null
                                ? null
                                : Number(supplier.credit_limit),
                              supplier.currency_code
                            )}
                          </td>

                          <td className="whitespace-nowrap px-3 py-2 text-center align-middle">
                            {statusAuth.authorized ? (
                              <StatusSwitch
                                isActive={supplier.is_active}
                                label={`Status supplier ${supplier.supplier_code}`}
                                action={updateSupplierStatusAction}
                                fields={{
                                  supplier_id: supplier.id,
                                  is_active: supplier.is_active ? "false" : "true",
                                }}
                              />
                            ) : (
                              <StatusBadge status={supplier.is_active ? "active" : "inactive"} label={supplier.is_active ? "Aktif" : "Nonaktif"} />
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-col justify-between gap-3 border-t border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
                  <p className="text-sm text-slate-600">
                    Halaman {currentPage} dari {Math.max(totalPages, 1)}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {currentPage > 1 ? (
                      <Link
                        href={buildPageUrl(currentPage - 1, filters)}
                        className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Sebelumnya
                      </Link>
                    ) : (
                      <span className="cursor-not-allowed rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-400">
                        Sebelumnya
                      </span>
                    )}

                    {currentPage < totalPages ? (
                      <Link
                        href={buildPageUrl(currentPage + 1, filters)}
                        className="rounded-lg border border-blue-600 bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                      >
                        Berikutnya
                      </Link>
                    ) : (
                      <span className="cursor-not-allowed rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-400">
                        Berikutnya
                      </span>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default function SuppliersPage({
  searchParams,
}: SuppliersPageProps) {
  return (
    <Suspense
      fallback={null}
    >
      <SuppliersContent searchParams={searchParams} />
    </Suspense>
  );
}
