
import { Suspense } from "react";
import Link from "next/link";
import RealtimeFilterBar from "@/components/filters/realtime-filter-bar";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import ErpSidebar from "@/components/layout/erp-sidebar";
import { getAuthorizationContext } from "@/lib/auth/authorization";

export const metadata = {
  title: "Purchase Order | HEXACORE ERP",
  description: "Pengelolaan pesanan pembelian",
};

type PurchaseOrderRow = {
  id: string;
  po_number: string;
  order_date: string;
  expected_date: string | null;
  status: string;
  grand_total: number | string | null;
  supplier: { supplier_name: string | null; supplier_code: string | null }[] | null;
  warehouse: { warehouse_name: string | null; warehouse_code: string | null }[] | null;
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
    permission_denied: "Akses ditolak. Periksa hak akses Purchasing dan warehouse.",
    invalid_id: "Referensi Purchase Order tidak valid.",
    invalid_reference: "Supplier atau warehouse tidak valid.",
    invalid_order_date: "Tanggal Purchase Order tidak valid.",
    invalid_expected_date: "Tanggal estimasi penerimaan tidak valid.",
    invalid_date_range: "Tanggal estimasi tidak boleh lebih awal dari tanggal pesanan.",
    invalid_shipping_cost: "Biaya pengiriman tidak valid.",
    notes_too_long: "Catatan melebihi batas karakter.",
    invalid_items: "Rincian produk belum valid. Periksa kembali item pembelian.",
    invalid_item_data: "Data rincian pembelian tidak valid.",
    invalid_quantity: "Kuantitas harus lebih besar dari nol.",
    invalid_item_notes: "Catatan item melebihi batas karakter.",
    save_failed: "Purchase Order gagal disimpan. Tidak ada konfirmasi penyimpanan dari server.",
    approve_failed: "Purchase Order gagal disetujui. Periksa status dokumen dan hak akses.",
    reject_failed: "Purchase Order gagal ditolak.",
    cancel_failed: "Purchase Order gagal dibatalkan.",
    post_failed: "Penerimaan barang gagal diproses. Periksa stok, unit, dan status dokumen.",
  };
  return messages[code] ?? "Permintaan Purchase Order gagal diproses. Periksa data dan hak akses.";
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
    draft: "Draft",
    submitted: "Diajukan",
    approved: "Disetujui",
    partially_received: "Diterima Sebagian",
    received: "Selesai Diterima",
    cancelled: "Dibatalkan",
    rejected: "Dibatalkan",
  };

  return labels[status] ?? "Status tidak dikenali";
}

