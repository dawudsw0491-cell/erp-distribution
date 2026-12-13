import StatusBadge from "@/components/ui/status-badge";

import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";

import ErpSidebar from "@/components/layout/erp-sidebar";
import ProductBackButton from "@/app/products/product-back-button";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import { recoverPostedGoodsReceiptImeiAction, recordSupplierPaymentAction } from "../../../actions";

export const instant = false;

type PageProps = {
  params: Promise<{
    id: string;
    receiptId: string;
  }>;
  searchParams: Promise<{
    error?: string;
    created?: string;
    receipt_posted?: string;
    imei_recovered?: string;
    payment_saved?: string;
  }>;
};

type ReceiptDetail = {
  id: string;
  receipt_number: string;
  receipt_date: string;
  status: string;
  notes: string | null;
  created_at: string;
  posted_at: string | null;
  purchase_order_id: string;
  supplier_id: string;
  warehouse_id: string;
  purchase_order: {
    po_number: string;
    payment_method: "cash" | "credit";
  } | null;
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
    quantity_received: number;
    unit_cost: number;
    discount_amount: number;
    tax_amount: number;
    line_total: number;
    inventory_status: string;
    notes: string | null;
    purchase_order_item: {
      product: {
        sku: string;
        product_name: string;
      } | null;
      product_variant: {
        variant_sku: string;
        variant_name: string | null;
        product: { tracking_type: string } | null;
      } | null;
      variant_attributes?: { name: string; value: string }[];
    } | null;
    units: {
      id: string;
      unit_code: string;
      identifiers: {
        identifier_type: string;
        identifier_value: string;
      }[];
    }[];
    variant_attributes?: { name: string; value: string }[];
  }[];
};

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function formatDate(value: string | null): string {
  if (!value) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date(`${value.slice(0, 10)}T00:00:00`));
}

function formatDateTime(value: string | null): string {
  return value ? new Date(value).toLocaleString("id-ID") : "-";
}

function getReceiptVariantBadges(attributes: { name: string; value: string }[]) {
  const values = new Map(attributes.map((attribute) => [
    attribute.name.trim().toLowerCase().replace(/[^a-z0-9]/g, ""),
    attribute.value.trim(),
  ]));
  const network = values.get("network") ?? values.get("jaringan");
  const ram = values.get("ram")?.replace(/\s*gb$/i, "");
  const rom = values.get("rom")?.replace(/\s*gb$/i, "");
  const color = values.get("color") ?? values.get("warna");
  const warranty = values.get("warranty") ?? values.get("garansi");

  const titleCase = (value: string) =>
    value.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

  return [
    network,
    ram && rom ? `${ram}/${rom}GB` : ram ? `${ram}GB` : rom ? `${rom}GB` : null,
    color ? titleCase(color) : null,
    warranty ? titleCase(warranty).replace(/^Internasional$/i, "International") : null,
  ].filter((value): value is string => Boolean(value));
}

function formatJumlah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 3,
  }).format(Number(value) || 0);
}

const statusLabels: Record<string, string> = {
  draft: "Draf",
  posted: "Diterima",
  cancelled: "Dibatalkan",
};

