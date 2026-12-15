import StatusBadge from "@/components/ui/status-badge";

import { Suspense } from "react";
import Link from "next/link";
import RealtimeFilterBar from "@/components/filters/realtime-filter-bar";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import ErpSidebar from "@/components/layout/erp-sidebar";
import { getAuthorizationContext } from "@/lib/auth/authorization";

export const metadata = {
  title: "Pesanan Pembelian | HEXACORE ERP",
  description: "Pengelolaan pesanan pembelian",
};

type PurchaseOrderRow = {
  id: string;
  po_number: string;
  order_date: string;
  status: string;
  grand_total: number | string | null;
  supplier: { supplier_name: string | null; supplier_code: string | null } | null;
  warehouse: { warehouse_name: string | null; warehouse_code: string | null } | null;
};

type PurchasesPageProps = {
  searchParams: Promise<{
    q?: string;
    status?: string;
    page?: string;
    created?: string;
    approved?: string;
    rejected?: string;
    cancelled?: string;
    receipt_posted?: string;
    error?: string;
  }>;
};

const PAGE_SIZE = 10;

function purchaseErrorMessage(code: string) {
  const messages: Record<string, string> = {
    permission_denied: "Akses ditolak. Periksa hak akses Pembelian dan gudang.",
    invalid_id: "Referensi Pesanan Pembelian tidak valid.",
    invalid_reference: "Pemasok atau gudang tidak valid.",
    invalid_order_date: "Tanggal Pesanan Pembelian tidak valid.",
    invalid_shipping_cost: "Biaya pengiriman tidak valid.",
    notes_too_long: "Catatan melebihi batas karakter.",
    invalid_items: "Rincian produk belum valid. Periksa kembali item pembelian.",
    invalid_item_data: "Data rincian pembelian tidak valid.",
    invalid_quantity: "Kuantitas harus lebih besar dari nol.",
    invalid_item_notes: "Catatan item melebihi batas karakter.",
    supplier_sku_not_linked: "SKU belum terdaftar pada Daftar Pasokan pemasok yang dipilih.",
    below_supplier_moq: "Jumlah pesanan berada di bawah Minimal Pembelian pemasok.",
    catalog_validation_failed: "Daftar Pasokan gagal divalidasi. Coba kembali.",
    save_failed: "Pesanan Pembelian gagal disimpan. Tidak ada konfirmasi penyimpanan dari server.",
    cancel_failed: "Pesanan Pembelian gagal dibatalkan.",
    post_failed: "Penerimaan barang gagal diproses. Periksa stok, unit, dan status dokumen.",
  };
  return messages[code] ?? "Permintaan Pesanan Pembelian gagal diproses. Periksa data dan hak akses.";
}

function formatCurrency(value: number | null) {
  if (value === null) return "-";

  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    draft: "Aktif",
    submitted: "Diajukan",
    approved: "Aktif",
    partially_received: "Diterima Sebagian",
    received: "Selesai Diterima",
    cancelled: "Dibatalkan",
    rejected: "Ditolak",
  };

  return labels[status] ?? "Status tidak dikenali";
}


function buildPageUrl(
  page: number,
  filters: { q: string; status: string }
) {
  const params = new URLSearchParams();

  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);

  params.set("page", String(page));

  return `/purchases?${params.toString()}`;
}

