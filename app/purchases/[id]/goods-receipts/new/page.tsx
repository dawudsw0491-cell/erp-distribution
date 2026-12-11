
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";

import { getAuthorizationContext } from "@/lib/auth/authorization";
import ErpSidebar from "@/components/layout/erp-sidebar";
import ProductBackButton from "@/app/products/product-back-button";

import GoodsReceiptForm, {
  type GoodsReceiptFormItem,
} from "../goods-receipt-form";

export const instant = false;

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
};

function goodsReceiptError(code?: string) {
  const messages: Record<string, string> = {
    serialized_identity_incomplete: "Jumlah unit dan identitas IMEI/Serial wajib lengkap sesuai kuantitas penerimaan.",
    invalid_imei: "IMEI harus valid, 15 digit, dan lolos pemeriksaan checksum.",
    duplicate_unit_identifier: "IMEI atau Nomor Seri tercatat lebih dari sekali pada penerimaan ini.",
    invalid_item_data: "Item penerimaan tidak valid atau tidak sesuai Pesanan Pembelian.",
    save_failed: "Penerimaan Barang gagal disimpan. Periksa data dan hak akses.",
  };
  return code ? messages[code] ?? "Data Penerimaan Barang tidak valid." : null;
}

const purchaseOrderStatusLabels: Record<string, string> = {
  draft: "Draf",
  submitted: "Diajukan",
  approved: "Disetujui",
  rejected: "Ditolak",
  partially_received: "Diterima Sebagian",
  received: "Selesai Diterima",
  cancelled: "Dibatalkan",
};

type PurchaseOrderRow = {
  id: string;
  po_number: string;
  supplier_id: string;
  warehouse_id: string;
  status: string;
};

type PurchaseOrderItemRow = {
  id: string;
  product_id: string;
  product_variant_id: string | null;
  quantity: number;
  received_quantity: number;
  unit_cost: number;
  discount_amount: number;
  tax_amount: number;
};

type ProductRow = {
  id: string;
  sku: string;
  product_name: string;
  tracking_type: string;
  model_id: string | null;
};

type ProductVariantRow = {
  id: string;
  variant_sku: string;
  variant_name: string;
};
type ProductModelRow = { id: string; model_name: string };
type VariantAttributeRow = {
  product_variant_id: string;
  product_attributes: { attribute_name: string } | null;
  product_attribute_values: { value_name: string } | null;
};

type PemasokRow = {
  id: string;
  supplier_code: string;
  supplier_name: string;
};

type GudangRow = {
  id: string;
  warehouse_code: string;
  warehouse_name: string;
};

type GoodsReceiptDraftItem = {
  purchase_order_item_id: string;
  quantity_received: number;
};

