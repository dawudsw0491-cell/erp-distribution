import ProductBackButton from "./product-back-button";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import ProductFilters from "./product-filters";
import StatusSwitch from "./status-switch";
import { toggleProductStatus } from "./actions";
import ErpSidebar from "@/components/layout/erp-sidebar";
import { getAuthorizationContext } from "@/lib/auth/authorization";

export const metadata = {
  title: "Daftar Produk | DAWUD ERP",
  description: "Master data produk ERP Distribution",
};

type ProductsPageProps = {
  searchParams: Promise<{
    q?: string;
    status?: string;
    page?: string;
    created?: string;
    new?: string;
  }>;
};

const PAGE_SIZE = 10;

function buildPageUrl(
  page: number,
  filters: {
    q: string;
    status: string;
  }
) {
  const params = new URLSearchParams();

  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);

  params.set("page", String(page));

  return `/products?${params.toString()}`;
}

function getProductTypeLabel(type: string) {
  return type === "service" ? "Jasa" : "Barang";
}

function getTrackingLabel(tracking: string) {
  const labels: Record<string, string> = {
    quantity: "Kuantitas",
    imei: "IMEI",
    serial: "Serial Number",
  };

  return labels[tracking] ?? tracking;
}

function getUnitLabel(unit: string) {
  const normalized = unit.trim().toLocaleLowerCase("id-ID");
  return normalized ? normalized[0].toLocaleUpperCase("id-ID") + normalized.slice(1) : "-";
}