function statusClass(status: string) {
  // Match the approved compact status badge reference:
  // pale mint for completed receipt, soft neutral grey for every other state.
  if (status === "received") {
    return "border border-[#A8DCC5] bg-[#E8F7F0] text-[#17643A]";
  }

  return "border border-[#B8C7D2] bg-[#EAF0F4] text-[#33495B]";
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
              Anda tidak memiliki permission untuk melihat Purchase Order.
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
    ? { type: "success", message: "Purchase Order berhasil disimpan sebagai draft." }
    : params.approved === "1"
      ? { type: "success", message: "Purchase Order berhasil disetujui." }
      : params.rejected === "1"
        ? { type: "success", message: "Purchase Order berhasil ditolak." }
        : params.cancelled === "1"
          ? { type: "success", message: "Purchase Order berhasil dibatalkan." }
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
  ];

  const requestedStatus = params.status === "rejected" ? "cancelled" : params.status ?? "";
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
        expected_date,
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
    draftResult,
    submittedResult,
    approvedResult,
  ] = await Promise.all([
    supabase
      .from("purchase_orders")
      .select("id", { count: "exact", head: true }),

    supabase
      .from("purchase_orders")
      .select("id", { count: "exact", head: true })
      .eq("status", "draft"),

    supabase
      .from("purchase_orders")
      .select("id", { count: "exact", head: true })
      .eq("status", "submitted"),

    supabase
      .from("purchase_orders")
      .select("id", { count: "exact", head: true })
      .eq("status", "approved"),
  ]);

  if (
    totalResult.error ||
    draftResult.error ||
    submittedResult.error ||
    approvedResult.error
  ) {
    return (
      <div className="min-h-screen bg-slate-100 md:flex md:h-screen md:min-h-0 md:overflow-hidden">
        <ErpSidebar activePath="/purchases" />
        <main className="hexa-purchases-theme flex-1 bg-slate-100 p-6">
          <div className="rounded-xl border border-red-200 bg-white p-6">
            <h1 className="font-bold text-red-700">
              Gagal Memuat Statistik Purchase Order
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
    console.error("Purchase Order query error:", error);

    return (
      <div className="min-h-screen bg-slate-100 md:flex md:h-screen md:min-h-0 md:overflow-hidden">
        <ErpSidebar activePath="/purchases" />
        <main className="hexa-purchases-theme flex-1 bg-slate-100 p-6">
          <div className="rounded-xl border border-red-200 bg-white p-6">
            <h1 className="font-bold text-red-700">
              Gagal Memuat Purchase Order
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Data Purchase Order tidak dapat diambil.
            </p>
          </div>
        </main>
      </div>
    );
  }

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
                Purchase Order
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Pencatatan dan pemantauan pesanan pembelian serta penerimaan barang dari pemasok.
              </p>
            </div>

            <Link
              href="/purchases/new"
              className="hexa-po-create-action inline-flex items-center justify-center rounded-lg border border-[#071D36] bg-[#071D36] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#102B4C] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
            >
              + Buat Purchase Order
            </Link>
          </header>

{notice && (
            <div role="status" aria-live="polite" className={`rounded-lg border px-4 py-3 text-sm font-medium ${notice.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}>
              {notice.message}
            </div>
          )}

          <section id="purchase-summary-cards" className="grid grid-cols-1 gap-4 bg-transparent p-0 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Total Purchase Order",
                value: totalResult.count ?? 0,
                color: "text-slate-900",
              },
              {
                label: "Draft",
                value: draftResult.count ?? 0,
                color: "text-slate-700",
              },
              {
                label: "Diajukan",
                value: submittedResult.count ?? 0,
                color: "text-blue-700",
              },
              {
                label: "Disetujui",
                value: approvedResult.count ?? 0,
                color: "text-emerald-700",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="purchase-summary-card rounded-xl border border-[#071D36] bg-[#071D36] p-5 shadow-sm"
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
            searchLabel="Nomor Purchase Order"
            searchPlaceholder="Cari nomor PO..."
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
                Daftar Purchase Order
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Menampilkan {filteredTotal === 0 ? 0 : offset + 1}
                {" - "}
                {Math.min(offset + PAGE_SIZE, filteredTotal)}
                {" dari "}
                {filteredTotal} Purchase Order.
              </p>
            </div>

            {filteredTotal === 0 ? (
              <div className="px-5 py-16 text-center">
                <p className="font-semibold text-slate-800">
                  Belum ada Purchase Order
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  Buat Purchase Order pertama untuk memulai proses pembelian.
                </p>
                <Link
                  href="/purchases/new"
                  className="hexa-po-create-action mt-4 inline-flex items-center justify-center rounded-lg border border-[#071D36] bg-[#071D36] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#102B4C]"
                >
                  + Buat Purchase Order
                </Link>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-center text-sm">
                    <thead className="bg-slate-50 text-center text-slate-700">
                      <tr>
                        <th className="whitespace-nowrap px-3 py-2 text-center align-middle">Nomor PO</th>
                        <th className="whitespace-nowrap px-3 py-2 text-center align-middle">Supplier</th>
                        <th className="whitespace-nowrap px-3 py-2 text-center align-middle">Warehouse</th>
                        <th className="whitespace-nowrap px-3 py-2 text-center align-middle">Tanggal</th>
                        <th className="whitespace-nowrap px-3 py-2 text-center align-middle">Estimasi</th>
                        <th className="whitespace-nowrap px-3 py-2 text-center align-middle">Total</th>
                        <th className="whitespace-nowrap px-3 py-2 text-center align-middle">Status</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {orders?.map((order: PurchaseOrderRow) => (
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
                            {order.supplier?.[0]?.supplier_name ?? "-"}
                          </td>

                          <td className="px-3 py-2 text-slate-700 text-center align-middle">
                            {order.warehouse?.[0]?.warehouse_name ?? "-"}
                          </td>

                          <td className="whitespace-nowrap px-3 py-2 text-center text-slate-700 align-middle">
                            {formatDate(order.order_date)}
                          </td>

                          <td className="whitespace-nowrap px-3 py-2 text-slate-700 text-center align-middle">
                            {order.expected_date
                              ? formatDate(order.expected_date)
                              : "-"}
                          </td>

                          <td className="whitespace-nowrap px-3 py-2 text-center font-medium text-slate-800 align-middle">
                            {formatCurrency(Number(order.grand_total))}
                          </td>

                          <td className="whitespace-nowrap px-3 py-2 text-center align-middle">
                            <span
                              data-po-status={order.status}
                              data-po-text-tone={order.status === "received" ? "success" : "dark"}
                              className={`inline-flex w-fit items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold hexa-po-status-badge ${statusClass(order.status)}`}
                            >
                              <span className="hexa-po-status-label">{statusLabel(order.status)}</span>
                            </span>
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
            Memuat Purchase Order...
          </p>
        </main>
      }
    >
      <PurchasesContent searchParams={searchParams} />
    </Suspense>
  );
}
