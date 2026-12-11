"use client";

import Link from "next/link";

import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";

import { createPurchaseOrderAction } from "../actions";

type Supplier = {
  id: string;
  supplier_code: string;
  supplier_name: string;
  currency_code: string;
  payment_term_days: number;
};

type Warehouse = {
  id: string;
  warehouse_code: string;
  warehouse_name: string;
};

type ProductVariant = {
  id: string;
  product_id: string;
  variant_sku: string;
  variant_name: string;
  product_name: string;
  tracking_type: string;
};

type PurchaseItem = {
  product_variant_id: string;
  quantity: string;
  unit_cost: string;
  discount_amount: string;
  tax_amount: string;
  notes: string;
};

type SupplierProductTerms = {
  purchasePrice: number;
  minimumOrderQuantity: number;
  leadTimeDays: number;
};

function PurchaseSubmitButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={disabled || pending}
      aria-disabled={disabled || pending}
      className="rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50"
    >
      {pending ? "Menyimpan Purchase Order..." : "Simpan sebagai Draft"}
    </button>
  );
}

type Props = {
  suppliers: Supplier[];
  warehouses: Warehouse[];
  variants: ProductVariant[];
  supplierProductCatalog: Record<string, Record<string, SupplierProductTerms>>;
};

function createEmptyItem(productVariantId: string, unitCost = 0): PurchaseItem {
  return {
    product_variant_id: productVariantId,
    quantity: "1",
    unit_cost: String(unitCost),
    discount_amount: "0",
    tax_amount: "0",
    notes: "",
  };
}

