import ProductBackButton from "@/app/products/product-back-button";
import RealtimeFilterBar from "@/components/filters/realtime-filter-bar";

import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import { getAuthorizationContext } from "@/lib/auth/authorization";
import ErpSidebar from "@/components/layout/erp-sidebar";
import {
  approvePurchaseOrderAction,
  rejectPurchaseOrderAction,
  cancelPurchaseOrderAction,
} from "../actions";

export const instant = false;

type PageProps = {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{
    error?: string;
    created?: string;
    approved?: string;
    rejected?: string;
    cancelled?: string;
    q?: string;
    gr_status?: string;
  }>;
};

type PurchaseOrderDetail = {
  id: string;
  po_number: string;
  order_date: string;
  expected_date: string | null;
  status: string;
  currency: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  shipping_cost: number;
  grand_total: number;
  notes: string | null;
  created_at: string;
  submitted_at: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  supplier: {
    supplier_code: string;
    supplier_name: string;
  } | null;
  warehouse: {
    warehouse_code: string;
    warehouse_name: string;
  } | null;
  items: {
    id: string;
    product_variant_id: string | null;
    quantity: number;
    received_quantity: number;
    unit_cost: number;
    discount_amount: number;
    tax_amount: number;
    line_total: number;
    notes: string | null;
    product: {
      sku: string;
      product_name: string;
    } | null;
    variant: {
      variant_sku: string;
      variant_name: string | null;
    } | null;
    variant_attributes?: { name: string; value: string }[];
  }[];
};

type GoodsReceiptSummary = {
  id: string;
  receipt_number: string;
  receipt_date: string;
  status: string;
  posted_at: string | null;
  created_at: string;
};

const statusLabels: Record<string, string> = {
  draft: "Draft",
  submitted: "Diajukan",
  approved: "Disetujui",
  rejected: "Dibatalkan",
  partially_received: "Diterima Sebagian",
  received: "Selesai Diterima",
  cancelled: "Dibatalkan",
};

const statusStyles: Record<string, string> = {
  draft: "border border-[#B8C7D2] bg-[#EAF0F4] text-[#33495B]",
  submitted: "border border-[#B8C7D2] bg-[#EAF0F4] text-[#33495B]",
  approved: "border border-[#B8C7D2] bg-[#EAF0F4] text-[#33495B]",
  rejected: "border border-[#B8C7D2] bg-[#EAF0F4] text-[#33495B]",
  partially_received: "border border-[#B8C7D2] bg-[#EAF0F4] text-[#33495B]",
  received: "border border-[#A8DCC5] bg-[#E8F7F0] text-[#17643A]",
  cancelled: "border border-[#B8C7D2] bg-[#EAF0F4] text-[#33495B]",
};

function formatCurrency(
  value: number,
  currency: string
): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function formatDate(value: string | null): string {
  if (!value) return "-";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatDateTime(value: string | null): string {
  if (!value) return "-";

  return new Date(value).toLocaleString("id-ID");
}

function formatQuantity(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(Number(value) || 0);
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 border-b border-slate-100 py-3 last:border-0 sm:flex-row sm:justify-between sm:gap-4">
      <span className="text-sm text-slate-500">{label}</span>
      <span className="text-sm font-medium text-slate-800 sm:text-right">
        {value}
      </span>
    </div>
  );
}

