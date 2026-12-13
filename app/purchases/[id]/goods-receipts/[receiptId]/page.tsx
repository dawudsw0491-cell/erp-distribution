import StatusBadge from "@/components/ui/status-badge";

import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";

import ErpSidebar from "@/components/layout/erp-sidebar";
import ProductBackButton from "@/app/products/product-back-button";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import { confirmGoodsReceiptAction, recoverPostedGoodsReceiptImeiAction } from "../../../actions";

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
        po_number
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
              Penerimaan Barang berhasil dibuat sebagai draf.
            </div>
          )}

          {query.receipt_posted === "1" && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
              Penerimaan barang berhasil dikonfirmasi dan saldo persediaan telah diperbarui.
            </div>
          )}

          {query.imei_recovered === "1" && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
              Identitas IMEI berhasil dipulihkan dan ditautkan ke pergerakan stok yang sudah ada. Kuantitas persediaan tidak ditambah.
            </div>
          )}

          {query.error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {query.error === "post_failed"
                ? "Proses penerimaan barang gagal. Periksa data penerimaan dan hak akses."
                : query.error === "imei_recovery_failed"
                  ? "Pemulihan IMEI gagal. Pastikan IMEI benar, belum digunakan unit lain, dan item memenuhi syarat pemulihan."
                  : query.error === "invalid_imei"
                    ? "IMEI harus terdiri dari 15 digit."
                    : "Terjadi kesalahan saat memuat atau memproses Penerimaan Barang."}
            </div>
          )}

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

          <section className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">Total Jumlah Diterima</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {formatJumlah(totalJumlah)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">
                Nilai Barang Setelah Diskon
              </p>
              <p className="mt-2 text-2xl font-bold text-blue-700">
                {formatCurrency(totalValue)}
              </p>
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
                    <th className="px-3 py-2 text-center align-middle">Jumlah</th>
                    <th className="px-3 py-2 text-center align-middle">Harga Satuan</th>
                    <th className="px-3 py-2 text-center align-middle">Diskon</th>
                    <th className="px-3 py-2 text-center align-middle">Pajak</th>
                    <th className="px-3 py-2 text-center align-middle">Status Stok</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {(() => {
                    const productGroups = new Map<string, typeof receipt.items>();
                    for (const receiptItem of receipt.items) {
                      const productKey = receiptItem.purchase_order_item?.product?.sku ?? receiptItem.purchase_order_item?.product?.product_name ?? receiptItem.id;
                      const group = productGroups.get(productKey) ?? [];
                      group.push(receiptItem);
                      productGroups.set(productKey, group);
                    }

                    return [...productGroups.values()].flatMap((group) =>
                      group.map((item, itemIndex) => {
                        const product = item.purchase_order_item?.product;
                        const variantBadges = getReceiptVariantBadges(item.variant_attributes ?? []);

                        return (
                      <tr key={item.id}>
                        {itemIndex === 0 && (
                          <td rowSpan={group.length} className="bg-white px-3 py-2 align-middle text-center">
                            <p className="font-medium text-slate-900">
                              {product?.product_name || "-"}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              SKU Produk: {product?.sku || "-"}
                            </p>
                          </td>
                        )}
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
                      })
                    );
                  })()}

                  {receipt.items.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-slate-500 align-middle">
                        Belum ada item penerimaan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {receipt.items.some((item) => item.units.length > 0) && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 p-5">
                <h2 className="text-lg font-semibold text-slate-900">Identitas Unit per SKU</h2>
                <p className="mt-1 text-sm text-slate-500">Setiap IMEI ditampilkan bersama produk, SKU, dan warna dari baris PO asal.</p>
              </div>
              <div className="divide-y divide-slate-100">
                {receipt.items.filter((item) => item.units.length > 0).map((item) => (
                  <div key={item.id} className="space-y-3 p-5">
                    <div>
                      <p className="font-semibold text-slate-900">{item.purchase_order_item?.product?.product_name || "Produk"}</p>
                      <p className="text-xs text-slate-500">SKU: {item.purchase_order_item?.product_variant?.variant_sku || "-"}</p>
                      {item.purchase_order_item?.product_variant?.variant_name && <p className="text-sm font-medium text-slate-700">{item.purchase_order_item.product_variant.variant_name}</p>}
                      {item.variant_attributes?.length ? <div className="mt-2 flex flex-wrap gap-1.5">{item.variant_attributes.map((attribute) => <span key={attribute.name} className="rounded-md bg-blue-50 px-2 py-1 text-xs text-blue-800">{attribute.name}: {attribute.value}</span>)}</div> : null}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {item.units.map((unit, index) => (
                        <div key={unit.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                          <p className="text-xs text-slate-500">Unit {index + 1} · {unit.unit_code}</p>
                          {unit.identifiers.map((identifier, identifierIndex) => <p key={`${unit.id}-${identifierIndex}`} className="mt-1 font-mono text-sm font-semibold text-slate-800">{identifier.identifier_value}</p>)}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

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

          {receipt.status === "draft" && (
            <section className="flex flex-col gap-4 rounded-xl border border-amber-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold text-slate-900">
                  Konfirmasi Penerimaan
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Konfirmasi akan memperbarui saldo dan nilai stok.
                </p>
              </div>

              <form action={confirmGoodsReceiptAction}>
                <input
                  type="hidden"
                  name="goods_receipt_id"
                  value={receipt.id}
                />
                <input
                  type="hidden"
                  name="purchase_order_id"
                  value={receipt.purchase_order_id}
                />
                <button
                  type="submit"
                  className="hexa-master-product-primary-action w-full rounded-lg border border-[#071D36] bg-[#071D36] px-6 py-3 text-sm font-semibold sm:w-auto"
                >
                  Konfirmasi Penerimaan
                </button>
              </form>
            </section>
          )}

        </div>
      </main>
    </div>
  );
}
