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

  const safeKeyword = keyword.replace(/[,%()._*\\\\]/g, " ").trim();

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

  let matchingSupplierIds: string[] = [];

  if (safeKeyword) {
    const pattern = `%${safeKeyword}%`;
    const [productMatches, variantMatches] = await Promise.all([
      supabase
        .from("products")
        .select("id")
        .eq("is_active", true)
        .eq("product_type", "goods")
        .or(`sku.ilike.${pattern},product_name.ilike.${pattern},barcode.ilike.${pattern}`)
        .limit(100),
      supabase
        .from("product_variants")
        .select("product_id")
        .eq("is_active", true)
        .or(`variant_sku.ilike.${pattern},variant_name.ilike.${pattern},barcode.ilike.${pattern}`)
        .limit(200),
    ]);

    if (productMatches.error || variantMatches.error) {
      throw new Error("Gagal mencari product dan SKU supplier.");
    }

    const matchedProductIds = [...new Set([
      ...(productMatches.data ?? []).map((item) => item.id),
      ...(variantMatches.data ?? []).map((item) => item.product_id),
    ])];

    if (matchedProductIds.length > 0) {
      const { data: supplierProductMatches, error: supplierProductError } = await supabase
        .from("product_suppliers")
        .select("supplier_id")
        .in("product_id", matchedProductIds)
        .eq("is_active", true)
        .limit(5000);

      if (supplierProductError) {
        throw new Error("Gagal mencari relasi product supplier.");
      }

      matchingSupplierIds = [...new Set(
        (supplierProductMatches ?? []).map((item) => item.supplier_id)
      )];
    }

    const supplierConditions = [
      `supplier_code.ilike.${pattern}`,
      `supplier_name.ilike.${pattern}`,
      `phone.ilike.${pattern}`,
      `email.ilike.${pattern}`,
      ...(matchingSupplierIds.length
        ? [`id.in.(${matchingSupplierIds.join(",")})`]
        : []),
    ];

    supplierQuery = supplierQuery.or(supplierConditions.join(","));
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

  const { data: supplierProductRows, error: supplierProductRowsError } = supplierIds.length > 0
    ? await supabase
        .from("product_suppliers")
        .select(`
          supplier_id,
          product_id,
          product_variant_id,
          products ( product_name ),
          product_variant:product_variants!product_suppliers_product_variant_id_fkey (
            variant_sku
          )
        `)
        .in("supplier_id", supplierIds)
        .eq("is_active", true)
    : { data: [], error: null };

  const supplierProductSummary = new Map<string, {
    productCount: number;
    skuCount: number;
    productIds: Set<string>;
    labels: string[];
  }>();

  if (!supplierProductRowsError) {
    for (const row of supplierProductRows ?? []) {
      const current = supplierProductSummary.get(row.supplier_id) ?? {
        productCount: 0,
        skuCount: 0,
        productIds: new Set<string>(),
        labels: [],
      };
      const product = Array.isArray(row.products) ? row.products[0] : row.products;
      const variant = Array.isArray(row.product_variant) ? row.product_variant[0] : row.product_variant;
      const label = [product?.product_name, variant?.variant_sku].filter(Boolean).join(" · ");
      if (row.product_id) current.productIds.add(row.product_id);
      if (!current.labels.includes(label || "Product belum dipetakan")) {
        current.labels.push(label || "Product belum dipetakan");
      }
      if (row.product_variant_id) current.skuCount += 1;
      supplierProductSummary.set(row.supplier_id, current);
    }

    for (const summary of supplierProductSummary.values()) {
      summary.productCount = summary.productIds.size;
    }
  }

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
                <div className="supplier-table-view hidden overflow-x-auto lg:block">
                  <table className="w-full min-w-[980px] text-left text-sm">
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
                          Product / SKU Dipasok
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
                            {(() => {
                              const summary = supplierProductSummary.get(supplier.id);
                              return (
                                <div className="mx-auto max-w-[260px]">
                                  <p className="font-semibold text-slate-800">
                                    {supplierProductRowsError ? "Gagal dimuat" : `${summary?.productCount ?? 0} product · ${summary?.skuCount ?? 0} SKU`}
                                  </p>
                                  <p className="mt-1 text-xs leading-5 text-slate-500">
                                    {supplierProductRowsError
                                      ? "Data relasi product tidak dapat dimuat"
                                      : summary?.labels.length
                                        ? summary.labels.slice(0, 2).join(", ") +
                                          (summary.labels.length > 2 ? ` +${summary.labels.length - 2} lainnya` : "")
                                        : "Belum ada product terhubung"}
                                  </p>
                                </div>
                              );
                            })()}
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

                <div className="supplier-mobile-view grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:hidden">
                  {suppliers?.map((supplier) => {
                    const summary = supplierProductSummary.get(supplier.id);
                    const address = primaryAddressBySupplier.get(supplier.id);
                    return (
                      <article key={supplier.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="flex min-w-0 items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link href={`/suppliers/${supplier.id}`} className="text-xs font-bold text-[#17365D] hover:underline">
                              {supplier.supplier_code}
                            </Link>
                            <h3 className="mt-1 break-words text-sm font-bold text-slate-900">
                              {supplier.supplier_name}
                            </h3>
                            <p className="mt-1 text-xs text-slate-500">
                              {supplier.supplier_type === "company" ? "Perusahaan" : "Perorangan"}
                            </p>
                          </div>
                          <div className="shrink-0">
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
                          </div>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-slate-100 pt-3 text-sm">
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-slate-500">Product / SKU</p>
                            <p className="mt-1 font-semibold text-slate-900">
                              {supplierProductRowsError ? "Gagal dimuat" : `${summary?.productCount ?? 0} product · ${summary?.skuCount ?? 0} SKU`}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-slate-500">Termin</p>
                            <p className="mt-1 font-semibold text-slate-900">{supplier.payment_term_days ?? 0} hari</p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-slate-500">Kontak</p>
                            <p className="mt-1 break-words text-slate-800">{supplier.phone || "-"}</p>
                            <p className="break-all text-xs text-slate-500">{supplier.email || "-"}</p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-slate-500">Lokasi</p>
                            <p className="mt-1 break-words text-slate-800">{address?.city || supplier.city || "-"}</p>
                            <p className="break-words text-xs text-slate-500">{address?.province || supplier.province || "-"}</p>
                          </div>
                          <div className="col-span-2 min-w-0">
                            <p className="text-[11px] font-medium text-slate-500">Limit Kredit</p>
                            <p className="mt-1 font-semibold text-slate-900">
                              {formatCurrency(
                                supplier.credit_limit === null ? null : Number(supplier.credit_limit),
                                supplier.currency_code
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 border-t border-slate-100 pt-3">
                          <p className="text-[11px] font-medium text-slate-500">Produk yang dipasok</p>
                          {supplierProductRowsError ? (
                            <p className="mt-1 text-xs text-red-600">Data relasi product tidak dapat dimuat.</p>
                          ) : summary?.labels.length ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {summary.labels.slice(0, 3).map((label) => (
                                <span key={label} className="max-w-full break-words rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700">
                                  {label}
                                </span>
                              ))}
                              {summary.labels.length > 3 && (
                                <span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600">
                                  +{summary.labels.length - 3} lainnya
                                </span>
                              )}
                            </div>
                          ) : (
                            <p className="mt-1 text-xs text-slate-500">Belum ada product terhubung.</p>
                          )}
                        </div>

                        <Link href={`/suppliers/${supplier.id}`} className="mt-4 inline-flex w-full items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-[#17365D] hover:bg-slate-50">
                          Lihat Detail Supplier
                        </Link>
                      </article>
                    );
                  })}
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