async function ProductsContent({
  searchParams,
}: ProductsPageProps) {
  await connection();

  const {
    supabase,
    user,
    profile,
    authorized,
  } = await getAuthorizationContext("master.view");

  if (!user) {
    redirect("/login");
  }

  if (!profile || !authorized) {
    return (
      <div className="flex min-h-screen bg-slate-100 md:h-screen md:min-h-0 md:overflow-hidden">
        <ErpSidebar activePath="/products" />
        <main className="flex flex-1 items-center justify-center bg-slate-100 px-4 hexa-master-data-theme">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h1 className="text-xl font-bold text-slate-800">Akses Ditolak</h1>
            <p className="mt-3 text-sm text-slate-600">Anda tidak memiliki permission untuk melihat master data produk. Silakan hubungi administrator sistem.</p>
            <ProductBackButton href="/" label="Kembali ke Dashboard" variant="purchase" />
          </div>
        </main>
      </div>
    );
  }

  const [params, createPermissionResult, statusPermissionResult, statisticsResult] = await Promise.all([
    searchParams,
    supabase.rpc("has_permission", { required_permission: "master.create" }),
    supabase.rpc("has_permission", { required_permission: "master.manage_status" }),
    supabase.rpc("get_product_statistics"),
  ]);

  const canCreate = createPermissionResult.data === true;
  const canManageStatus = statusPermissionResult.data === true;
  const keyword = (params.q ?? "").trim().slice(0, 100);
  const searchKeyword = keyword.length >= 3 ? keyword : "";
  const status = params.status === "active" || params.status === "inactive" ? params.status : "";
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const safeKeyword = searchKeyword.replace(/[,%()]/g, "").trim();

  if (statisticsResult.error) {
    console.error("Load product statistics failed:", statisticsResult.error);
    return (
      <div className="flex min-h-screen bg-slate-100 md:h-screen md:min-h-0 md:overflow-hidden">
        <ErpSidebar activePath="/products" />
        <main className="min-w-0 flex-1 bg-slate-100 p-6 hexa-master-data-theme">
          <div className="mx-auto max-w-7xl rounded-xl border border-red-200 bg-white p-6">
            <h1 className="text-lg font-bold text-red-700">Gagal Memuat Ringkasan Produk</h1>
            <p className="mt-2 text-sm text-slate-600">Terjadi kesalahan saat mengambil statistik produk.</p>
          </div>
        </main>
      </div>
    );
  }

  const statistics = statisticsResult.data?.[0];
  const totalProducts = Number(statistics?.total_products ?? 0);
  const activeProducts = Number(statistics?.active_products ?? 0);
  const inactiveProducts = Number(statistics?.inactive_products ?? 0);

  let categoryIds: string[] = [];
  let brandIds: string[] = [];

  if (safeKeyword) {
    const pattern = `%${safeKeyword}%`;
    const [categoryResult, brandResult] = await Promise.all([
      supabase.from("product_categories").select("id").ilike("category_name", pattern).limit(500),
      supabase.from("brands").select("id").ilike("brand_name", pattern).limit(500),
    ]);

    if (categoryResult.error || brandResult.error) {
      console.error("Product search lookup failed:", {
        categoryError: categoryResult.error,
        brandError: brandResult.error,
      });
      return (
        <div className="flex min-h-screen bg-slate-100 md:h-screen md:min-h-0 md:overflow-hidden">
          <ErpSidebar activePath="/products" />
          <main className="min-w-0 flex-1 bg-slate-100 p-6 hexa-master-data-theme">
            <div className="mx-auto max-w-7xl rounded-xl border border-red-200 bg-white p-6">
              <h1 className="text-lg font-bold text-red-700">Gagal Menjalankan Pencarian</h1>
              <p className="mt-2 text-sm text-slate-600">Terjadi kesalahan saat mencari kategori atau brand. Silakan coba kembali.</p>
            </div>
          </main>
        </div>
      );
    }

    categoryIds = (categoryResult.data ?? []).map((item) => item.id);
    brandIds = (brandResult.data ?? []).map((item) => item.id);
  }

  let productQuery = supabase
    .from("products")
    .select(`
      id, sku, barcode, product_name, product_type, tracking_type, unit,
      minimum_stock, is_active, created_at,
      category:product_categories!products_category_id_fkey(category_name),
      brand:brands(brand_name)
    `, { count: "exact" })
    .order("created_at", { ascending: false });

  if (safeKeyword) {
    const pattern = `%${safeKeyword}%`;
    const searchConditions = [
      `sku.ilike.${pattern}`,
      `barcode.ilike.${pattern}`,
      `product_name.ilike.${pattern}`,
    ];

    if (categoryIds.length > 0) searchConditions.push(`category_id.in.(${categoryIds.join(",")})`);
    if (brandIds.length > 0) searchConditions.push(`brand_id.in.(${brandIds.join(",")})`);

    const normalizedSearch = safeKeyword.toLowerCase();
    const matchesAlias = (aliases: string[]) => aliases.some((alias) =>
      alias.includes(normalizedSearch) || normalizedSearch.includes(alias)
    );

    if (matchesAlias(["barang", "goods"])) searchConditions.push("product_type.eq.goods");
    if (matchesAlias(["jasa", "service"])) searchConditions.push("product_type.eq.service");
    if (matchesAlias(["kuantitas", "quantity"])) searchConditions.push("tracking_type.eq.quantity");
    if (matchesAlias(["imei"])) searchConditions.push("tracking_type.eq.imei");
    if (matchesAlias(["serial", "serial number"])) searchConditions.push("tracking_type.eq.serial");
    productQuery = productQuery.or(searchConditions.join(","));
  }

  if (status === "active") productQuery = productQuery.eq("is_active", true);
  if (status === "inactive") productQuery = productQuery.eq("is_active", false);

  const offset = (requestedPage - 1) * PAGE_SIZE;
  const { data: products, error, count } = await productQuery.range(offset, offset + PAGE_SIZE - 1);

  if (error) {
    console.error("LOAD_PRODUCTS_ERROR:", JSON.stringify({
      message: error.message,
      details: error.details,
      hint: error.hint,
      code: error.code,
    }));
    return (
      <div className="flex min-h-screen bg-slate-100 md:h-screen md:min-h-0 md:overflow-hidden">
        <ErpSidebar activePath="/products" />
        <main className="min-w-0 flex-1 bg-slate-100 p-6 hexa-master-data-theme">
          <div className="mx-auto max-w-7xl rounded-xl border border-red-200 bg-white p-6">
            <h1 className="text-lg font-bold text-red-700">Gagal Memuat Data Produk</h1>
            <p className="mt-2 text-sm text-slate-600">Data produk tidak dapat diambil dari database. Silakan periksa koneksi atau hubungi administrator.</p>
          </div>
        </main>
      </div>
    );
  }

  const filteredTotal = count ?? 0;
  const totalPages = Math.ceil(filteredTotal / PAGE_SIZE);
  const currentPage = Math.min(requestedPage, Math.max(totalPages, 1));
  const filters = { q: keyword, status };

  if (requestedPage !== currentPage) redirect(buildPageUrl(currentPage, filters));

  return (
    <div className="flex min-h-screen bg-slate-100 md:h-screen md:min-h-0 md:overflow-hidden">
      <ErpSidebar activePath="/products" />
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-slate-100 p-5 md:p-8 hexa-master-data-theme">
        <div className="mx-auto max-w-7xl space-y-6">
          <header className="hexa-module-page-header flex flex-row items-start justify-between gap-2 rounded-xl px-4 py-4 sm:items-center sm:gap-4 sm:px-6 sm:py-5">
            <div className="min-w-0 flex-1">
              <h1 className="hexa-primary-title hexa-page-title text-lg font-bold text-slate-900 sm:text-2xl">Master Data Produk</h1>
              <p className="mt-1 text-xs text-slate-600 sm:text-sm">Pengelolaan barang dan jasa perusahaan.</p>
            </div>
            {canCreate && <Link href="/products/new" className="hexa-customer-primary-action hexa-master-product-create-action inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 sm:px-5 sm:py-2.5 sm:text-sm">+ Buat Product</Link>}
          </header>

          {params.created === "1" && (
            <div role="status" aria-live="polite" className="flex flex-col gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 sm:flex-row sm:items-center sm:justify-between">
              <span>Produk berhasil disimpan dan daftar produk telah diperbarui.</span>
              {params.new && <Link href={`/products/${encodeURIComponent(params.new)}`} className="font-semibold underline underline-offset-2">Lihat produk</Link>}
            </div>
          )}

          <section id="product-stat-cards" className="grid grid-cols-3 gap-2 sm:gap-4">
            <div className="hexa-master-product-stat-card min-w-0 rounded-xl border p-3 shadow-sm sm:p-5">
              <p className="text-[11px] font-bold leading-tight sm:text-sm">Total Produk</p>
              <p className="mt-1 text-xl font-bold sm:mt-2 sm:text-2xl">{totalProducts}</p>
            </div>
            <div className="hexa-master-product-stat-card min-w-0 rounded-xl border p-3 shadow-sm sm:p-5">
              <p className="text-[11px] font-bold leading-tight sm:text-sm">Produk Aktif</p>
              <p className="mt-1 text-xl font-bold sm:mt-2 sm:text-2xl">{activeProducts}</p>
            </div>
            <div className="hexa-master-product-stat-card min-w-0 rounded-xl border p-3 shadow-sm sm:p-5">
              <p className="text-[11px] font-bold leading-tight sm:text-sm">Produk Nonaktif</p>
              <p className="mt-1 text-xl font-bold sm:mt-2 sm:text-2xl">{inactiveProducts}</p>
            </div>
          </section>

          <ProductFilters initialKeyword={keyword} initialStatus={status} />

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-semibold text-slate-900">Daftar Produk</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Menampilkan {filteredTotal === 0 ? 0 : offset + 1}{" - "}{Math.min(offset + PAGE_SIZE, filteredTotal)}{" dari "}{filteredTotal} produk.
                </p>
              </div>
              <span className="text-xs font-medium text-slate-500">Maksimal {PAGE_SIZE} data per halaman</span>
            </div>

            {filteredTotal === 0 ? (
              <div className="px-5 py-16 text-center">
                <p className="font-semibold text-slate-800">Data produk tidak ditemukan</p>
                <p className="mt-2 text-sm text-slate-600">Ubah kata kunci atau filter pencarian.</p>
                <Link href="/products" className="mt-4 inline-block text-sm font-semibold text-blue-700 hover:underline">Tampilkan semua produk</Link>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table id="product-list-table" className="w-full min-w-[1120px] table-fixed text-center text-sm">
                    <colgroup>
                      <col style={{ width: "10%" }} /><col style={{ width: "19%" }} /><col style={{ width: "12%" }} />
                      <col style={{ width: "10%" }} /><col style={{ width: "9%" }} /><col style={{ width: "11%" }} />
                      <col style={{ width: "8%" }} /><col style={{ width: "10%" }} /><col style={{ width: "11%" }} />
                    </colgroup>
                    <thead className="bg-slate-50 text-slate-900">
                      <tr>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-left align-middle">SKU</th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-left align-middle">Nama Produk</th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">Kategori</th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">Brand</th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">Jenis</th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">Tracking</th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">Satuan</th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">Minimum Stok</th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {products?.map((product) => (
                        <tr key={product.id} className="transition hover:bg-blue-50/40">
                          <td className="whitespace-nowrap px-3 py-2 font-semibold text-left align-middle">
                            <a href={`/products/${product.id}`} className="text-blue-700 hover:text-blue-900 hover:underline" title="Lihat detail produk">
                              {product.sku}
                            </a>
                          </td>
                          <td className="px-3 py-2 font-medium text-slate-900 text-left align-middle">
                            <div>{product.product_name}</div>
                            {product.barcode && <div className="mt-1 text-xs text-slate-500">Barcode: {product.barcode}</div>}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-slate-700 text-center align-middle">{(product.category as unknown as { category_name: string } | null)?.category_name ?? "-"}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-slate-700 text-center align-middle">{(product.brand as unknown as { brand_name: string } | null)?.brand_name ?? "-"}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-slate-700 text-center align-middle">{getProductTypeLabel(product.product_type)}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-slate-700 text-center align-middle">{getTrackingLabel(product.tracking_type)}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-slate-700 text-center align-middle">{getUnitLabel(product.unit)}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-slate-700 text-center align-middle">{Number(product.minimum_stock).toLocaleString("id-ID")}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-center align-middle">
                            {canManageStatus ? (
                              <StatusSwitch isActive={product.is_active} label={`Product ${product.sku}`} action={toggleProductStatus} fields={{ id: product.id }} />
                            ) : (
                              <span className="text-sm font-medium text-slate-600">{product.is_active ? "Aktif" : "Nonaktif"}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-col justify-between gap-3 border-t border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
                  <p className="text-sm text-slate-600">Halaman {currentPage} dari {Math.max(totalPages, 1)}</p>
                  <div className="flex flex-wrap gap-2">
                    {currentPage > 1 ? (
                      <Link href={buildPageUrl(currentPage - 1, filters)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Sebelumnya</Link>
                    ) : <span className="cursor-not-allowed rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-400">Sebelumnya</span>}
                    {currentPage < totalPages ? (
                      <Link href={buildPageUrl(currentPage + 1, filters)} className="rounded-lg border border-blue-600 bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Berikutnya</Link>
                    ) : <span className="cursor-not-allowed rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-400">Berikutnya</span>}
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

export default function ProductsPage({ searchParams }: ProductsPageProps) {
  return <Suspense fallback={null}><ProductsContent searchParams={searchParams} /></Suspense>;
}
