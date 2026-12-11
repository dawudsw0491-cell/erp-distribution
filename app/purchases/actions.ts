
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getAuthenticatedContext } from "@/lib/auth/authorization";

type PurchaseOrderItemInput = {
  product_variant_id: string;
  quantity: string | number;
  unit_cost: string | number;
  discount_amount?: string | number;
  tax_amount?: string | number;
  notes?: string;
};

type GoodsReceiptIdentifierInput = {
  identifier_type: "IMEI_1" | "IMEI_2" | "SERIAL_NUMBER";
  identifier_value: string;
};

type GoodsReceiptUnitInput = {
  unit_code?: string;
  identifiers: GoodsReceiptIdentifierInput[];
};

type GoodsReceiptItemInput = {
  purchase_order_item_id: string;
  quantity_received: string | number;
  unit_cost: string | number;
  discount_amount?: string | number;
  tax_amount?: string | number;
  inventory_status:
    | "available"
    | "reserved"
    | "quarantine"
    | "damaged"
    | "repair";
  notes?: string;
  units?: GoodsReceiptUnitInput[];
};

function getString(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function isValidUUID(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function isValidAmount(
  value: unknown,
  maxDecimals: number
): boolean {
  if (typeof value !== "string" && typeof value !== "number") {
    return false;
  }

  const text = String(value);

  const pattern =
    maxDecimals === 0
      ? /^\d{1,16}$/
      : new RegExp(
          `^\\d{1,${18 - maxDecimals}}(?:\\.\\d{1,${maxDecimals}})?$`
        );

  if (!pattern.test(text)) {
    return false;
  }

  const number = Number(text);

  return Number.isFinite(number) && number >= 0;
}

function isValidImei(value: string): boolean {
  if (!/^\d{15}$/.test(value)) return false;

  let sum = 0;
  for (let index = 0; index < value.length; index++) {
    let digit = Number(value[index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

/**
 * Create Purchase Order.
 */
export async function createPurchaseOrderAction(
  formData: FormData
): Promise<never> {
  const {
    supabase,
    user,
    profile,
  } = await getAuthenticatedContext();

  if (!user) {
    redirect("/login");
  }

  if (!profile) {
    redirect("/purchases?error=permission_denied");
  }

  const supplierId = getString(formData, "supplier_id");
  const warehouseId = getString(formData, "warehouse_id");
  const orderDate = getString(formData, "order_date");
  const expectedDate = getString(formData, "expected_date");
  const notes = getString(formData, "notes");
  const shippingCost = getString(formData, "shipping_cost");
  const rawItems = getString(formData, "items");

  if (!isValidUUID(supplierId) || !isValidUUID(warehouseId)) {
    redirect("/purchases/new?error=invalid_reference");
  }

  if (!isValidDate(orderDate)) {
    redirect("/purchases/new?error=invalid_order_date");
  }

  if (expectedDate && !isValidDate(expectedDate)) {
    redirect("/purchases/new?error=invalid_expected_date");
  }

  if (expectedDate && expectedDate < orderDate) {
    redirect("/purchases/new?error=invalid_date_range");
  }

  if (!isValidAmount(shippingCost, 2)) {
    redirect("/purchases/new?error=invalid_shipping_cost");
  }

  if (notes.length > 2000) {
    redirect("/purchases/new?error=notes_too_long");
  }

  let parsedItems: unknown;

  try {
    parsedItems = JSON.parse(rawItems);
  } catch {
    redirect("/purchases/new?error=invalid_items");
  }

  if (
    !Array.isArray(parsedItems) ||
    parsedItems.length === 0 ||
    parsedItems.length > 100
  ) {
    redirect("/purchases/new?error=invalid_items");
  }

  const items: PurchaseOrderItemInput[] = [];

  for (const item of parsedItems) {
    if (!isRecord(item)) {
      redirect("/purchases/new?error=invalid_item_data");
    }

    const productVariantId = item.product_variant_id;
    const quantity = item.quantity;
    const unitCost = item.unit_cost;
    const discountAmount = item.discount_amount ?? "0";
    const taxAmount = item.tax_amount ?? "0";

    if (
      typeof productVariantId !== "string" ||
      !isValidUUID(productVariantId) ||
      !isValidAmount(quantity, 3) ||
      !isValidAmount(unitCost, 2) ||
      !isValidAmount(discountAmount, 2) ||
      !isValidAmount(taxAmount, 2)
    ) {
      redirect("/purchases/new?error=invalid_item_data");
    }

    if (Number(quantity) <= 0) {
      redirect("/purchases/new?error=invalid_quantity");
    }

    const itemNotes =
      typeof item.notes === "string"
        ? item.notes.trim()
        : "";

    if (itemNotes.length > 500) {
      redirect("/purchases/new?error=invalid_item_notes");
    }

    items.push({
      product_variant_id: productVariantId,
      quantity: String(quantity),
      unit_cost: String(unitCost),
      discount_amount: String(discountAmount),
      tax_amount: String(taxAmount),
      notes: itemNotes,
    });
  }

  const variantIds = items.map((item) => item.product_variant_id);
  const { data: variantRows, error: variantError } = await supabase
    .from("product_variants")
    .select("id, product_id")
    .in("id", variantIds);

  if (variantError || !variantRows || variantRows.length !== new Set(variantIds).size) {
    redirect("/purchases/new?error=invalid_item_data");
  }

  const productIds = [...new Set(variantRows.map((variant) => variant.product_id))];
  const { data: supplierCatalogRows, error: catalogError } = await supabase
    .from("product_suppliers")
    .select("product_id, minimum_order_quantity, is_active")
    .eq("supplier_id", supplierId)
    .eq("is_active", true)
    .in("product_id", productIds);

  if (catalogError) {
    console.error("Purchase Order supplier catalog validation failed:", catalogError);
    redirect("/purchases/new?error=catalog_validation_failed");
  }

  const catalogByProduct = new Map(
    (supplierCatalogRows ?? []).map((row) => [row.product_id, Number(row.minimum_order_quantity ?? 1)])
  );

  for (const item of items) {
    const variant = variantRows.find((row) => row.id === item.product_variant_id);
    const minimumOrderQuantity = variant ? catalogByProduct.get(variant.product_id) : undefined;

    if (minimumOrderQuantity === undefined) {
      redirect("/purchases/new?error=supplier_sku_not_linked");
    }

    if (Number(item.quantity) < minimumOrderQuantity) {
      redirect("/purchases/new?error=below_supplier_moq");
    }
  }

  const { data, error } = await supabase.rpc(
    "create_purchase_order",
    {
      p_supplier_id: supplierId,
      p_warehouse_id: warehouseId,
      p_order_date: orderDate,
      p_expected_date: expectedDate || null,
      p_notes: notes || null,
      p_items: items,
      p_shipping_cost: shippingCost,
    }
  );

  if (error || !data) {
    console.error("Create Purchase Order failed:", error);
    redirect("/purchases/new?error=save_failed");
  }

  revalidatePath("/purchases");

  redirect(`/purchases/${data}?created=1`);
}

/**
 * Approve Purchase Order.
 */
export async function approvePurchaseOrderAction(
  formData: FormData
): Promise<never> {
  const purchaseOrderId = getString(
    formData,
    "purchase_order_id"
  );

  if (!isValidUUID(purchaseOrderId)) {
    redirect("/purchases?error=invalid_id");
  }

  const {
    supabase,
    user,
    profile,
  } = await getAuthenticatedContext();

  if (!user) {
    redirect("/login");
  }

  if (!profile) {
    redirect("/purchases?error=permission_denied");
  }

  const { data, error } = await supabase.rpc(
    "approve_purchase_order",
    {
      p_purchase_order_id: purchaseOrderId,
    }
  );

  if (error || !data) {
    console.error("Approve Purchase Order failed:", error);

    redirect(`/purchases/${purchaseOrderId}?error=approve_failed`);
  }

  revalidatePath("/purchases");
  revalidatePath(`/purchases/${purchaseOrderId}`);

  redirect(`/purchases/${purchaseOrderId}?approved=1`);
}

/**
 * Reject Purchase Order.
 */
export async function rejectPurchaseOrderAction(
  formData: FormData
): Promise<never> {
  const purchaseOrderId = getString(
    formData,
    "purchase_order_id"
  );

  const rejectionReason = getString(
    formData,
    "rejection_reason"
  );

  if (!isValidUUID(purchaseOrderId)) {
    redirect("/purchases?error=invalid_id");
  }

  if (
    !rejectionReason ||
    rejectionReason.length > 1000
  ) {
    redirect(
      `/purchases/${purchaseOrderId}?error=invalid_rejection_reason`
    );
  }

  const {
    supabase,
    user,
    profile,
  } = await getAuthenticatedContext();

  if (!user) {
    redirect("/login");
  }

  if (!profile) {
    redirect("/purchases?error=permission_denied");
  }

  const { data, error } = await supabase.rpc(
    "reject_purchase_order",
    {
      p_purchase_order_id: purchaseOrderId,
      p_rejection_reason: rejectionReason,
    }
  );

  if (error || !data) {
    console.error("Reject Purchase Order failed:", error);

    redirect(`/purchases/${purchaseOrderId}?error=reject_failed`);
  }

  revalidatePath("/purchases");
  revalidatePath(`/purchases/${purchaseOrderId}`);

  redirect(`/purchases/${purchaseOrderId}?rejected=1`);
}

/**
 * Cancel Purchase Order.
 *
 * Hanya PO approved yang dapat dibatalkan.
 * Pemeriksaan status, Goods Receipt, permission,
 * dan audit trail dilakukan oleh database RPC.
 */
export async function cancelPurchaseOrderAction(
  formData: FormData
): Promise<never> {
  const purchaseOrderId = getString(
    formData,
    "purchase_order_id"
  );

  const cancellationReason = getString(
    formData,
    "cancellation_reason"
  );

  if (!isValidUUID(purchaseOrderId)) {
    redirect("/purchases?error=invalid_id");
  }

  if (
    !cancellationReason ||
    cancellationReason.length > 1000
  ) {
    redirect(
      `/purchases/${purchaseOrderId}?error=invalid_cancellation_reason`
    );
  }

  const {
    supabase,
    user,
    profile,
  } = await getAuthenticatedContext();

  if (!user) {
    redirect("/login");
  }

  if (!profile) {
    redirect(
      `/purchases/${purchaseOrderId}?error=permission_denied`
    );
  }

  const { error } = await supabase.rpc(
    "cancel_purchase_order",
    {
      p_purchase_order_id: purchaseOrderId,
      p_cancellation_reason: cancellationReason,
    }
  );

  if (error) {
    console.error("Cancel Purchase Order failed:", error);

    redirect(
      `/purchases/${purchaseOrderId}?error=cancel_failed`
    );
  }

  revalidatePath("/purchases");
  revalidatePath(`/purchases/${purchaseOrderId}`);

  redirect(
    `/purchases/${purchaseOrderId}?cancelled=1`
  );
}

/**
 * Create Goods Receipt draft.
 *
 * This action does not post inventory movements.
 * Stock changes will happen only through the posting RPC.
 */
export async function createGoodsReceiptAction(
  formData: FormData
): Promise<never> {
  const purchaseOrderId = getString(
    formData,
    "purchase_order_id"
  );

  const receiptDate = getString(
    formData,
    "receipt_date"
  );

  const notes = getString(formData, "notes");
  const rawItems = getString(formData, "items");

  if (!isValidUUID(purchaseOrderId)) {
    redirect("/purchases?error=invalid_id");
  }

  const returnUrl =
    `/purchases/${purchaseOrderId}/goods-receipts/new`;

  if (!isValidDate(receiptDate)) {
    redirect(`${returnUrl}?error=invalid_receipt_date`);
  }

  if (notes.length > 2000) {
    redirect(`${returnUrl}?error=notes_too_long`);
  }

  let parsedItems: unknown;

  try {
    parsedItems = JSON.parse(rawItems);
  } catch {
    redirect(`${returnUrl}?error=invalid_items`);
  }

  if (
    !Array.isArray(parsedItems) ||
    parsedItems.length === 0 ||
    parsedItems.length > 100
  ) {
    redirect(`${returnUrl}?error=invalid_items`);
  }

  const items: GoodsReceiptItemInput[] = [];

  for (const item of parsedItems) {
    if (!isRecord(item)) {
      redirect(`${returnUrl}?error=invalid_item_data`);
    }

    const purchaseOrderItemId = item.purchase_order_item_id;
    const quantity = item.quantity_received;
    const unitCost = item.unit_cost;
    const discountAmount = item.discount_amount ?? "0";
    const taxAmount = item.tax_amount ?? "0";

    if (
      typeof purchaseOrderItemId !== "string" ||
      !isValidUUID(purchaseOrderItemId) ||
      !isValidAmount(quantity, 3) ||
      !isValidAmount(unitCost, 2) ||
      !isValidAmount(discountAmount, 2) ||
      !isValidAmount(taxAmount, 2)
    ) {
      redirect(`${returnUrl}?error=invalid_item_data`);
    }

    if (Number(quantity) <= 0) {
      redirect(`${returnUrl}?error=invalid_quantity`);
    }

    const inventoryStatus = item.inventory_status ?? "available";

    if (
      typeof inventoryStatus !== "string" ||
      ![
        "available",
        "reserved",
        "quarantine",
        "damaged",
        "repair",
      ].includes(inventoryStatus)
    ) {
      redirect(`${returnUrl}?error=invalid_inventory_status`);
    }

    const itemNotes =
      typeof item.notes === "string"
        ? item.notes.trim()
        : "";

    if (itemNotes.length > 500) {
      redirect(`${returnUrl}?error=invalid_item_notes`);
    }

    const unitsInput = item.units ?? [];

    if (
      !Array.isArray(unitsInput) ||
      unitsInput.length > 10000
    ) {
      redirect(`${returnUrl}?error=invalid_units`);
    }

    const units: GoodsReceiptUnitInput[] = [];

    for (const unit of unitsInput) {
      if (!isRecord(unit)) {
        redirect(`${returnUrl}?error=invalid_unit_data`);
      }

      const unitCode =
        typeof unit.unit_code === "string"
          ? unit.unit_code.trim()
          : "";

      if (unitCode.length > 100) {
        redirect(`${returnUrl}?error=invalid_unit_code`);
      }

      const identifiersInput = unit.identifiers ?? [];

      if (
        !Array.isArray(identifiersInput) ||
        identifiersInput.length > 3
      ) {
        redirect(`${returnUrl}?error=invalid_identifiers`);
      }

      const identifiers: GoodsReceiptIdentifierInput[] = [];

      for (const identifier of identifiersInput) {
        if (!isRecord(identifier)) {
          redirect(`${returnUrl}?error=invalid_identifier_data`);
        }

        const identifierType = identifier.identifier_type;
        const identifierValue =
          typeof identifier.identifier_value === "string"
            ? identifier.identifier_value.trim()
            : "";

        if (
          !["IMEI_1", "IMEI_2", "SERIAL_NUMBER"].includes(
            String(identifierType)
          ) ||
          !identifierValue ||
          identifierValue.length > 255
        ) {
          redirect(`${returnUrl}?error=invalid_identifier_data`);
        }

        identifiers.push({
          identifier_type:
            identifierType as GoodsReceiptIdentifierInput["identifier_type"],
          identifier_value: identifierValue,
        });
      }

      units.push({
        ...(unitCode ? { unit_code: unitCode } : {}),
        identifiers,
      });
    }

    items.push({
      purchase_order_item_id: purchaseOrderItemId,
      quantity_received: String(quantity),
      unit_cost: String(unitCost),
      discount_amount: String(discountAmount),
      tax_amount: String(taxAmount),
      inventory_status:
        inventoryStatus as GoodsReceiptItemInput["inventory_status"],
      notes: itemNotes,
      units,
    });
  }

  const {
    supabase,
    user,
    profile,
  } = await getAuthenticatedContext();

  if (!user) {
    redirect("/login");
  }

  if (!profile) {
    redirect(
      `/purchases/${purchaseOrderId}?error=permission_denied`
    );
  }

  const poItemIds = items.map((item) => item.purchase_order_item_id);
  const { data: poItemRows, error: poItemError } = await supabase
    .from("purchase_order_items")
    .select("id, product_variant:product_variants!purchase_order_items_product_variant_id_fkey(product:products(tracking_type))")
    .eq("purchase_order_id", purchaseOrderId)
    .in("id", [...new Set(poItemIds)]);

  if (poItemError || !poItemRows || poItemRows.length !== new Set(poItemIds).size) {
    redirect(`${returnUrl}?error=invalid_item_data`);
  }

  const seenSerializedIdentifiers = new Set<string>();

  for (const item of items) {
    const poItem = poItemRows.find((row) => row.id === item.purchase_order_item_id) as
      | { id: string; product_variant: { product: { tracking_type: string } | null } | null }
      | undefined;
    const trackingType = poItem?.product_variant?.product?.tracking_type;
    const quantity = Number(item.quantity_received);
    const units = item.units ?? [];

    if (trackingType === "imei" || trackingType === "serial") {
      if (!Number.isInteger(quantity) || units.length !== quantity) {
        redirect(`${returnUrl}?error=serialized_identity_incomplete`);
      }

      for (const unit of units) {
        const requiredType = trackingType === "imei" ? "IMEI_1" : "SERIAL_NUMBER";
        const requiredIdentifiers = unit.identifiers.filter((identifier) => identifier.identifier_type === requiredType);

        if (requiredIdentifiers.length !== 1) {
          redirect(`${returnUrl}?error=serialized_identity_incomplete`);
        }

        const identifier = requiredIdentifiers[0]?.identifier_value.trim();
        if (!identifier) {
          redirect(`${returnUrl}?error=serialized_identity_incomplete`);
        }
        if (trackingType === "imei" && !isValidImei(identifier)) {
          redirect(`${returnUrl}?error=invalid_imei`);
        }

        const normalized = identifier.toUpperCase();
        if (seenSerializedIdentifiers.has(normalized)) {
          redirect(`${returnUrl}?error=duplicate_unit_identifier`);
        }
        seenSerializedIdentifiers.add(normalized);
      }
    }
  }

  const { data, error } = await supabase.rpc(
    "create_goods_receipt",
    {
      p_purchase_order_id: purchaseOrderId,
      p_receipt_date: receiptDate,
      p_notes: notes || null,
      p_items: items,
    }
  );

  if (error || !data) {
    console.error("Create Goods Receipt failed:", error);

    redirect(`${returnUrl}?error=save_failed`);
  }

  revalidatePath("/purchases");
  revalidatePath(`/purchases/${purchaseOrderId}`);

  redirect(
    `/purchases/${purchaseOrderId}/goods-receipts/${data}?created=1`
  );
}

/**
 * Post Goods Receipt and update inventory.
 */
export async function confirmGoodsReceiptAction(
  formData: FormData
): Promise<never> {
  const goodsReceiptId = getString(
    formData,
    "goods_receipt_id"
  );

  const purchaseOrderId = getString(
    formData,
    "purchase_order_id"
  );

  if (
    !isValidUUID(goodsReceiptId) ||
    !isValidUUID(purchaseOrderId)
  ) {
    redirect("/purchases?error=invalid_id");
  }

  const {
    supabase,
    user,
    profile,
  } = await getAuthenticatedContext();

  if (!user) {
    redirect("/login");
  }

  const returnUrl = `/purchases/${purchaseOrderId}`;

  if (!profile) {
    redirect(`${returnUrl}?error=permission_denied`);
  }

  const { error } = await supabase.rpc(
    "post_goods_receipt",
    {
      p_goods_receipt_id: goodsReceiptId,
    }
  );

  if (error) {
    console.error("Post Goods Receipt failed:", error);

    redirect(`${returnUrl}?error=post_failed`);
  }

  revalidatePath("/purchases");
  revalidatePath(returnUrl);
  revalidatePath("/inventory/balances");
  revalidatePath("/inventory/movements");
  revalidatePath("/inventory/units");

  redirect(`${returnUrl}?receipt_posted=1`);
}


/**
 * Restore a missing IMEI identity for an already-posted Goods Receipt.
 * This action creates unit identity records and links the existing stock
 * movement; it does not post or increment inventory quantity.
 */
export async function recoverPostedGoodsReceiptImeiAction(
  formData: FormData
): Promise<never> {
  const itemId = getString(formData, "goods_receipt_item_id");
  const purchaseOrderId = getString(formData, "purchase_order_id");
  const receiptId = getString(formData, "goods_receipt_id");
  const imei = getString(formData, "imei_1");

  if (!isValidUUID(itemId) || !isValidUUID(purchaseOrderId) || !isValidUUID(receiptId)) {
    redirect("/purchases?error=invalid_id");
  }

  const returnUrl = `/purchases/${purchaseOrderId}/goods-receipts/${receiptId}`;
  if (!/^\d{15}$/.test(imei)) {
    redirect(`${returnUrl}?error=invalid_imei`);
  }

  const { supabase, user, profile } = await getAuthenticatedContext();
  if (!user) redirect("/login");
  if (!profile) redirect(`${returnUrl}?error=permission_denied`);

  const { error } = await supabase.rpc(
    "recover_posted_goods_receipt_imei",
    {
      p_goods_receipt_item_id: itemId,
      p_imei_1: imei,
    }
  );

  if (error) {
    console.error("Recover posted Goods Receipt IMEI failed:", error);
    redirect(`${returnUrl}?error=imei_recovery_failed`);
  }

  revalidatePath(returnUrl);
  revalidatePath("/inventory/balances");
  revalidatePath("/inventory/movements");
  revalidatePath("/inventory/units");

  redirect(`${returnUrl}?imei_recovered=1`);
}
