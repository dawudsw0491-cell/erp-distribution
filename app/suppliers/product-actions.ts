
"use server";

import { revalidatePath } from "next/cache";
import { getAuthorizationContext } from "@/lib/auth/authorization";

export type ProductActionResult = {
  success: boolean;
  message: string;
  data?: unknown;
};

export type AvailableProduct = {
  id: string;
  product_id: string;
  variant_sku: string;
  variant_name: string;
  sku: string;
  barcode: string | null;
  product_name: string;
  product_type: string;
  tracking_type: string;
  unit: string;
  is_active: boolean;
};

export type CreateSupplierProductInput = {
  supplierId: string;
  productVariantId: string;
  supplierProductCode?: string | null;
  purchasePrice: number | null;
  minimumOrderQuantity: number;
  isPreferred: boolean;
  isActive: boolean;
  notes?: string | null;
};

export type UpdateSupplierProductInput = {
  relationId: string;
  supplierId: string;
  productVariantId: string;
  supplierProductCode?: string | null;
  purchasePrice: number | null;
  minimumOrderQuantity: number;
  isPreferred: boolean;
  isActive: boolean;
  notes?: string | null;
};

export type DeleteSupplierProductInput = {
  relationId: string;
  supplierId: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidUUID(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function isValidMappingInput(input: {
  supplierProductCode?: string | null;
  purchasePrice: number | null;
  minimumOrderQuantity: number;
  isPreferred: boolean;
  isActive: boolean;
  notes?: string | null;
}): boolean {
  if (
    typeof input.minimumOrderQuantity !== "number" ||
    !Number.isFinite(input.minimumOrderQuantity) ||
    input.minimumOrderQuantity <= 0
  ) {
    return false;
  }

if (
    input.purchasePrice !== null &&
    (typeof input.purchasePrice !== "number" ||
      !Number.isFinite(input.purchasePrice) ||
      input.purchasePrice < 0)
  ) {
    return false;
  }

  if (
    typeof input.isPreferred !== "boolean" ||
    typeof input.isActive !== "boolean"
  ) {
    return false;
  }

  if (
    input.supplierProductCode != null &&
    (typeof input.supplierProductCode !== "string" ||
      input.supplierProductCode.length > 100)
  ) {
    return false;
  }

  if (
    input.notes != null &&
    (typeof input.notes !== "string" || input.notes.length > 2000)
  ) {
    return false;
  }

  if (input.isPreferred && !input.isActive) {
    return false;
  }

  return true;
}

async function hasMasterViewPermission(
  supabase: Awaited<
    ReturnType<typeof getAuthorizationContext>
  >["supabase"]
): Promise<boolean> {
  const { data, error } = await supabase.rpc("has_permission", {
    required_permission: "master.view",
  });

  return !error && data === true;
}

function revalidateSupplierPages(supplierId: string): void {
  revalidatePath("/suppliers");
  revalidatePath(`/suppliers/${supplierId}`);
}

/**
 * Mencari SKU aktif berdasarkan SKU varian, SKU induk, nama produk, atau barcode.
 */
export async function searchAvailableProductsAction(keyword: string): Promise<ProductActionResult> {
  const auth = await getAuthorizationContext("suppliers.view");
  if (!auth.user || !auth.authorized) return { success: false, message: "Anda tidak memiliki izin mencari SKU pemasok." };
  if (!(await hasMasterViewPermission(auth.supabase))) return { success: false, message: "Anda tidak memiliki izin melihat Master Produk." };
  if (typeof keyword !== "string") return { success: false, message: "Kata pencarian tidak valid." };

  const searchKeyword = keyword.trim().slice(0, 80);
  if (searchKeyword.length < 2) return { success: true, message: "Masukkan minimal 2 karakter.", data: [] };
  const safeKeyword = searchKeyword.replace(/[,%()._*\\]/g, " ").trim();
  if (safeKeyword.length < 2) return { success: true, message: "Kata pencarian tidak valid.", data: [] };

  const pattern = `%${safeKeyword}%`;
  const [productResult, variantResult] = await Promise.all([
    auth.supabase.from("products").select("id").eq("is_active", true).eq("product_type", "goods")
      .or(`sku.ilike.${pattern},product_name.ilike.${pattern},barcode.ilike.${pattern}`).limit(50),
    auth.supabase.from("product_variants").select("id, product_id, variant_sku, variant_name, barcode")
      .eq("is_active", true).or(`variant_sku.ilike.${pattern},variant_name.ilike.${pattern},barcode.ilike.${pattern}`).limit(50),
  ]);

  if (productResult.error || variantResult.error) {
    console.error("Gagal mencari SKU pemasok:", productResult.error || variantResult.error);
    return { success: false, message: "Gagal mencari SKU. Silakan coba kembali." };
  }

  const productIds = (productResult.data ?? []).map((row) => row.id);
  const variantIds = (variantResult.data ?? []).map((row) => row.id);
  const [byProduct, bySku] = await Promise.all([
    productIds.length ? auth.supabase.from("product_variants").select("id, product_id, variant_sku, variant_name, barcode")
      .eq("is_active", true).in("product_id", productIds).limit(100) : Promise.resolve({ data: [], error: null }),
    variantIds.length ? auth.supabase.from("product_variants").select("id, product_id, variant_sku, variant_name, barcode")
      .in("id", variantIds) : Promise.resolve({ data: [], error: null }),
  ]);

  if (byProduct.error || bySku.error) return { success: false, message: "Gagal mengambil daftar SKU." };
  const variantMap = new Map<string, { id: string; product_id: string; variant_sku: string; variant_name: string; barcode: string | null }>();
  for (const variant of [...(byProduct.data ?? []), ...(bySku.data ?? [])]) variantMap.set(variant.id, variant);
  const foundVariants = [...variantMap.values()];
  if (!foundVariants.length) return { success: true, message: "SKU tidak ditemukan.", data: [] };

  const parentIds = [...new Set(foundVariants.map((variant) => variant.product_id))];
  const { data: products, error: productsError } = await auth.supabase.from("products")
    .select("id, sku, barcode, product_name, product_type, tracking_type, unit, is_active")
    .in("id", parentIds).eq("is_active", true).eq("product_type", "goods");
  if (productsError) return { success: false, message: "Gagal mengambil identitas produk." };

  const productMap = new Map((products ?? []).map((product) => [product.id, product]));
  const data = foundVariants.flatMap((variant) => {
    const product = productMap.get(variant.product_id);
    return product ? [{
      id: variant.id, product_id: variant.product_id, variant_sku: variant.variant_sku,
      variant_name: variant.variant_name, sku: product.sku, barcode: variant.barcode ?? product.barcode,
      product_name: product.product_name, product_type: product.product_type,
      tracking_type: product.tracking_type, unit: product.unit, is_active: product.is_active,
    }] : [];
  }).sort((a, b) => a.variant_sku.localeCompare(b.variant_sku)).slice(0, 50);

  return { success: true, message: "Pencarian SKU berhasil.", data };
}

/**
 * Mengambil daftar produk yang sudah terhubung dengan supplier.
 */
export async function getSupplierProductsAction(
  supplierId: string
): Promise<ProductActionResult> {
  if (!isValidUUID(supplierId)) {
    return {
      success: false,
      message: "Identitas pemasok tidak valid.",
    };
  }

  const auth = await getAuthorizationContext("suppliers.view");

  if (!auth.user) {
    return {
      success: false,
      message: "Silakan login kembali.",
    };
  }

  if (!auth.authorized) {
    return {
      success: false,
      message: "Anda tidak memiliki izin melihat data pemasok.",
    };
  }

  if (!(await hasMasterViewPermission(auth.supabase))) {
    return {
      success: false,
      message: "Anda tidak memiliki izin melihat Master Produk.",
    };
  }

  const { data, error } = await auth.supabase
    .from("product_suppliers")
    .select(`
      id,
      supplier_id,
      product_id,
      product_variant_id,
      supplier_product_code,
      purchase_price,
      minimum_order_quantity,
      is_preferred,
      is_active,
      notes,
      created_at,
      updated_at,
      products (
        id,
        sku,
        barcode,
        product_name,
        product_type,
        tracking_type,
        unit,
        is_active
      ),
      product_variant:product_variants!product_suppliers_product_variant_id_fkey (
        id,
        variant_sku,
        variant_name,
        barcode
      )
    `)
    .eq("supplier_id", supplierId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Gagal mengambil pasokan pemasok:", error);

    return {
      success: false,
      message: "Gagal mengambil Daftar Pasokan.",
    };
  }

  const { data: receiptRows, error: receiptError } = await auth.supabase
    .from("goods_receipt_items")
    .select(`
      quantity_received,
      unit_cost,
      line_total,
      goods_receipt:goods_receipts!inner (
        supplier_id,
        status,
        posted_at
      ),
      purchase_order_item:purchase_order_items!inner (
        product_variant_id
      )
    `)
    .eq("goods_receipt.supplier_id", supplierId)
    .eq("goods_receipt.status", "posted");

  if (receiptError) {
    console.error("Gagal mengambil riwayat penerimaan pemasok:", receiptError);
    return {
      success: false,
      message: "Gagal mengambil riwayat pembelian pemasok.",
    };
  }

  type ReceiptRow = {
    quantity_received: number | string | null;
    unit_cost: number | string | null;
    line_total: number | string | null;
    goods_receipt: { supplier_id: string; status: string; posted_at: string | null } | { supplier_id: string; status: string; posted_at: string | null }[];
    purchase_order_item: { product_variant_id: string | null } | { product_variant_id: string | null }[];
  };

  const purchaseTotals = new Map<string, {
    quantity: number;
    value: number;
    latestPrice: number | null;
    latestPostedAt: string | null;
  }>();

  for (const rawRow of (receiptRows ?? []) as ReceiptRow[]) {
    const receipt = Array.isArray(rawRow.goods_receipt) ? rawRow.goods_receipt[0] : rawRow.goods_receipt;
    const poItem = Array.isArray(rawRow.purchase_order_item) ? rawRow.purchase_order_item[0] : rawRow.purchase_order_item;
    const variantId = poItem?.product_variant_id;
    if (!receipt || receipt.status !== "posted" || !variantId) continue;

    const current = purchaseTotals.get(variantId) ?? {
      quantity: 0,
      value: 0,
      latestPrice: null,
      latestPostedAt: null,
    };
    current.quantity += Number(rawRow.quantity_received ?? 0);
    current.value += Number(rawRow.line_total ?? 0);

    const postedAt = receipt.posted_at;
    if (
      postedAt &&
      (!current.latestPostedAt || new Date(postedAt).getTime() > new Date(current.latestPostedAt).getTime())
    ) {
      current.latestPostedAt = postedAt;
      current.latestPrice = rawRow.unit_cost === null ? null : Number(rawRow.unit_cost);
    }
    purchaseTotals.set(variantId, current);
  }

  const enrichedData = (data ?? []).map((item) => {
    const totals = item.product_variant_id
      ? purchaseTotals.get(item.product_variant_id)
      : undefined;
    return {
      ...item,
      purchased_quantity: totals?.quantity ?? 0,
      total_purchase_value: totals?.value ?? 0,
      latest_purchase_price: totals?.latestPrice ?? null,
    };
  });

  return {
    success: true,
    message: "Daftar Pasokan berhasil dimuat.",
    data: enrichedData,
  };
}

/**
 * Membuat relasi produk dengan supplier melalui RPC.
 */
export async function createSupplierProductAction(
  input: CreateSupplierProductInput
): Promise<ProductActionResult> {
  if (
    !input ||
    !isValidUUID(input.supplierId) ||
    !isValidUUID(input.productVariantId)
  ) {
    return {
      success: false,
      message: "Identitas pemasok atau SKU tidak valid.",
    };
  }

  if (!isValidMappingInput(input)) {
    return {
      success: false,
      message: "Data Daftar Pasokan tidak valid.",
    };
  }

  const auth = await getAuthorizationContext("suppliers.create");

  if (!auth.user) {
    return {
      success: false,
      message: "Silakan login kembali.",
    };
  }

  if (!auth.authorized) {
    return {
      success: false,
      message: "Anda tidak memiliki izin menambahkan Daftar Pasokan.",
    };
  }

  if (!(await hasMasterViewPermission(auth.supabase))) {
    return {
      success: false,
      message: "Anda tidak memiliki izin melihat Master Produk.",
    };
  }

  const { data, error } = await auth.supabase.rpc(
    "create_supplier_sku_catalog",
    {
      p_supplier_id: input.supplierId,
      p_product_variant_id: input.productVariantId,
      p_supplier_product_code: input.supplierProductCode?.trim() || null,
      p_purchase_price: input.purchasePrice,
      p_minimum_order_quantity: input.minimumOrderQuantity,
      p_is_preferred: input.isPreferred,
      p_is_active: input.isActive,
      p_notes: input.notes?.trim() || null,
    }
  );

  if (error) {
    console.error("Gagal membuat relasi produk supplier:", error);

    return {
      success: false,
      message:
        "Gagal menambahkan SKU ke Daftar Pasokan. Periksa data dan hak akses Anda.",
    };
  }

  revalidateSupplierPages(input.supplierId);

  return {
    success: true,
    message: "SKU berhasil ditambahkan ke Daftar Pasokan.",
    data,
  };
}

/**
 * Memperbarui relasi produk dengan supplier melalui RPC.
 */
export async function updateSupplierProductAction(
  input: UpdateSupplierProductInput
): Promise<ProductActionResult> {
  if (
    !input ||
    !isValidUUID(input.relationId) ||
    !isValidUUID(input.supplierId) ||
    !isValidUUID(input.productVariantId)
  ) {
    return {
      success: false,
      message: "Identitas relasi atau pemasok tidak valid.",
    };
  }

  if (!isValidMappingInput(input)) {
    return {
      success: false,
      message: "Data perubahan Daftar Pasokan tidak valid.",
    };
  }

  const auth = await getAuthorizationContext("suppliers.update");

  if (!auth.user) {
    return {
      success: false,
      message: "Silakan login kembali.",
    };
  }

  if (!auth.authorized) {
    return {
      success: false,
      message: "Anda tidak memiliki izin mengubah Daftar Pasokan.",
    };
  }

  if (!(await hasMasterViewPermission(auth.supabase))) {
    return {
      success: false,
      message: "Anda tidak memiliki izin melihat Master Produk.",
    };
  }

  const { data, error } = await auth.supabase.rpc(
    "update_supplier_sku_catalog",
    {
      p_relation_id: input.relationId,
      p_supplier_id: input.supplierId,
      p_product_variant_id: input.productVariantId,
      p_supplier_product_code: input.supplierProductCode?.trim() || null,
      p_purchase_price: input.purchasePrice,
      p_minimum_order_quantity: input.minimumOrderQuantity,
      p_is_preferred: input.isPreferred,
      p_is_active: input.isActive,
      p_notes: input.notes?.trim() || null,
    }
  );

  if (error) {
    console.error("Gagal memperbarui relasi produk supplier:", error);

    return {
      success: false,
      message:
        "Gagal memperbarui Daftar Pasokan. Periksa data dan hak akses Anda.",
    };
  }

  revalidateSupplierPages(input.supplierId);

  return {
    success: true,
    message: "Daftar Pasokan berhasil diperbarui.",
    data,
  };
}

/**
 * Menghapus relasi produk dengan supplier melalui RPC.
 */
export async function deleteSupplierProductAction(
  input: DeleteSupplierProductInput
): Promise<ProductActionResult> {
  if (
    !input ||
    !isValidUUID(input.relationId) ||
    !isValidUUID(input.supplierId)
  ) {
    return {
      success: false,
      message: "Identitas relasi atau supplier tidak valid.",
    };
  }

  const auth = await getAuthorizationContext("suppliers.update");

  if (!auth.user) {
    return {
      success: false,
      message: "Silakan login kembali.",
    };
  }

  if (!auth.authorized) {
    return {
      success: false,
      message: "Anda tidak memiliki izin menghapus relasi produk supplier.",
    };
  }

  if (!(await hasMasterViewPermission(auth.supabase))) {
    return {
      success: false,
      message: "Anda tidak memiliki izin melihat Master Produk.",
    };
  }

  const { data, error } = await auth.supabase.rpc(
    "delete_product_supplier",
    {
      p_relation_id: input.relationId,
      p_supplier_id: input.supplierId,
    }
  );

  if (error) {
    console.error("Gagal menghapus relasi produk supplier:", error);

    return {
      success: false,
      message:
        "Gagal menghapus relasi produk supplier. Periksa data dan hak akses Anda.",
    };
  }

  revalidateSupplierPages(input.supplierId);

  return {
    success: true,
    message: "Relasi produk supplier berhasil dihapus.",
    data,
  };
}