export default async function PurchaseOrderDetailPage({
  params,
  searchParams,
}: PageProps) {
  await connection();

  const { id } = await params;
  const query = await searchParams;

  const {
    supabase,
    user,
    profile,
    authorized,
  } = await getAuthorizationContext("purchasing.view");

  if (!user) {
    redirect("/login");
  }

  if (!profile || !authorized) {
    redirect("/purchases?error=permission_denied");
  }

  // Periksa hak akses untuk perubahan Purchase Order.
  const {
    authorized: canUpdatePurchaseOrder,
  } = await getAuthorizationContext("purchasing.update");

  const { data, error } = await supabase
    .from("purchase_orders")
    .select(`
      id,
      po_number,
      order_date,
      expected_date,
      status,
      currency,
      subtotal,
      discount_amount,
      tax_amount,
      shipping_cost,
      grand_total,
      notes,
      created_at,
      submitted_at,
      approved_at,
      rejected_at,
      rejection_reason,
      cancelled_at,
      cancellation_reason,
      supplier:suppliers (
        supplier_code,
        supplier_name
      ),
      warehouse:warehouses (
        warehouse_code,
        warehouse_name
      ),
      items:purchase_order_items (
        id,
        product_variant_id,
        quantity,
        received_quantity,
        unit_cost,
        discount_amount,
        tax_amount,
        line_total,
        notes,
        product:products!fk_purchase_order_items_product_id (
          sku,
          product_name
        ),
        variant:product_variants!purchase_order_items_product_variant_id_fkey (
          variant_sku,
          variant_name
        )
      )
    `)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Purchase Order detail query failed:", error);
    redirect("/purchases?error=load_failed");
  }

  if (!data) {
    notFound();
  }

  const order = data as unknown as PurchaseOrderDetail;
  const variantIds = [...new Set(order.items.map((item) => item.product_variant_id).filter((value): value is string => Boolean(value)))];
  if (variantIds.length > 0) {
    const { data: attributeRows, error: attributeError } = await supabase
      .from("product_variant_attribute_values")
      .select("product_variant_id, product_attributes!fk_variant_attribute_values_attribute(attribute_name), product_attribute_values!fk_variant_attribute_values_value(value_name)")
      .in("product_variant_id", variantIds);
    if (attributeError) throw new Error(`Gagal mengambil atribut varian PO: ${attributeError.message}`);
    const attributesByVariant = new Map<string, { name: string; value: string }[]>();
    for (const row of (attributeRows ?? []) as unknown as { product_variant_id: string; product_attributes: { attribute_name: string } | null; product_attribute_values: { value_name: string } | null }[]) {
      const name = row.product_attributes?.attribute_name;
      const value = row.product_attribute_values?.value_name;
      if (!name || !value) continue;
      const current = attributesByVariant.get(row.product_variant_id) ?? [];
      current.push({ name, value });
      attributesByVariant.set(row.product_variant_id, current);
    }
    for (const item of order.items) {
      item.variant_attributes = item.product_variant_id ? attributesByVariant.get(item.product_variant_id) ?? [] : [];
    }
  }
  const currency = order.currency || "IDR";

  // Riwayat Goods Receipt: pencarian dan status diterapkan pada server.
  const receiptKeyword = (query.q ?? "").trim().slice(0, 100);
  const allowedReceiptStatuses = ["draft", "posted", "cancelled"] as const;
  const receiptStatus = allowedReceiptStatuses.includes(
    query.gr_status as (typeof allowedReceiptStatuses)[number]
  )
    ? query.gr_status!
    : "";
  const safeReceiptKeyword = receiptKeyword.replace(/[,%()]/g, "").trim();

  let receiptListQuery = supabase
    .from("goods_receipts")
    .select(`
      id,
      receipt_number,
      receipt_date,
      status,
      posted_at,
      created_at
    `)
    .eq("purchase_order_id", order.id);

  if (safeReceiptKeyword) {
    receiptListQuery = receiptListQuery.ilike(
      "receipt_number",
      `%${safeReceiptKeyword}%`
    );
  }

  if (receiptStatus) {
    receiptListQuery = receiptListQuery.eq("status", receiptStatus);
  }

  const [receiptListResult, receiptExistenceResult] = await Promise.all([
    receiptListQuery.order("created_at", { ascending: false }),
    supabase
      .from("goods_receipts")
      .select("id", { count: "exact", head: true })
      .eq("purchase_order_id", order.id),
  ]);

  const receiptError =
    receiptListResult.error || receiptExistenceResult.error;

  if (receiptError) {
    console.error("Goods Receipt history query failed:", receiptError);
  }

  const goodsReceipts =
    (receiptListResult.data ?? []) as GoodsReceiptSummary[];
  const hasAnyGoodsReceipt = (receiptExistenceResult.count ?? 0) > 0;

  const totalOrdered = order.items.reduce(
    (total, item) =>
      total + Number(item.quantity || 0),
    0
  );

  const totalReceived = order.items.reduce(
    (total, item) =>
      total + Number(item.received_quantity || 0),
    0
  );

  const totalRemaining = Math.max(
    totalOrdered - totalReceived,
    0
  );

  const canCreateGoodsReceipt =
    ["approved", "partially_received"].includes(order.status) &&
    order.items.some(
      (item) =>
        Number(item.quantity) >
        Number(item.received_quantity)
    );

  // PO hanya dapat dibatalkan jika masih approved dan belum memiliki GR.
  const canCancelPurchaseOrder =
    order.status === "approved" &&
    !receiptError &&
    !hasAnyGoodsReceipt &&
    canUpdatePurchaseOrder;

  return (
    <div className="min-h-screen bg-slate-100 md:flex md:h-screen md:min-h-0 md:overflow-hidden">
      <ErpSidebar activePath="/purchases" />

      <main className="hexa-purchases-theme min-h-0 min-w-0 flex-1 overflow-y-auto p-4 md:h-screen md:p-8">
        <div className="mx-auto w-full max-w-7xl min-w-0 space-y-6">

          {/* Header */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="hexa-submodule-title-row">
                <ProductBackButton href="/purchases" label="Kembali ke Pembelian" variant="purchase" />
                <h1 className="hexa-primary-title hexa-page-title text-2xl font-bold text-slate-900">
                  Detail Purchase Order
                </h1>
              </div>

              <p className="mt-1 text-sm text-slate-500">
                Nomor PO: {order.po_number}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {canCreateGoodsReceipt && (
                <a
                  href={`/purchases/${order.id}/goods-receipts/new`}
                  className="hexa-master-product-primary-action inline-flex items-center justify-center rounded-lg border border-[#071D36] bg-[#071D36] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0B315B] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                >
                  + Buat Goods Receipt
                </a>
              )}

              <span
                data-po-status={order.status}
                data-po-text-tone={order.status === "received" ? "success" : "dark"}
                className={`inline-flex w-fit items-center justify-center whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold hexa-po-status-badge ${
                  statusStyles[order.status] ||
                  "bg-slate-100 text-slate-700"
                }`}
              >
                <span className="hexa-po-status-label">{statusLabels[order.status] || "Status tidak dikenali"}</span>
              </span>
            </div>
          </div>

          {/* Notifikasi */}
          {query.created === "1" && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
              Purchase Order berhasil dibuat dan menunggu keputusan Approval.
            </div>
          )}

          {query.approved === "1" && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
              Purchase Order berhasil disetujui.
            </div>
          )}

          {query.rejected === "1" && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              Purchase Order berhasil ditolak.
            </div>
          )}

          {query.cancelled === "1" && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
              Purchase Order berhasil dibatalkan.
            </div>
          )}

          {query.error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {query.error === "approve_failed" &&
                "Approval Purchase Order gagal diproses."}

              {query.error === "reject_failed" &&
                "Pembatalan Purchase Order gagal diproses."}

              {query.error === "cancel_failed" &&
                "Pembatalan Purchase Order gagal diproses."}

              {query.error === "invalid_rejection_reason" &&
                "Alasan penolakan wajib diisi dan maksimal 1.000 karakter."}

              {query.error === "permission_denied" &&
                "Anda tidak memiliki hak akses untuk melakukan tindakan ini."}

              {![
                "approve_failed",
                "reject_failed",
                "cancel_failed",
                "invalid_rejection_reason",
                "permission_denied",
              ].includes(query.error) &&
                "Terjadi kesalahan saat memproses Purchase Order."}
            </div>
          )}

          {/* Approval dan Reject */}
          {order.status === "draft" && (
            <section className="rounded-xl border border-blue-200 bg-white p-4 shadow-sm sm:p-6">
              <h2 className="text-lg font-semibold text-slate-900">
                Keputusan Purchase Order
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Purchase Order ini menunggu keputusan akhir.
                Pilih Approve untuk melanjutkan proses pembelian
                atau Batalkan untuk menghentikan Purchase Order ini.
              </p>

              <div className="mt-5 flex flex-wrap items-end gap-4">
                <form
                  action={approvePurchaseOrderAction}
                  className="w-auto shrink-0"
                >
                  <input
                    type="hidden"
                    name="purchase_order_id"
                    value={order.id}
                  />

                  <button
                    type="submit"
                    className="hexa-po-approve-action w-auto min-w-[140px] rounded-md bg-green-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-green-700 active:scale-[.97]"
                  >
                    Approve Purchase Order
                  </button>
                </form>

                <form
                  action={rejectPurchaseOrderAction}
                  className="flex w-full min-w-0 flex-col items-start gap-3"
                >
                  <input
                    type="hidden"
                    name="purchase_order_id"
                    value={order.id}
                  />

                  <label
                    htmlFor="rejection_reason"
                    className="w-full text-sm font-medium text-slate-700"
                  >
                    Alasan Pembatalan
                  </label>

                  <textarea
                    id="rejection_reason"
                    name="rejection_reason"
                    required
                    maxLength={1000}
                    rows={1}
                    placeholder="Tuliskan alasan pembatalan Purchase Order..."
                    className="min-h-10 w-full max-w-[640px] resize rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />

                  <button
                    type="submit"
                    className="hexa-po-cancel-action group flex w-fit items-center justify-center rounded-lg border border-red-200/50 bg-gradient-to-br from-red-500/90 via-red-600/85 to-red-800/90 px-4 py-3 text-center text-sm font-bold !text-white shadow-[inset_0_1px_0_rgba(255,255,255,.28),0_5px_14px_rgba(127,29,29,.22)] backdrop-blur-md transition duration-150 hover:from-red-500 hover:via-red-600 hover:to-red-800 active:translate-y-px active:scale-[.99] active:shadow-inner disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Batalkan Purchase Order
                  </button>
                </form>
              </div>
            </section>
          )}

          {/* Cancel Purchase Order */}
          {canCancelPurchaseOrder && (
            <section className="rounded-xl border border-red-200 bg-white p-4 shadow-sm sm:p-6">
              <h2 className="text-lg font-semibold text-red-700">
                Pembatalan Purchase Order
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Purchase Order ini belum memiliki Goods Receipt
                dan masih dapat dibatalkan. Pembatalan akan mengubah
                status PO menjadi Dibatalkan.
              </p>

              <form
                action={cancelPurchaseOrderAction}
                className="mt-4 flex flex-col items-start gap-3"
              >
                <input
                  type="hidden"
                  name="purchase_order_id"
                  value={order.id}
                />

                <div>
                  <label
                    htmlFor="cancellation_reason"
                    className="mb-2 block text-sm font-medium text-slate-700"
                  >
                    Alasan Pembatalan
                  </label>

                  <textarea
                    id="cancellation_reason"
                    name="cancellation_reason"
                    required
                    maxLength={1000}
                    rows={2}
                    placeholder="Tuliskan alasan pembatalan Purchase Order..."
                    className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                  />
                </div>

                <button
                  type="submit"
                  className="hexa-po-cancel-action group flex w-fit items-center justify-center rounded-lg border border-red-200/50 bg-gradient-to-br from-red-500/90 via-red-600/85 to-red-800/90 px-4 py-3 text-center text-sm font-bold !text-white shadow-[inset_0_1px_0_rgba(255,255,255,.28),0_5px_14px_rgba(127,29,29,.22)] backdrop-blur-md transition duration-150 hover:from-red-500 hover:via-red-600 hover:to-red-800 active:translate-y-px active:scale-[.99] active:shadow-inner disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Batalkan Purchase Order
                </button>
              </form>
            </section>
          )}

          {/* Informasi Utama */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h2 className="mb-4 text-lg font-semibold text-slate-900">
              Informasi Purchase Order
            </h2>

            <div className="grid gap-x-10 md:grid-cols-2">
              <div>
                <DetailRow
                  label="Nomor PO"
                  value={order.po_number}
                />

                <DetailRow
                  label="Tanggal PO"
                  value={formatDate(order.order_date)}
                />

                <DetailRow
                  label="Tanggal Estimasi"
                  value={formatDate(order.expected_date)}
                />
              </div>

              <div>
                <DetailRow
                  label="Supplier"
                  value={
                    order.supplier
                      ? `${order.supplier.supplier_code} - ${order.supplier.supplier_name}`
                      : "-"
                  }
                />

                <DetailRow
                  label="Gudang Tujuan"
                  value={
                    order.warehouse
                      ? `${order.warehouse.warehouse_code} - ${order.warehouse.warehouse_name}`
                      : "-"
                  }
                />

                <DetailRow
                  label="Mata Uang"
                  value={currency}
                />
              </div>
            </div>
          </section>

          {/* Ringkasan Penerimaan */}
          <section id="purchase-receipt-metric-cards" className="grid grid-cols-1 gap-4 sm:grid-cols-3" aria-label="Ringkasan penerimaan Purchase Order">
            <div className="hexa-po-receipt-metric-card rounded-xl border border-[#071D36] bg-[#071D36] p-5 shadow-sm">
              <p className="hexa-po-metric-label text-sm font-medium text-white">Total Dipesan</p>
              <p className="hexa-po-metric-value mt-2 text-2xl font-bold text-white">{formatQuantity(totalOrdered)}</p>
            </div>

            <div className="hexa-po-receipt-metric-card rounded-xl border border-[#071D36] bg-[#071D36] p-5 shadow-sm">
              <p className="hexa-po-metric-label text-sm font-medium text-white">Total Diterima</p>
              <p className="hexa-po-metric-value mt-2 text-2xl font-bold text-white">{formatQuantity(totalReceived)}</p>
            </div>

            <div className="hexa-po-receipt-metric-card rounded-xl border border-[#071D36] bg-[#071D36] p-5 shadow-sm">
              <p className="hexa-po-metric-label text-sm font-medium text-white">Sisa Belum Diterima</p>
              <p className="hexa-po-metric-value mt-2 text-2xl font-bold text-white">{formatQuantity(totalRemaining)}</p>
            </div>
          </section>

          {/* Daftar Item Purchase Order */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 p-4 sm:p-6">
              <h2 className="text-lg font-semibold text-slate-900">
                Item Purchase Order
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Daftar produk dan rincian pembelian.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-sm text-slate-700">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-center align-middle">Produk</th>
                    <th className="px-3 py-2 text-center align-middle">Qty</th>
                    <th className="px-3 py-2 text-center align-middle">Diterima</th>
                    <th className="px-3 py-2 text-center align-middle">Sisa</th>
                    <th className="px-3 py-2 text-center align-middle">Harga Satuan</th>
                    <th className="px-3 py-2 text-center align-middle">Diskon</th>
                    <th className="px-3 py-2 text-center align-middle">Pajak</th>
                    <th className="px-3 py-2 text-center align-middle">Total</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {order.items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 align-middle text-center">
                        <p className="font-medium text-slate-900">
                          {item.product?.product_name || "-"}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          SKU Variant: {item.variant?.variant_sku ?? (item.product?.sku ? `${item.product.sku} · Legacy tanpa Variant` : "Variant tidak teridentifikasi")}
                        </p>
                        {item.variant?.variant_name && (
                          <p className="mt-1 text-sm font-medium text-slate-700">
                            {item.variant.variant_name}
                          </p>
                        )}
                        {item.variant_attributes && item.variant_attributes.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {item.variant_attributes.map((attribute) => (
                              <span key={attribute.name} className="rounded-md bg-blue-50 px-2 py-1 text-xs text-blue-800">
                                {attribute.name}: {attribute.value}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2 text-center align-middle tabular-nums">
                        {formatQuantity(item.quantity)}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2 text-center align-middle tabular-nums">
                        {formatQuantity(item.received_quantity)}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2 text-center align-middle font-medium tabular-nums text-amber-700">
                        {formatQuantity(
                          Math.max(
                            Number(item.quantity) -
                              Number(item.received_quantity),
                            0
                          )
                        )}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2 text-center align-middle tabular-nums">
                        {formatCurrency(item.unit_cost, currency)}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2 text-center align-middle tabular-nums">
                        {formatCurrency(item.discount_amount, currency)}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2 text-center align-middle tabular-nums">
                        {formatCurrency(item.tax_amount, currency)}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2 text-center align-middle font-semibold tabular-nums text-slate-900">
                        {formatCurrency(item.line_total, currency)}
                      </td>
                    </tr>
                  ))}

                  {order.items.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-10 text-center text-slate-500 align-middle"
                      >
                        Belum ada item Purchase Order.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Riwayat Goods Receipt */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 p-4 sm:p-6">
              <h2 className="text-lg font-semibold text-slate-900">
                Riwayat Goods Receipt
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Daftar penerimaan barang berdasarkan Purchase Order ini.
              </p>
            </div>

            <div className="border-b border-slate-200 p-5">
              <RealtimeFilterBar
                key={[receiptKeyword, receiptStatus].join("|")}
                initialKeyword={receiptKeyword}
                searchLabel="Nomor Goods Receipt"
                searchPlaceholder="Cari nomor GR..."
                hideSearchLabel
                hideResetButton
                filters={[
                  {
                    param: "gr_status",
                    label: "Status Goods Receipt",
                    initialValue: receiptStatus,
                    options: [
                      { value: "", label: "Semua Status" },
                      { value: "draft", label: "Draft" },
                      { value: "posted", label: "Diterima" },
                      { value: "cancelled", label: "Dibatalkan" },
                    ],
                  },
                ]}
              />
            </div>

            {receiptError ? (
              <div className="p-5 text-sm text-red-600">
                Riwayat Goods Receipt gagal dimuat.
              </div>
            ) : goodsReceipts.length === 0 ? (
              <div className="p-8 text-center">
                <p className="font-medium text-slate-700">
                  {hasAnyGoodsReceipt
                    ? "Goods Receipt tidak ditemukan"
                    : "Belum ada Goods Receipt."}
                </p>

                <p className="mt-1 text-sm text-slate-500">
                  {hasAnyGoodsReceipt
                    ? "Ubah kata kunci atau filter status untuk melihat hasil lain."
                    : "Penerimaan barang akan tercatat di sini."}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] text-center text-sm">
                  <thead className="bg-slate-50 text-center text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-center align-middle">Nomor GR</th>
                      <th className="px-3 py-2 text-center align-middle">Tanggal</th>
                      <th className="px-3 py-2 text-center align-middle">Status</th>
                      <th className="px-3 py-2 text-center align-middle">Waktu Penerimaan</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {goodsReceipts.map((receipt) => (
                      <tr
                        key={receipt.id}
                        className="hover:bg-slate-50"
                      >
                        <td className="px-3 py-2 text-center font-semibold text-blue-700 align-middle">
                          <a
                            href={`/purchases/${id}/goods-receipts/${receipt.id}`}
                            className="hover:text-blue-900 hover:underline"
                          >
                            {receipt.receipt_number}
                          </a>
                        </td>

                        <td className="px-3 py-2 text-center text-slate-600 align-middle">
                          {formatDate(receipt.receipt_date)}
                        </td>

                        <td className="px-3 py-2 text-center align-middle">
                          <span
                            className={`inline-flex w-fit items-center justify-center whitespace-nowrap rounded-md border px-3 py-1 text-xs font-bold ${
                              receipt.status === "posted"
                                ? "border-[#A8DCC5] bg-[#E8F7F0] text-[#17643A]"
                                : "border-[#B8C7D2] bg-[#EAF0F4] text-[#33495B]"
                            }`}
                          >
                            {receipt.status === "posted"
                              ? "Diterima"
                              : receipt.status === "cancelled"
                                ? "Dibatalkan"
                                : "Draft"}
                          </span>
                        </td>

                        <td className="px-3 py-2 text-slate-600 text-center align-middle">
                          {formatDateTime(receipt.posted_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Ringkasan Total */}
          <section className="w-full">
            <div className="w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <h2 className="px-5 py-4 text-lg font-semibold text-slate-900">
                Ringkasan Pembayaran
              </h2>
              <table id="purchase-payment-summary-table" className="w-full table-fixed border-collapse text-sm">
                <colgroup>
                  <col className="w-[55%]" />
                  <col className="w-[45%]" />
                </colgroup>
                <tbody>
                  <tr className="border-t border-slate-100">
                    <th scope="row" className="px-5 py-3 text-left font-normal text-slate-600">Subtotal</th>
                    <td className="px-5 py-3 text-right tabular-nums text-slate-900">{formatCurrency(order.subtotal, currency)}</td>
                  </tr>
                  <tr className="border-t border-slate-100">
                    <th scope="row" className="px-5 py-3 text-left font-normal text-slate-600">Total Diskon</th>
                    <td className="px-5 py-3 text-right tabular-nums text-slate-900">{formatCurrency(order.discount_amount, currency)}</td>
                  </tr>
                  <tr className="border-t border-slate-100">
                    <th scope="row" className="px-5 py-3 text-left font-normal text-slate-600">Total Pajak</th>
                    <td className="px-5 py-3 text-right tabular-nums text-slate-900">{formatCurrency(order.tax_amount, currency)}</td>
                  </tr>
                  <tr className="border-t border-slate-100">
                    <th scope="row" className="px-5 py-3 text-left font-normal text-slate-600">Biaya Pengiriman</th>
                    <td className="px-5 py-3 text-right tabular-nums text-slate-900">{formatCurrency(order.shipping_cost, currency)}</td>
                  </tr>
                  <tr className="border-t border-slate-200 bg-slate-50">
                    <th scope="row" className="px-5 py-4 text-left font-bold text-slate-900">Grand Total</th>
                    <td className="px-5 py-4 text-right text-base font-extrabold tabular-nums text-[#0756A5]">{formatCurrency(order.grand_total, currency)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Catatan */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h2 className="mb-3 text-lg font-semibold text-slate-900">
              Catatan Purchase Order
            </h2>

            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">
              {order.notes || "Tidak ada catatan."}
            </p>
          </section>

          {/* Informasi Proses */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h2 className="mb-3 text-lg font-semibold text-slate-900">
              Informasi Proses
            </h2>

            <DetailRow
              label="Dibuat"
              value={formatDateTime(order.created_at)}
            />

            <DetailRow
              label="Disetujui"
              value={formatDateTime(order.approved_at)}
            />

            <DetailRow
              label="Dibatalkan"
              value={formatDateTime(order.rejected_at)}
            />

            {order.status === "rejected" && (
              <DetailRow
                label="Alasan Pembatalan"
                value={
                  <span className="whitespace-pre-wrap text-red-700">
                    {order.rejection_reason || "-"}
                  </span>
                }
              />
            )}

            <DetailRow
              label="Waktu Pembatalan"
              value={formatDateTime(order.cancelled_at)}
            />

            {order.status === "cancelled" && (
              <DetailRow
                label="Alasan Pembatalan"
                value={
                  <span className="whitespace-pre-wrap text-red-700">
                    {order.cancellation_reason || "-"}
                  </span>
                }
              />
            )}
          </section>

        </div>
      </main>
    </div>
  );
}