export default async function NewGoodsReceiptPage({
  params,
  searchParams,
}: PageProps) {
  await connection();

  const { id } = await params;
  const query = await searchParams;

  const { supabase } =
    await getAuthorizationContext("purchasing.view");

  // Pesanan Pembelian
  const { data: poData, error: poError } = await supabase
    .from("purchase_orders")
    .select("id, po_number, supplier_id, warehouse_id, status")
    .eq("id", id)
    .maybeSingle();

  if (poError) {
    throw new Error(
      `Gagal mengambil Pesanan Pembelian: ${poError.message}`
    );
  }

  if (!poData) {
    notFound();
  }

  const purchaseOrder = poData as PurchaseOrderRow;

  if (
    !["approved", "partially_received"].includes(
      purchaseOrder.status
    )
  ) {
    redirect(`/purchases/${id}`);
  }

  // Pemasok dan gudang
  const [
    { data: pemasokData, error: pemasokError },
    { data: gudangData, error: gudangError },
  ] = await Promise.all([
    supabase
      .from("suppliers")
      .select("id, supplier_code, supplier_name")
      .eq("id", purchaseOrder.supplier_id)
      .maybeSingle(),

    supabase
      .from("warehouses")
      .select("id, warehouse_code, warehouse_name")
      .eq("id", purchaseOrder.warehouse_id)
      .maybeSingle(),
  ]);

  if (pemasokError) {
    throw new Error(
      `Gagal mengambil pemasok: ${pemasokError.message}`
    );
  }

  if (gudangError) {
    throw new Error(
      `Gagal mengambil gudang: ${gudangError.message}`
    );
  }

  const pemasok = pemasokData as PemasokRow | null;
  const gudang = gudangData as GudangRow | null;

  // Item Pesanan Pembelian
  const { data: itemData, error: itemError } = await supabase
    .from("purchase_order_items")
    .select(
      "id, product_id, product_variant_id, quantity, received_quantity, unit_cost, discount_amount, tax_amount"
    )
    .eq("purchase_order_id", id)
    .order("created_at", { ascending: true });

  if (itemError) {
    throw new Error(
      `Gagal mengambil item PO: ${itemError.message}`
    );
  }

  const poItems = (itemData ?? []) as PurchaseOrderItemRow[];

  // Draft Penerimaan Barang aktif untuk PO ini
  const { data: drafReceiptData, error: drafReceiptError } =
    await supabase
      .from("goods_receipts")
      .select("id")
      .eq("purchase_order_id", id)
      .eq("status", "draft");

  if (drafReceiptError) {
    throw new Error(
      `Gagal mengambil draf Penerimaan Barang: ${drafReceiptError.message}`
    );
  }

  const drafReceiptIds = (drafReceiptData ?? []).map(
    (receipt: { id: string }) => receipt.id
  );

  let drafItems: GoodsReceiptDraftItem[] = [];

  if (drafReceiptIds.length > 0) {
    const { data, error } = await supabase
      .from("goods_receipt_items")
      .select("purchase_order_item_id, quantity_received")
      .in("goods_receipt_id", drafReceiptIds);

    if (error) {
      throw new Error(
        `Gagal mengambil item draf Penerimaan Barang: ${error.message}`
      );
    }

    drafItems = (data ?? []) as GoodsReceiptDraftItem[];
  }

  // Akumulasi kuantitas yang sudah ada di draf GR
  const drafQuantityMap = new Map<string, number>();

  for (const drafItem of drafItems) {
    const previous =
      drafQuantityMap.get(drafItem.purchase_order_item_id) ?? 0;

    drafQuantityMap.set(
      drafItem.purchase_order_item_id,
      previous + Number(drafItem.quantity_received)
    );
  }

  // Ambil produk langsung dari Master Produk
  const productIds = [
    ...new Set(poItems.map((item) => item.product_id)),
  ];

  let products: ProductRow[] = [];

  if (productIds.length > 0) {
    const { data, error } = await supabase
      .from("products")
      .select("id, sku, product_name, tracking_type, model_id")
      .in("id", productIds);

    if (error) {
      throw new Error(
        `Gagal mengambil master produk: ${error.message}`
      );
    }

    products = (data ?? []) as ProductRow[];
  }

  const productMap = new Map<string, ProductRow>(
    products.map((product) => [product.id, product])
  );

  const variantIds = [...new Set(
    poItems.map((item) => item.product_variant_id)
      .filter((value): value is string => Boolean(value))
  )];
  const modelIds = [...new Set(
    products.map((product) => product.model_id)
      .filter((value): value is string => Boolean(value))
  )];

  const [variantResult, modelResult] = await Promise.all([
    variantIds.length
      ? supabase.from("product_variants")
          .select("id, variant_sku, variant_name").in("id", variantIds)
      : Promise.resolve({ data: [], error: null }),
    modelIds.length
      ? supabase.from("product_models")
          .select("id, model_name").in("id", modelIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (variantResult.error) {
    throw new Error(`Gagal mengambil detail varian produk: ${variantResult.error.message}`);
  }
  if (modelResult.error) {
    throw new Error(`Gagal mengambil model produk: ${modelResult.error.message}`);
  }

  const variantMap = new Map<string, ProductVariantRow>(
    ((variantResult.data ?? []) as ProductVariantRow[]).map((variant) => [variant.id, variant])
  );
  const modelMap = new Map<string, ProductModelRow>(
    ((modelResult.data ?? []) as ProductModelRow[]).map((model) => [model.id, model])
  );

  let variantAttributes: VariantAttributeRow[] = [];
  if (variantIds.length > 0) {
    const { data, error } = await supabase
      .from("product_variant_attribute_values")
      .select("product_variant_id, product_attributes!fk_variant_attribute_values_attribute(attribute_name), product_attribute_values!fk_variant_attribute_values_value(value_name)")
      .in("product_variant_id", variantIds);
    if (error) {
      throw new Error(`Gagal mengambil atribut varian: ${error.message}`);
    }
    variantAttributes = (data ?? []) as unknown as VariantAttributeRow[];
  }

  const variantAttributesMap = new Map<string, { name: string; value: string }[]>();
  for (const row of variantAttributes) {
    const name = row.product_attributes?.attribute_name;
    const value = row.product_attribute_values?.value_name;
    if (!name || !value) continue;
    const current = variantAttributesMap.get(row.product_variant_id) ?? [];
    current.push({ name, value });
    variantAttributesMap.set(row.product_variant_id, current);
  }

  // Bentuk data untuk komponen Penerimaan Barang Form
  const receiptItems: GoodsReceiptFormItem[] = poItems
    .map((item) => {
      const product = productMap.get(item.product_id) ?? null;

      const orderedQuantity = Number(item.quantity);
      const receivedQuantity = Number(item.received_quantity);
      const drafQuantity =
        drafQuantityMap.get(item.id) ?? 0;

      const remainingQuantity = Math.max(
        0,
        orderedQuantity - receivedQuantity - drafQuantity
      );

      const trackingType: GoodsReceiptFormItem["tracking_type"] =
        product?.tracking_type === "imei"
          ? "imei"
          : product?.tracking_type === "serial"
            ? "serial"
            : "quantity";

      return {
        id: item.id,
        product_name: product?.product_name ?? "Produk tidak dikenal",
        product_sku: product?.sku ?? "-",
        product_model: product?.model_id
          ? modelMap.get(product.model_id)?.model_name
          : undefined,
        variant_sku: item.product_variant_id
          ? variantMap.get(item.product_variant_id)?.variant_sku
          : undefined,
        variant_name: item.product_variant_id
          ? variantMap.get(item.product_variant_id)?.variant_name
          : undefined,
        variant_attributes: item.product_variant_id
          ? variantAttributesMap.get(item.product_variant_id) ?? []
          : [],
        tracking_type: trackingType,
        ordered_quantity: orderedQuantity,
        received_quantity: receivedQuantity,
        draf_quantity: drafQuantity,
        remaining_quantity: remainingQuantity,
        unit_cost: Number(item.unit_cost),
        discount_amount: Number(item.discount_amount),
        tax_amount: Number(item.tax_amount),
      };
    })
    .filter((item) => item.remaining_quantity > 0);

  if (receiptItems.length === 0) {
    redirect(`/purchases/${id}`);
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="flex min-h-screen bg-slate-50">
      <ErpSidebar />

      <main className="hexa-purchases-theme min-w-0 flex-1 space-y-6 p-6">
        <div>
          <div className="hexa-submodule-title-row">
            <ProductBackButton href={`/purchases/${id}`} label="Kembali ke Pesanan Pembelian" variant="purchase" />
            <h1 className="hexa-primary-title hexa-page-title text-2xl font-bold text-slate-900">
              Buat Penerimaan Barang
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Catat barang yang benar-benar diterima dari pemasok.
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500">
            Pesanan: {purchaseOrder.po_number}
          </p>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 font-semibold text-slate-900">
            Informasi Pesanan
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Nomor Pesanan</p>
              <p className="mt-1 font-medium">
                {purchaseOrder.po_number}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Pemasok</p>
              <p className="mt-1 font-medium">
                {pemasok?.supplier_name ?? "-"}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Gudang</p>
              <p className="mt-1 font-medium">
                {gudang?.warehouse_name ?? "-"}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Status Pesanan</p>
              <p className="mt-1 font-medium capitalize">
                {purchaseOrderStatusLabels[purchaseOrder.status] ?? "Tidak diketahui"}
              </p>
            </div>
          </div>
        </section>

        {goodsReceiptError(query.error) && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
            {goodsReceiptError(query.error)}
          </div>
        )}

        <GoodsReceiptForm
          purchaseOrderId={purchaseOrder.id}
          receiptItems={receiptItems}
          receiptDate={today}
        />
      </main>
    </div>
  );
}