async function PurchasesContent({
  searchParams,
}: PurchasesPageProps) {
  await connection();

  const {
    supabase,
    user,
    profile,
    authorized,
  } = await getAuthorizationContext("purchasing.view");

  if (!user) redirect("/login");

  if (!profile || !authorized) {
    return (
      <div className="min-h-screen bg-slate-100 md:flex md:h-screen md:min-h-0 md:overflow-hidden">
        <ErpSidebar activePath="/purchases" />

        <main className="hexa-purchases-theme flex flex-1 items-center justify-center bg-slate-100 px-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h1 className="text-xl font-bold text-slate-800">
              Akses Ditolak
            </h1>

            <p className="mt-3 text-sm text-slate-600">
              Anda tidak memiliki permission untuk melihat Pesanan Pembelian.
            </p>

            <Link
              href="/"
              className="mt-6 inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Kembali ke Dashboard
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const params = await searchParams;

  const notice = params.created === "1"
    ? { type: "success", message: "Pesanan Pembelian berhasil dibuat dan berstatus Aktif." }
    : params.approved === "1"
      ? { type: "success", message: "Pesanan Pembelian berhasil disetujui." }
      : params.rejected === "1"
        ? { type: "success", message: "Pesanan Pembelian berhasil ditolak." }
        : params.cancelled === "1"
          ? { type: "success", message: "Pesanan Pembelian berhasil dibatalkan." }
          : params.receipt_posted === "1"
            ? { type: "success", message: "Penerimaan barang berhasil dikonfirmasi dan saldo persediaan diperbarui." }
            : params.error
              ? { type: "error", message: purchaseErrorMessage(params.error) }
              : null;

  const keyword = (params.q ?? "").trim().slice(0, 100);

  const allowedStatuses = [
    "draft",
    "submitted",
    "approved",
    "partially_received",
    "received",
    "cancelled",
    "rejected",
  ];

  const requestedStatus = params.status ?? "";
  const status = allowedStatuses.includes(requestedStatus)
    ? requestedStatus
    : "";

  const requestedPage = Math.max(
    1,
    Number.parseInt(params.page ?? "1", 10) || 1
  );

  const safeKeyword = keyword.replace(/[,%()]/g, "").trim();

  let query = supabase
    .from("purchase_orders")
    .select(
      `
        id,
        po_number,
        order_date,
        status,
        grand_total,
        created_at,
        supplier:suppliers(supplier_name, supplier_code),
        warehouse:warehouses(warehouse_name, warehouse_code)
      `,
      { count: "exact" }
    )
    .order("created_at", { ascending: false });

  if (safeKeyword) {
    query = query.ilike("po_number", `%${safeKeyword}%`);
  }

  if (status === "cancelled") {
    query = query.in("status", ["cancelled", "rejected"]);
  } else if (status) {
    query = query.eq("status", status);
  }

  const [
    totalResult,
    activeResult,
    partialResult,
    receivedResult,
  ] = await Promise.all([
    supabase
      .from("purchase_orders")
      .select("id", { count: "exact", head: true }),

    supabase
      .from("purchase_orders")
      .select("id", { count: "exact", head: true })
      .in("status", ["draft", "approved"]),

    supabase
      .from("purchase_orders")
      .select("id", { count: "exact", head: true })
      .eq("status", "partially_received"),

    supabase
      .from("purchase_orders")
      .select("id", { count: "exact", head: true })
      .eq("status", "received"),
  ]);

  if (
    totalResult.error ||
    activeResult.error ||
    partialResult.error ||
    receivedResult.error
  ) {
    return (
      <div className="min-h-screen bg-slate-100 md:flex md:h-screen md:min-h-0 md:overflow-hidden">
        <ErpSidebar activePath="/purchases" />
        <main className="hexa-purchases-theme flex-1 bg-slate-100 p-6">
          <div className="rounded-xl border border-red-200 bg-white p-6">
            <h1 className="font-bold text-red-700">
              Gagal Memuat Statistik Pesanan Pembelian
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Periksa koneksi database dan hak akses.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const offset = (requestedPage - 1) * PAGE_SIZE;

  const {
    data: orders,
    error,
    count,
  } = await query.range(offset, offset + PAGE_SIZE - 1);

  if (error) {
    console.error("Pesanan Pembelian query error:", error);

    return (
      <div className="min-h-screen bg-slate-100 md:flex md:h-screen md:min-h-0 md:overflow-hidden">
        <ErpSidebar activePath="/purchases" />
        <main className="hexa-purchases-theme flex-1 bg-slate-100 p-6">
          <div className="rounded-xl border border-red-200 bg-white p-6">
            <h1 className="font-bold text-red-700">
              Gagal Memuat Pesanan Pembelian
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Data Pesanan Pembelian tidak dapat diambil.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const normalizedOrders = (orders ?? []).map((order) => ({
    ...order,
    supplier: Array.isArray(order.supplier) ? order.supplier[0] ?? null : order.supplier,
    warehouse: Array.isArray(order.warehouse) ? order.warehouse[0] ?? null : order.warehouse,
  }));

  const filteredTotal = count ?? 0;
  const totalPages = Math.ceil(filteredTotal / PAGE_SIZE);

  const currentPage = Math.min(
    requestedPage,
    Math.max(totalPages, 1)
  );

  const filters = { q: keyword, status };

  if (requestedPage !== currentPage) {
    redirect(buildPageUrl(currentPage, filters));
  }

  return (
    <div className="min-h-screen bg-slate-100 md:flex md:h-screen md:min-h-0 md:overflow-hidden">
      <ErpSidebar activePath="/purchases" />

      <main className="hexa-purchases-theme min-h-0 min-w-0 flex-1 overflow-y-auto bg-slate-100 p-4 md:h-screen md:p-8">
        <div className="mx-auto w-full max-w-7xl min-w-0 space-y-6">

          <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="hexa-primary-title text-2xl font-bold text-slate-900">
                Pesanan Pembelian
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Pencatatan dan pemantauan pesanan pembelian serta penerimaan barang dari pemasok.
              </p>
            </div>

            <Link
              href="/purchases/new"
              className="hexa-po-create-action inline-flex items-center justify-center rounded-lg border border-[#071D36] bg-[#071D36] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#102B4C] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
            >
              + Buat Pesanan Pembelian
            </Link>
          </header>

{notice && (
            <div role="status" aria-live="polite" className={`rounded-lg border px-4 py-3 text-sm font-medium ${notice.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}>
              {notice.message}
            </div>
          )}

          <section id="purchase-summary-cards" className="grid grid-cols-2 gap-2 bg-transparent p-0 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Total Pesanan Pembelian",
                value: totalResult.count ?? 0,
                color: "text-slate-900",
              },
              {
                label: "Aktif",
                value: activeResult.count ?? 0,
                color: "text-emerald-700",
              },
              {
                label: "Diterima Sebagian",
                value: partialResult.count ?? 0,
                color: "text-blue-700",
              },
              {
                label: "Selesai Diterima",
                value: receivedResult.count ?? 0,
                color: "text-slate-700",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="purchase-summary-card min-w-0 rounded-xl border border-[#071D36] bg-[#071D36] p-3 sm:p-5 shadow-sm"
              >
                <p className="text-sm font-medium text-white">
                  {item.label}
                </p>
                <p className="mt-2 text-2xl font-bold text-white">
                  {item.value}
                </p>
              </div>
            ))}
          </section>

          <RealtimeFilterBar
            key={[keyword, status].join("|")}
            initialKeyword={keyword}
            searchLabel="Nomor Pesanan Pembelian"
            searchPlaceholder="Cari nomor pesanan..."
            hideSearchLabel
            hideResetButton
            filters={[
              {
                param: "status",
                label: "Status",
                initialValue: status,
                options: [
                  { value: "", label: "Semua Status" },
                  ...allowedStatuses.map((value) => ({
                    value,
                    label: statusLabel(value),
                  })),
                ],
              },
            ]}
          />

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="font-semibold text-slate-900">
                Daftar Pesanan Pembelian
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Menampilkan {filteredTotal === 0 ? 0 : offset + 1}
                {" - "}
                {Math.min(offset + PAGE_SIZE, filteredTotal)}
                {" dari "}
                {filteredTotal} Pesanan Pembelian.
              </p>
            </div>

            {filteredTotal === 0 ? (
              <div className="px-5 py-16 text-center">
                <p className="font-semibold text-slate-800">
                  Belum ada Pesanan Pembelian
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  Buat Pesanan Pembelian pertama untuk memulai proses pembelian.
                </p>
                <Link
                  href="/purchases/new"
                  className="hexa-po-create-action mt-4 inline-flex items-center justify-center rounded-lg border border-[#071D36] bg-[#071D36] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#102B4C]"
                >
                  + Buat Pesanan Pembelian
                </Link>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-center text-sm">
                    <thead className="bg-slate-50 text-center text-slate-700">
                      <tr>
                        <th className="whitespace-nowrap px-3 py-2 text-center align-middle">Nomor PO</th>
                        <th className="whitespace-nowrap px-3 py-2 text-center align-middle">Pemasok</th>
                        <th className="whitespace-nowrap px-3 py-2 text-center align-middle">Gudang</th>
                        <th className="whitespace-nowrap px-3 py-2 text-center align-middle">Tanggal</th>
                        <th className="whitespace-nowrap px-3 py-2 text-center align-middle">Total</th>
                        <th className="whitespace-nowrap px-3 py-2 text-center align-middle">Status</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {normalizedOrders.map((order) => (
                        <tr key={order.id} className="hover:bg-blue-50/40">
                          <td className="whitespace-nowrap px-3 py-2 font-semibold text-center align-middle">
                            <Link
                              href={`/purchases/${order.id}`}
                              className="text-blue-700 hover:underline"
                            >
                              {order.po_number}
                            </Link>
                          </td>

                          <td className="px-3 py-2 text-center text-slate-700 align-middle">
                            {order.supplier?.supplier_name ?? "-"}
                          </td>

                          <td className="px-3 py-2 text-slate-700 text-center align-middle">
                            {order.warehouse?.warehouse_name ?? "-"}
                          </td>

                          <td className="whitespace-nowrap px-3 py-2 text-center text-slate-700 align-middle">
                            {formatDate(order.order_date)}
                          </td>

                          <td className="whitespace-nowrap px-3 py-2 text-center font-medium text-slate-800 align-middle">
                            {formatCurrency(Number(order.grand_total))}
                          </td>

                          <td className="whitespace-nowrap px-3 py-2 text-center align-middle">
                            <StatusBadge status={order.status} label={statusLabel(order.status)} />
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

                  <div className="flex gap-2">
                    {currentPage > 1 ? (
                      <Link
                        href={buildPageUrl(currentPage - 1, filters)}
                        className="hexa-po-pagination-prev rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-[#071D36] hover:bg-slate-50"
                      >
                        Sebelumnya
                      </Link>
                    ) : (
                      <span className="hexa-po-pagination-prev rounded-lg border border-slate-200 px-4 py-2 text-sm text-[#071D36]">
                        Sebelumnya
                      </span>
                    )}

                    {currentPage < totalPages ? (
                      <Link
                        href={buildPageUrl(currentPage + 1, filters)}
                        className="hexa-po-pagination-next rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                      >
                        Berikutnya
                      </Link>
                    ) : (
                      <span className="hexa-po-pagination-next rounded-lg border border-slate-200 px-4 py-2 text-sm text-white">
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

export default function PurchasesPage({
  searchParams,
}: PurchasesPageProps) {
  return (
    <Suspense
      fallback={
        <main className="hexa-purchases-theme flex min-h-screen items-center justify-center bg-slate-100">
          <p className="text-sm text-slate-600">
            Memuat Pesanan Pembelian...
          </p>
        </main>
      }
    >
      <PurchasesContent searchParams={searchParams} />
    </Suspense>
  );
}