function formatCurrency(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: currency || "IDR",
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString("id-ID")}`;
  }
}

export default function PurchaseOrderForm({
  suppliers,
  warehouses,
  variants,
  supplierProductCatalog,
}: Props) {
  const initialSupplierId = suppliers[0]?.id ?? "";
  const initialCatalog = supplierProductCatalog[initialSupplierId] ?? {};
  const initialVariants = variants.filter((variant) => Boolean(initialCatalog[variant.product_id]));
  const [supplierId, setSupplierId] = useState(initialSupplierId);

  const [orderDate, setOrderDate] = useState(() => {
    const today = new Date();
    return [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0"),
    ].join("-");
  });

  const [items, setItems] = useState<PurchaseItem[]>([
    createEmptyItem(initialVariants[0]?.id ?? "", initialCatalog[initialVariants[0]?.product_id ?? ""]?.purchasePrice ?? 0),
  ]);
  const [shippingCost, setShippingCost] = useState("0");

  const selectedSupplier = suppliers.find(
    (supplier) => supplier.id === supplierId
  );

  const currency = selectedSupplier?.currency_code || "IDR";
  const supplierCatalog = supplierProductCatalog[supplierId] ?? {};
  const availableVariants = variants.filter((variant) => Boolean(supplierCatalog[variant.product_id]));

  const totals = useMemo(() => {
    const subtotal = items.reduce((sum, item) => {
      return (
        sum +
        Number(item.quantity || 0) *
          Number(item.unit_cost || 0)
      );
    }, 0);

    const discount = items.reduce(
      (sum, item) =>
        sum + Number(item.discount_amount || 0),
      0
    );

    const tax = items.reduce(
      (sum, item) =>
        sum + Number(item.tax_amount || 0),
      0
    );

    return {
      subtotal,
      discount,
      tax,
      shipping: Number(shippingCost || 0),
      total: subtotal - discount + tax + Number(shippingCost || 0),
    };
  }, [items, shippingCost]);

  function updateItem(
    index: number,
    field: keyof PurchaseItem,
    value: string
  ) {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [field]: value }
          : item
      )
    );
  }

  function addItem() {
    const firstVariant = availableVariants[0];
    setItems((current) => [
      ...current,
      createEmptyItem(firstVariant?.id ?? "", supplierCatalog[firstVariant?.product_id ?? ""]?.purchasePrice ?? 0),
    ]);
  }

  function removeItem(index: number) {
    setItems((current) =>
      current.filter((_, itemIndex) => itemIndex !== index)
    );
  }

  const hasInvalidItems = items.some((item) => {
    const quantity = Number(item.quantity);
    const unitCost = Number(item.unit_cost);
    const discount = Number(item.discount_amount);
    const tax = Number(item.tax_amount);

    return (
      !item.product_variant_id ||
      !availableVariants.some((variant) => variant.id === item.product_variant_id) ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity < (supplierCatalog[availableVariants.find((variant) => variant.id === item.product_variant_id)?.product_id ?? ""]?.minimumOrderQuantity ?? 1) ||
      !Number.isFinite(unitCost) ||
      unitCost < 0 ||
      !Number.isFinite(discount) ||
      discount < 0 ||
      !Number.isFinite(tax) ||
      tax < 0
    );
  });

  return (
    <form
      action={createPurchaseOrderAction}
      className="space-y-6"
    >
      {/* Informasi PO */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">
          Informasi Purchase Order
        </h2>

        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="supplier_id"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Supplier <span className="text-red-600">*</span>
            </label>

            <select
              id="supplier_id"
              name="supplier_id"
              value={supplierId}
              onChange={(event) => {
                const nextSupplierId = event.target.value;
                setSupplierId(nextSupplierId);
                const nextCatalog = supplierProductCatalog[nextSupplierId] ?? {};
                const nextAvailable = variants.filter((variant) => Boolean(nextCatalog[variant.product_id]));
                setItems((current) => current.map((item) => {
                  const nextVariant = nextAvailable.find((variant) => variant.id === item.product_variant_id) ?? nextAvailable[0];
                  return {
                    ...item,
                    product_variant_id: nextVariant?.id ?? "",
                    unit_cost: String(nextCatalog[nextVariant?.product_id ?? ""]?.purchasePrice ?? 0),
                  };
                }));
              }}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            >
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.supplier_code} - {supplier.supplier_name}
                </option>
              ))}
            </select>

            {selectedSupplier && (
              <p className="mt-1 text-xs text-slate-500">
                Termin pembayaran: {selectedSupplier.payment_term_days} hari
                {" · "}
                Mata uang: {currency}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="warehouse_id"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Warehouse Tujuan <span className="text-red-600">*</span>
            </label>

            <select
              id="warehouse_id"
              name="warehouse_id"
              required
              defaultValue={warehouses[0]?.id ?? ""}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            >
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.warehouse_code} - {warehouse.warehouse_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="order_date"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Tanggal PO <span className="text-red-600">*</span>
            </label>

            <input
              id="order_date"
              name="order_date"
              type="date"
              required
              value={orderDate}
              onChange={(event) =>
                setOrderDate(event.target.value)
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="expected_date"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Estimasi Kedatangan
            </label>

            <input
              id="expected_date"
              name="expected_date"
              type="date"
              min={orderDate || undefined}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="notes"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Catatan
            </label>

            <textarea
              id="notes"
              name="notes"
              rows={3}
              maxLength={2000}
              placeholder="Catatan tambahan untuk Purchase Order..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>
        </div>
      </section>

      {/* Daftar item */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Item Purchase Order
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Pilih SKU Variant dari Product Master.
            </p>
          </div>

          <button
            type="button"
            onClick={addItem}
            disabled={availableVariants.length === 0}
            className="rounded-lg border border-blue-600 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50"
          >
            + Tambah Item
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {items.map((item, index) => {
            const selectedProduct = availableVariants.find(
              (product) => product.id === item.product_variant_id
            );

            const gross =
              Number(item.quantity || 0) *
              Number(item.unit_cost || 0);

            const lineTotal =
              gross -
              Number(item.discount_amount || 0) +
              Number(item.tax_amount || 0);

            return (
              <div
                key={index}
                className="rounded-xl border border-slate-200 p-4"
              >
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-semibold text-slate-800">
                    Item {index + 1}
                  </h3>

                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(index)}
                      className="text-sm font-medium text-red-600 hover:underline active:scale-[.97]"
                    >
                      Hapus
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <label
                      htmlFor={`product-${index}`}
                      className="mb-2 block text-sm font-medium text-slate-700"
                    >
                      Produk <span className="text-red-600">*</span>
                    </label>

                    <select
                      id={`product-${index}`}
                      value={item.product_variant_id}
                      onChange={(event) => {
                        const nextVariant = availableVariants.find((variant) => variant.id === event.target.value);
                        setItems((current) => current.map((currentItem, itemIndex) =>
                          itemIndex === index
                            ? {
                                ...currentItem,
                                product_variant_id: event.target.value,
                                unit_cost: String(supplierCatalog[nextVariant?.product_id ?? ""]?.purchasePrice ?? 0),
                              }
                            : currentItem
                        ));
                      }}
                      required
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    >
                      <option value="">Pilih SKU dari katalog supplier</option>
                      {availableVariants.map((product) => (
                        <option
                          key={product.id}
                          value={product.id}
                        >
                          {product.variant_sku} - {product.product_name} ({product.variant_name})
                        </option>
                      ))}
                    </select>

                    {availableVariants.length === 0 && (
                      <p className="mt-1 text-sm font-medium text-amber-700">
                        Supplier belum memiliki SKU aktif pada katalog supplier. Tambahkan relasi SKU di detail supplier sebelum membuat Purchase Order.
                      </p>
                    )}

                    {selectedProduct && (
                      <p className="mt-1 text-xs text-slate-500">
                        SKU: {selectedProduct.variant_sku}
                        {" · "}
                        Tracking: {selectedProduct.tracking_type}
                        {" · "}
                        Lead time: {supplierCatalog[selectedProduct.product_id]?.leadTimeDays ?? 0} hari
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`quantity-${index}`}
                      className="mb-2 block text-sm font-medium text-slate-700"
                    >
                      Kuantitas
                    </label>

                    <input
                      id={`quantity-${index}`}
                      type="number"
                      min="0.001"
                      step="0.001"
                      required
                      value={item.quantity}
                      onChange={(event) =>
                        updateItem(
                          index,
                          "quantity",
                          event.target.value
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                    {selectedProduct && (
                      <p className="mt-1 text-xs text-slate-500">
                        Minimum order: {supplierCatalog[selectedProduct.product_id]?.minimumOrderQuantity ?? 1}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`unit-cost-${index}`}
                      className="mb-2 block text-sm font-medium text-slate-700"
                    >
                      Harga Beli per Unit ({currency})
                    </label>

                    <input
                      id={`unit-cost-${index}`}
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={item.unit_cost}
                      onChange={(event) =>
                        updateItem(
                          index,
                          "unit_cost",
                          event.target.value
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`discount-${index}`}
                      className="mb-2 block text-sm font-medium text-slate-700"
                    >
                      Diskon Total ({currency})
                    </label>

                    <input
                      id={`discount-${index}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.discount_amount}
                      onChange={(event) =>
                        updateItem(
                          index,
                          "discount_amount",
                          event.target.value
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`tax-${index}`}
                      className="mb-2 block text-sm font-medium text-slate-700"
                    >
                      Pajak Total ({currency})
                    </label>

                    <input
                      id={`tax-${index}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.tax_amount}
                      onChange={(event) =>
                        updateItem(
                          index,
                          "tax_amount",
                          event.target.value
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label
                      htmlFor={`item-notes-${index}`}
                      className="mb-2 block text-sm font-medium text-slate-700"
                    >
                      Catatan Item
                    </label>

                    <input
                      id={`item-notes-${index}`}
                      type="text"
                      maxLength={500}
                      value={item.notes}
                      onChange={(event) =>
                        updateItem(
                          index,
                          "notes",
                          event.target.value
                        )
                      }
                      placeholder="Catatan opsional..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div className="mt-4 flex justify-between border-t border-slate-100 pt-3 text-sm">
                  <span className="text-slate-500">
                    Total item
                  </span>

                  <strong className="text-slate-900">
                    {formatCurrency(lineTotal, currency)}
                  </strong>
                </div>
              </div>
            );
          })}
        </div>

        <input
          type="hidden"
          name="items"
          value={JSON.stringify(items)}
        />
      </section>

      {/* Ringkasan total */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">
          Ringkasan Pembelian
        </h2>

        <div className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-600">Subtotal</span>
            <span>
              {formatCurrency(totals.subtotal, currency)}
            </span>
          </div>

          <div className="flex justify-between">
            <span className="text-slate-600">Total Diskon</span>
            <span className="text-red-600">
              -{formatCurrency(totals.discount, currency)}
            </span>
          </div>

          <div className="flex justify-between">
            <span className="text-slate-600">Total Pajak</span>
            <span>
              {formatCurrency(totals.tax, currency)}
            </span>
          </div>

          <div className="flex justify-between">
            <span className="text-slate-600">Biaya Pengiriman</span>
            <span>
              {formatCurrency(totals.shipping, currency)}
            </span>
          </div>

          <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold">
            <span>Grand Total</span>
            <span className="text-blue-700">
              {formatCurrency(totals.total, currency)}
            </span>
          </div>
        </div>

        <div className="mt-5">
          <label
            htmlFor="shipping_cost"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Biaya Pengiriman ({currency})
          </label>

          <input
            id="shipping_cost"
            name="shipping_cost"
            type="number"
            min="0"
            step="0.01"
            value={shippingCost}
            onChange={(event) => setShippingCost(event.target.value)}
            required
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm md:max-w-sm"
          />

          <p className="mt-2 text-xs text-slate-500">
            Biaya pengiriman langsung diperhitungkan dalam preview Grand Total dan nilai PO saat disimpan.
          </p>
        </div>
      </section>

      {/* Tombol aksi */}
      <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
        <Link
          href="/purchases"
          className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50 active:scale-[.97]"
        >
          Batal
        </Link>

        <PurchaseSubmitButton disabled={items.length === 0 || availableVariants.length === 0 || hasInvalidItems} />
      </div>
    </form>
  );
}