export default async function GoodsReceiptDetailPage({
  params,
  searchParams,
}: PageProps) {
  await connection();

  const { id, receiptId } = await params;
  const query = await searchParams;

  const {
    supabase,
    user,
    profile,
    authorized,
  } = await getAuthorizationContext("purchasing.view");

  if (!user) redirect("/login");

  if (!profile || !authorized) {
    redirect("/purchases?error=permission_denied");
  }

  const { data, error } = await supabase
    .from("goods_receipts")
    .select(`
      id,
      receipt_number,
      receipt_date,
      status,
      notes,
      created_at,
      posted_at,
      purchase_order_id,
      supplier_id,
      warehouse_id,
      purchase_order:purchase_orders (
        po_number,
        payment_method
      ),
      supplier:suppliers (
        supplier_code,
        supplier_name
      ),
      warehouse:warehouses (
        warehouse_code,
        warehouse_name
      ),
      items:goods_receipt_items (
        id,
        quantity_received,
        unit_cost,
        discount_amount,
        tax_amount,
        line_total,
        inventory_status,
        notes,
        purchase_order_item:purchase_order_items!goods_receipt_items_purchase_order_item_id_fkey (
          product:products!fk_purchase_order_items_product_id (
            sku,
            product_name
          ),
          product_variant:product_variants!purchase_order_items_product_variant_id_fkey (
            variant_sku,
            variant_name,
            product:products ( tracking_type )
          )
        ),
        units:goods_receipt_units (
          id,
          unit_code,
          identifiers:goods_receipt_unit_identifiers (
            identifier_type,
            identifier_value
          )
        )
      )
    `)
    .eq("id", receiptId)
    .eq("purchase_order_id", id)
    .maybeSingle();

  if (error) {
    console.error("Penerimaan Barang detail query failed:", error);
    redirect(`/purchases/${id}?error=load_failed`);
  }

  if (!data) notFound();

  const receipt = data as unknown as ReceiptDetail;
  const itemVariantIdsResult = await supabase
    .from("goods_receipt_items")
    .select("id, purchase_order_item:purchase_order_items!goods_receipt_items_purchase_order_item_id_fkey(product_variant_id)")
    .eq("goods_receipt_id", receiptId);
  if (itemVariantIdsResult.error) throw new Error(`Gagal mengambil varian Penerimaan Barang: ${itemVariantIdsResult.error.message}`);
  const variantIdByItem = new Map<string, string>();
  for (const row of (itemVariantIdsResult.data ?? []) as unknown as { id: string; purchase_order_item: { product_variant_id: string | null } | null }[]) {
    if (row.purchase_order_item?.product_variant_id) variantIdByItem.set(row.id, row.purchase_order_item.product_variant_id);
  }
  const variantIdsForAttributes = [...new Set([...variantIdByItem.values()])];
  const attributesByVariant = new Map<string, { name: string; value: string }[]>();
  if (variantIdsForAttributes.length > 0) {
    const { data: attributeRows, error: attributeError } = await supabase
      .from("product_variant_attribute_values")
      .select("product_variant_id, product_attributes!fk_variant_attribute_values_attribute(attribute_name), product_attribute_values!fk_variant_attribute_values_value(value_name)")
      .in("product_variant_id", variantIdsForAttributes);
    if (attributeError) throw new Error(`Gagal mengambil atribut varian GR: ${attributeError.message}`);
    for (const row of (attributeRows ?? []) as unknown as { product_variant_id: string; product_attributes: { attribute_name: string } | null; product_attribute_values: { value_name: string } | null }[]) {
      const name = row.product_attributes?.attribute_name;
      const value = row.product_attribute_values?.value_name;
      if (!name || !value) continue;
      const current = attributesByVariant.get(row.product_variant_id) ?? [];
      current.push({ name, value });
      attributesByVariant.set(row.product_variant_id, current);
    }
  }
  for (const item of receipt.items) {
    const variantId = variantIdByItem.get(item.id);
    item.variant_attributes = variantId ? attributesByVariant.get(variantId) ?? [] : [];
  }

  const totalJumlah = receipt.items.reduce(
    (sum, item) => sum + Number(item.quantity_received || 0),
    0
  );

  const totalValue = receipt.items.reduce(
    (sum, item) =>
      sum +
      Number(item.quantity_received || 0) *
        Number(item.unit_cost || 0) -
      Number(item.discount_amount || 0),
    0
  );

  const paymentSubtotal = receipt.items.reduce(
    (sum, item) =>
      sum +
      Number(item.quantity_received || 0) * Number(item.unit_cost || 0),
    0
  );
  const paymentDiscount = receipt.items.reduce(
    (sum, item) => sum + Number(item.discount_amount || 0),
    0
  );
  const paymentTax = receipt.items.reduce(
    (sum, item) => sum + Number(item.tax_amount || 0),
    0
  );
  const paymentGrandTotal = paymentSubtotal - paymentDiscount + paymentTax;
  const { data: paymentRows, error: paymentRowsError } = await supabase
    .from("supplier_payments")
    .select("id, payment_number, payment_date, amount, payment_method, reference_number, notes")
    .eq("goods_receipt_id", receipt.id)
    .order("payment_date", { ascending: false })
    .order("created_at", { ascending: false });
  const payments = paymentRows ?? [];
  const paidTotal = payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  const outstanding = Math.max(paymentGrandTotal - paidTotal, 0);
  const isCreditPurchase = receipt.purchase_order?.payment_method === "credit";
  const { data: canRecordPayment } = await supabase.rpc("has_permission", { required_permission: "purchasing.create" });

  return (
    <div className="min-h-screen bg-slate-100 md:flex md:h-screen md:overflow-hidden">
      <ErpSidebar activePath="/purchases" />

      <main className="hexa-purchases-theme min-h-0 min-w-0 flex-1 overflow-y-auto p-4 md:h-screen md:p-8">
        <div className="mx-auto w-full max-w-7xl space-y-6">

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="hexa-submodule-title-row">
                <ProductBackButton href={`/purchases/${id}`} label="Kembali ke Pesanan Pembelian" variant="purchase" />
                <h1 className="hexa-primary-title hexa-page-title text-2xl font-bold text-slate-900">
                  Detail Penerimaan Barang
                </h1>
              </div>

              <p className="mt-1 text-sm text-slate-500">
                Nomor GR: {receipt.receipt_number}
              </p>
            </div>

            <StatusBadge status={receipt.status} label={statusLabels[receipt.status] || "Status tidak dikenali"} />
          </div>

          {query.created === "1" && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
              Penerimaan Barang berhasil disimpan dan stok telah diperbarui.
            </div>
          )}

          {query.receipt_posted === "1" && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
              Penerimaan barang berhasil disimpan dan saldo persediaan telah diperbarui.
            </div>
          )}

          {query.payment_saved === "1" && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">Pembayaran supplier berhasil dicatat.</div>
          )}

          {query.imei_recovered === "1" && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
              Identitas IMEI berhasil dipulihkan dan ditautkan ke pergerakan stok yang sudah ada. Kuantitas persediaan tidak ditambah.
            </div>
          )}

          {query.error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {query.error === "payment_failed" ? "Pembayaran gagal dicatat. Pastikan nominal tidak melebihi sisa piutang." : query.error === "invalid_payment_data" ? "Data pembayaran tidak valid." : query.error === "post_failed"
                ? "Proses penerimaan barang gagal. Periksa data penerimaan dan hak akses."
                : query.error === "imei_recovery_failed"
                  ? "Pemulihan IMEI gagal. Pastikan IMEI benar, belum digunakan unit lain, dan item memenuhi syarat pemulihan."
                  : query.error === "invalid_imei"
                    ? "IMEI harus terdiri dari 15 digit."
                    : "Terjadi kesalahan saat memuat atau memproses Penerimaan Barang."}
            </div>
          )}

          <section id="purchase-receipt-metric-cards" className="grid grid-cols-1 gap-4 sm:grid-cols-2" aria-label="Ringkasan Penerimaan Barang">
            <div className="hexa-po-receipt-metric-card rounded-xl border border-[#071D36] bg-[#071D36] p-5 shadow-sm">
              <p className="hexa-po-metric-label text-sm font-medium text-white">Total Jumlah Diterima</p>
              <p className="hexa-po-metric-value mt-2 text-2xl font-bold text-white">{formatJumlah(totalJumlah)}</p>
            </div>

            <div className="hexa-po-receipt-metric-card rounded-xl border border-[#071D36] bg-[#071D36] p-5 shadow-sm">
              <p className="hexa-po-metric-label text-sm font-medium text-white">Nilai Barang Setelah Diskon</p>
              <p className="hexa-po-metric-value mt-2 text-2xl font-bold text-white">{formatCurrency(totalValue)}</p>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold text-slate-900">
              Informasi Penerimaan
            </h2>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="text-sm text-slate-500">Nomor Penerimaan</p>
                <p className="mt-1 font-semibold text-slate-900">
                  {receipt.receipt_number}
                </p>
              </div>

              <div>
                <p className="text-sm text-slate-500">Pesanan Pembelian</p>
                <p className="mt-1 font-semibold text-slate-900">
                  {receipt.purchase_order?.po_number || "-"}
                </p>
              </div>

              <div>
                <p className="text-sm text-slate-500">Tanggal Penerimaan</p>
                <p className="mt-1 font-medium text-slate-800">
                  {formatDate(receipt.receipt_date)}
                </p>
              </div>

              <div>
                <p className="text-sm text-slate-500">Pemasok</p>
                <p className="mt-1 font-medium text-slate-800">
                  {receipt.supplier
                    ? `${receipt.supplier.supplier_code} - ${receipt.supplier.supplier_name}`
                    : "-"}
                </p>
              </div>

              <div>
                <p className="text-sm text-slate-500">Gudang</p>
                <p className="mt-1 font-medium text-slate-800">
                  {receipt.warehouse
                    ? `${receipt.warehouse.warehouse_code} - ${receipt.warehouse.warehouse_name}`
                    : "-"}
                </p>
              </div>

              <div>
                <p className="text-sm text-slate-500">Waktu Penerimaan</p>
                <p className="mt-1 font-medium text-slate-800">
                  {formatDateTime(receipt.posted_at)}
                </p>
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 p-5">
              <h2 className="text-lg font-semibold text-slate-900">
                Item Penerimaan Barang
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table id="goods-receipt-items-table" className="w-full min-w-[900px] text-sm text-slate-700">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-center align-middle">Produk</th>
                    <th className="px-3 py-2 text-center align-middle">Varian</th>
                    <th className="px-3 py-2 text-center align-middle">IMEI / Serial</th>
                    <th className="px-3 py-2 text-center align-middle">Jumlah</th>
                    <th className="px-3 py-2 text-center align-middle">Harga Satuan</th>
                    <th className="px-3 py-2 text-center align-middle">Diskon</th>
                    <th className="px-3 py-2 text-center align-middle">Pajak</th>
                    <th className="px-3 py-2 text-center align-middle">Status Stok</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200">
                  {receipt.items.map((item) => {
                    const product = item.purchase_order_item?.product;
                    const variantBadges = getReceiptVariantBadges(item.variant_attributes ?? []);

                    return (
                      <tr key={item.id}>
                        <td className="px-3 py-2 align-middle text-center">
                          <p className="font-medium text-slate-900">
                            {product?.product_name || "-"}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            SKU Produk: {product?.sku || "-"}
                          </p>
                        </td>

                        <td className="px-3 py-2 align-middle text-center">
                          <p className="text-xs font-medium text-blue-700">
                            {item.purchase_order_item?.product_variant?.variant_sku || "Varian belum terhubung"}
                          </p>
                          {variantBadges.length > 0 && (
                            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                              {variantBadges.map((value, index) => (
                                <span key={`${item.id}-badge-${index}`} className="rounded-md bg-blue-50 px-2 py-1 text-xs text-blue-800">
                                  {value}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-2 align-middle text-center">
                          {item.units.length > 0 ? (
                            <div className="flex flex-col items-center gap-1">
                              {item.units.flatMap((unit, unitIndex) =>
                                unit.identifiers.map((identifier, identifierIndex) => (
                                  <div key={`${unit.id}-${identifierIndex}`} className="rounded-md bg-slate-50 px-2 py-1 text-xs font-mono font-semibold text-slate-800">
                                    {identifier.identifier_value}
                                  </div>
                                ))
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-3 py-2 align-middle tabular-nums text-center">
                          {formatJumlah(item.quantity_received)}
                        </td>

                        <td className="px-3 py-2 text-center tabular-nums align-middle">
                          {formatCurrency(item.unit_cost)}
                        </td>

                        <td className="px-3 py-2 text-center tabular-nums align-middle">
                          {formatCurrency(item.discount_amount)}
                        </td>

                        <td className="px-3 py-2 text-center tabular-nums align-middle">
                          {formatCurrency(item.tax_amount)}
                        </td>

                        <td className="px-3 py-2 text-center align-middle">
                          {item.inventory_status === "available" ? "Tersedia" : item.inventory_status === "quarantine" ? "Karantina" : item.inventory_status === "damaged" ? "Rusak" : item.inventory_status === "repair" ? "Perbaikan" : item.inventory_status === "reserved" ? "Dipesan" : item.inventory_status}
                        </td>
                      </tr>
                    );
                  })}

                  {receipt.items.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-5 py-8 text-center text-slate-500 align-middle">
                        Belum ada item penerimaan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="w-full">
            <div className="w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <h2 className="px-5 pb-2 pt-4 text-base font-semibold text-slate-900">
                Ringkasan Pembayaran
              </h2>
              <div id="goods-receipt-payment-summary" className="space-y-1 px-5 pb-4 text-sm">
                <div className="flex items-center justify-between gap-4 py-1.5">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="tabular-nums text-slate-800">{formatCurrency(paymentSubtotal)}</span>
                </div>
                <div className="flex items-center justify-between gap-4 py-1.5">
                  <span className="text-slate-500">Total Diskon</span>
                  <span className="tabular-nums text-slate-800">{formatCurrency(paymentDiscount)}</span>
                </div>
                <div className="flex items-center justify-between gap-4 py-1.5">
                  <span className="text-slate-500">Total Pajak</span>
                  <span className="tabular-nums text-slate-800">{formatCurrency(paymentTax)}</span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-4 rounded-lg bg-slate-50 px-4 py-3">
                  <span className="font-bold text-slate-900">Grand Total</span>
                  <span className="text-base font-extrabold tabular-nums text-[#0756A5]">{formatCurrency(paymentGrandTotal)}</span>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Pembayaran Supplier</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {isCreditPurchase ? "Pembayaran dicatat berdasarkan nilai barang yang benar-benar diterima pada GR ini." : "Pembelian cash tidak membentuk piutang supplier."}
                </p>
              </div>
              <span className={isCreditPurchase && outstanding > 0 && paidTotal <= 0 ? "hexa-payment-status-unpaid" : "hexa-payment-status-paid"}>{isCreditPurchase ? (outstanding <= 0 ? "Lunas" : paidTotal > 0 ? "Dibayar Sebagian" : "Belum Dibayar") : "Cash"}</span>
            </div>
            <div id="supplier-gr-payment-summary-cards" className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="purchase-summary-card rounded-lg p-3"><p className="text-xs font-medium">Nilai GR</p><p className="mt-1 font-bold">{formatCurrency(paymentGrandTotal)}</p></div>
              <div className="purchase-summary-card rounded-lg p-3"><p className="text-xs font-medium">Sudah Dibayar</p><p className="mt-1 font-bold">{formatCurrency(paidTotal)}</p></div>
              <div className="purchase-summary-card rounded-lg p-3"><p className="text-xs font-medium">Sisa Piutang</p><p className="mt-1 font-bold">{formatCurrency(isCreditPurchase ? outstanding : 0)}</p></div>
            </div>
            <div
              id="supplier-payment-summary-table-gap"
              aria-hidden="true"
              style={{ display: "block", width: "100%", height: "32px", minHeight: "32px", flexShrink: 0 }}
            />
            {paymentRowsError ? (
              <p className="mt-4 text-sm text-red-600">Riwayat pembayaran gagal dimuat.</p>
            ) : (
              <div
                id="supplier-payment-history-spacing"
                className="overflow-x-auto rounded-lg border border-slate-200"
                style={{ display: "block", width: "100%", marginTop: 0, marginBottom: "24px", paddingTop: "8px", paddingBottom: "8px" }}
              >
                <table id="supplier-payment-history-table" className="w-full min-w-[700px] border-collapse text-sm text-slate-700">
                  <thead className="bg-[#B7D0E8] text-xs font-bold uppercase tracking-wide text-[#17365D]">
                    <tr>
                      <th className="px-3 py-2 text-center align-middle">Nomor Pembayaran</th>
                      <th className="px-3 py-2 text-center align-middle">Tanggal</th>
                      <th className="px-3 py-2 text-center align-middle">Metode</th>
                      <th className="px-3 py-2 text-center align-middle">Referensi</th>
                      <th className="px-3 py-2 text-center align-middle">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((payment) => (
                      <tr key={payment.id} className="border-b border-slate-200 transition-colors hover:bg-slate-50">
                        <td className="px-3 py-2 text-center align-middle font-semibold">{payment.payment_number}</td>
                        <td className="px-3 py-2 text-center align-middle">{formatDate(payment.payment_date)}</td>
                        <td className="px-3 py-2 text-center align-middle">{payment.payment_method === "bank_transfer" ? "Transfer Bank" : payment.payment_method === "cash" ? "Tunai" : "Lainnya"}</td>
                        <td className="px-3 py-2 text-center align-middle">{payment.reference_number || "-"}</td>
                        <td className="px-3 py-2 text-center align-middle tabular-nums">{formatCurrency(Number(payment.amount))}</td>
                      </tr>
                    ))}
                    {payments.length === 0 && (
                      <tr className="border-b border-slate-200">
                        <td colSpan={5} className="px-5 py-8 text-center align-middle text-slate-500">Belum ada pembayaran.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
            {receipt.status === "posted" && isCreditPurchase && outstanding > 0 && canRecordPayment === true && (
              <form action={recordSupplierPaymentAction} className="mt-5 grid gap-3 border-t border-slate-200 pt-5 sm:grid-cols-2">
                <input type="hidden" name="goods_receipt_id" value={receipt.id} />
                <input type="hidden" name="purchase_order_id" value={receipt.purchase_order_id} />
                <label className="text-sm font-medium text-slate-700">Tanggal Pembayaran
                  <input name="payment_date" type="date" required defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                </label>
                <label className="text-sm font-medium text-slate-700">Nominal Pembayaran
                  <input name="amount" type="number" min="0.01" max={outstanding.toFixed(2)} step="0.01" required placeholder="Masukkan nominal" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                </label>
                <label className="text-sm font-medium text-slate-700">Metode
                  <select name="payment_method" required defaultValue="bank_transfer" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2">
                    <option value="bank_transfer">Transfer Bank</option><option value="cash">Tunai</option><option value="other">Lainnya</option>
                  </select>
                </label>
                <label className="text-sm font-medium text-slate-700">Nomor Referensi
                  <input name="reference_number" maxLength={120} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="Opsional" />
                </label>
                <label className="text-sm font-medium text-slate-700 sm:col-span-2">Catatan
                  <input name="notes" maxLength={1000} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="Opsional" />
                </label>
                <div className="sm:col-span-2">
                  <button type="submit" className="hexa-supplier-payment-submit">Simpan Pembayaran</button>
                </div>
              </form>
            )}
          </section>

          {receipt.status === "posted" && receipt.items.some((item) =>
            item.purchase_order_item?.product_variant?.product?.tracking_type === "imei" &&
            Number(item.quantity_received) > item.units.length
          ) && (
            <section className="rounded-xl border border-amber-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-slate-900">Pemulihan Identitas IMEI</h2>
              <p className="mt-1 text-sm text-slate-600">
                Gunakan hanya IMEI asli dari unit fisik yang diterima. Pemulihan ini melengkapi identitas unit pada Penerimaan Barang yang sudah dikonfirmasi dan menautkannya ke pergerakan stok yang ada, tanpa menambah kuantitas persediaan.
              </p>
              <div className="mt-4 space-y-3">
                {receipt.items.filter((item) =>
                  item.purchase_order_item?.product_variant?.product?.tracking_type === "imei" &&
                  Number(item.quantity_received) > item.units.length
                ).map((item) => (
                  <form key={item.id} action={recoverPostedGoodsReceiptImeiAction}
                    className="grid gap-3 rounded-lg border border-slate-200 p-4 sm:grid-cols-[1fr_260px_auto] sm:items-end">
                    <input type="hidden" name="goods_receipt_item_id" value={item.id} />
                    <input type="hidden" name="goods_receipt_id" value={receipt.id} />
                    <input type="hidden" name="purchase_order_id" value={receipt.purchase_order_id} />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{item.purchase_order_item?.product?.product_name || "Produk IMEI"}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Unit terdaftar: {item.units.length} / {formatJumlah(item.quantity_received)}
                      </p>
                    </div>
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-slate-600">IMEI asli (15 digit)</span>
                      <input name="imei_1" type="text" inputMode="numeric" autoComplete="off"
                        maxLength={15} pattern="[0-9]{15}" required
                        placeholder="Masukkan IMEI perangkat"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                    </label>
                    <button type="submit"
                      className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 active:scale-[.97]">
                      Pulihkan IMEI
                    </button>
                  </form>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-2 font-semibold text-slate-900">
              Catatan Penerimaan
            </h2>
            <p className="whitespace-pre-wrap text-sm text-slate-600">
              {receipt.notes || "Tidak ada catatan."}
            </p>
          </section>



        </div>
      </main>
    </div>
  );
}
