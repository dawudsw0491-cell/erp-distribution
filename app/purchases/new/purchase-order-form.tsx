"use client";

import Link from "next/link";

import { useEffect, useMemo, useState } from "react";
import { useOutsideDismiss } from "@/hooks/use-outside-dismiss";
import { useFormStatus } from "react-dom";

import { createPurchaseOrderAction, searchSupplierSkusAction } from "../actions";

type Pemasok = {
  id: string;
  supplier_code: string;
  supplier_name: string;
  currency_code: string;
  payment_term_days: number;
};

type Gudang = {
  id: string;
  warehouse_code: string;
  warehouse_name: string;
};

type SupplierSku = {
  id: string;
  product_id: string;
  variant_sku: string;
  variant_name: string;
  product_sku: string;
  barcode: string | null;
  product_name: string;
  tracking_type: string;
  purchasePrice: number | null;
  supplierProductCode: string | null;
  minimumOrderQuantity: number | null;
  leadTimeDays: number | null;
  supplierMappingExists: boolean;
};

type PurchaseItem = {
  product_variant_id: string;
  quantity: string;
  unit_cost: string;
  discount_amount: string;
  tax_amount: string;
  notes: string;
};

function PurchaseSubmitButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={disabled || pending}
      aria-disabled={disabled || pending}
      className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#69A9D0] bg-[#2D78A6] px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#225D84] active:scale-[.97] disabled:cursor-not-allowed disabled:bg-[#2D78A6] disabled:text-white disabled:opacity-70"
      title={disabled ? "Lengkapi pemasok, SKU, jumlah, dan harga beli sebelum menyimpan." : "Simpan Pesanan Pembelian"}
    >
      {pending ? "Menyimpan Pesanan Pembelian..." : "Simpan Pesanan Pembelian"}
    </button>
  );
}

type Props = {
  suppliers: Pemasok[];
  warehouses: Gudang[];
};

function createEmptyItem(): PurchaseItem {
  return {
    product_variant_id: "",
    quantity: "1",
    unit_cost: "",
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

export default function PurchaseOrderForm({ suppliers, warehouses }: Props) {
  const initialPemasokId = suppliers[0]?.id ?? "";
  const [supplierId, setPemasokId] = useState(initialPemasokId);

  const [orderDate, setOrderDate] = useState(() => {
    const today = new Date();
    return [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0"),
    ].join("-");
  });

  const [items, setItems] = useState<PurchaseItem[]>([createEmptyItem()]);
  const [shippingCost, setShippingCost] = useState("0");

  const selectedPemasok = suppliers.find(
    (supplier) => supplier.id === supplierId
  );

  const currency = selectedPemasok?.currency_code || "IDR";
  const [selectedSkus, setSelectedSkus] = useState<Record<string, SupplierSku>>({});
  const [activeItemIndex, setActiveItemIndex] = useState<number | null>(0);
  useOutsideDismiss(activeItemIndex !== null, () => setActiveItemIndex(null));
  const [searchKeyword, setSearchKeyword] = useState("");
  const [searchResults, setSearchResults] = useState<SupplierSku[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  useEffect(() => {
    const keyword = searchKeyword.trim();
    if (!supplierId || activeItemIndex === null || keyword.length < 2) {
      setSearchResults([]);
      setSearching(false);
      setSearchError("");
      return;
    }

    let active = true;
    const timeout = window.setTimeout(async () => {
      setSearching(true);
      try {
        const result = await searchSupplierSkusAction(supplierId, keyword);
        if (!active) return;
        setSearchResults((result.data ?? []) as SupplierSku[]);
        setSearchError(result.success ? "" : result.message);
      } catch (error) {
        if (!active) return;
        console.error("Pencarian SKU pemasok gagal:", error);
        setSearchResults([]);
        setSearchError("Pencarian SKU gagal. Coba kembali.");
      } finally {
        if (active) setSearching(false);
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [supplierId, activeItemIndex, searchKeyword]);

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
    setActiveItemIndex(items.length);
    setItems((current) => [...current, createEmptyItem()]);
    setSearchKeyword("");
    setSearchResults([]);
    setSearchError("");
  }

  function removeItem(index: number) {
    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
    setSelectedSkus((current) => {
      const next = { ...current };
      const removedSku = items[index]?.product_variant_id;
      if (removedSku) delete next[removedSku];
      return next;
    });
    setActiveItemIndex((current) => current === null ? null : current === index ? null : current > index ? current - 1 : current);
    setSearchKeyword("");
    setSearchResults([]);
  }

  function chooseSku(index: number, sku: SupplierSku) {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index
      ? { ...item, product_variant_id: sku.id, unit_cost: sku.purchasePrice === null ? "" : String(sku.purchasePrice) }
      : item));
    setSelectedSkus((current) => ({ ...current, [sku.id]: sku }));
    setActiveItemIndex(null);
    setSearchKeyword("");
    setSearchResults([]);
    setSearchError("");
  }

  function changeSku(index: number) {
    const skuId = items[index]?.product_variant_id;
    setSelectedSkus((current) => {
      const next = { ...current };
      if (skuId) delete next[skuId];
      return next;
    });
    setItems((current) => current.map((item, itemIndex) => itemIndex === index
      ? { ...item, product_variant_id: "", unit_cost: "" }
      : item));
    setActiveItemIndex(index);
    setSearchKeyword("");
    setSearchResults([]);
    setSearchError("");
  }

  function changeSupplier(nextSupplierId: string) {
    setPemasokId(nextSupplierId);
    setItems([createEmptyItem()]);
    setSelectedSkus({});
    setActiveItemIndex(0);
    setSearchKeyword("");
    setSearchResults([]);
    setSearchError("");
  }

  const hasInvalidItems = items.some((item) => {
    const quantity = Number(item.quantity);
    const unitCost = Number(item.unit_cost);
    const discount = Number(item.discount_amount);
    const tax = Number(item.tax_amount);
    const selectedSku = selectedSkus[item.product_variant_id];

    return (
      !item.product_variant_id ||
      !selectedSku ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      (selectedSku !== undefined && (!selectedSku.supplierMappingExists || (selectedSku.minimumOrderQuantity !== null && quantity < selectedSku.minimumOrderQuantity))) ||
      item.unit_cost.trim() === "" ||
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
      className="hexa-purchase-order-form space-y-6"
    >
      {/* Informasi PO */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">
          Informasi Pesanan Pembelian
        </h2>

        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="supplier_id"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Pemasok <span className="text-red-600">*</span>
            </label>

            <select
              id="supplier_id"
              name="supplier_id"
              value={supplierId}
              onChange={(event) => changeSupplier(event.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            >
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.supplier_code} - {supplier.supplier_name}
                </option>
              ))}
            </select>

            {selectedPemasok && (
              <p className="mt-1 text-xs text-slate-500">
                Tempo pembayaran: {selectedPemasok.payment_term_days} hari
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
              Gudang Tujuan <span className="text-red-600">*</span>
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
            <label htmlFor="payment_method" className="mb-2 block text-sm font-medium text-slate-700">
              Jenis Pembelian <span className="text-red-600">*</span>
            </label>
            <select id="payment_method" name="payment_method" defaultValue="credit" required
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm">
              <option value="credit">Kredit / Tempo Supplier</option>
              <option value="cash">Cash / Tunai</option>
            </select>
            <p className="mt-1 text-xs text-slate-500">
              Kredit menggunakan limit supplier. Kewajiban pembayaran baru dihitung dari nilai GR yang sudah diterima.
            </p>
          </div>

          <div>
            <label
              htmlFor="order_date"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Tanggal Pesan <span className="text-red-600">*</span>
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
              placeholder="Catatan tambahan untuk Pesanan Pembelian..."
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
              Daftar Barang
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Cari SKU berdasarkan kode, nama produk, varian, atau barcode.
            </p>
          </div>

          <button
            type="button"
            onClick={addItem}
            className="rounded-lg border border-blue-600 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50"
          >
            + Tambah Barang
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {items.map((item, index) => {
            const selectedProduct = selectedSkus[item.product_variant_id] ?? null;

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
                    Barang {index + 1}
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
                  <div className="md:col-span-2" data-outside-dismiss-root>
                    <label htmlFor={`product-${index}`} className="mb-2 block text-sm font-medium text-slate-700">
                      Pilih SKU <span className="text-red-600">*</span>
                    </label>

                    {selectedProduct ? (
                      <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 p-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{selectedProduct.variant_sku} · {selectedProduct.product_name}</p>
                          <p className="mt-1 text-xs text-slate-600">{selectedProduct.variant_name} · Pelacakan: {selectedProduct.tracking_type === "imei" ? "IMEI" : selectedProduct.tracking_type === "serial" ? "Nomor Seri" : "Jumlah"}</p>
                          {selectedProduct.supplierMappingExists ? (
                            <p className="mt-1 text-xs text-slate-600">MOQ: {selectedProduct.minimumOrderQuantity} · Lead time: {selectedProduct.leadTimeDays} hari{selectedProduct.supplierProductCode ? ` · Kode pemasok: ${selectedProduct.supplierProductCode}` : ""}</p>
                          ) : (
                            <p className="mt-1 text-xs font-medium text-red-700">Relasi SKU pemasok belum tersedia. Lengkapi data pemasok sebelum PO dapat disimpan.</p>
                          )}
                        </div>
                        <button type="button" onClick={() => changeSku(index)} className="text-xs font-semibold text-blue-700 hover:underline">Ganti SKU</button>
                      </div>
                    ) : (
                      <>
                        <input
                          id={`product-${index}`}
                          type="text"
                          value={activeItemIndex === index ? searchKeyword : ""}
                          onFocus={() => {
                            setActiveItemIndex(index);
                            setSearchKeyword("");
                            setSearchResults([]);
                            setSearchError("");
                          }}
                          onChange={(event) => {
                            setActiveItemIndex(index);
                            setSearchKeyword(event.target.value);
                          }}
                          placeholder="Cari SKU, nama produk, varian, atau barcode..."
                          required={!item.product_variant_id}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                        />
                        {activeItemIndex === index && searching && <p className="mt-2 text-xs text-slate-500">Mencari SKU Master Product...</p>}
                        {activeItemIndex === index && searchError && <p role="alert" className="mt-2 text-xs text-red-600">{searchError}</p>}
                        {activeItemIndex === index && !searching && !searchError && searchKeyword.trim().length >= 2 && searchResults.length === 0 && (
                          <p className="mt-2 text-xs text-slate-500">SKU aktif tidak ditemukan pada Master Product.</p>
                        )}
                        {activeItemIndex === index && searchResults.length > 0 && (
                          <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-slate-200">
                            {searchResults
                              .filter((sku) => !items.some((other, otherIndex) => otherIndex !== index && other.product_variant_id === sku.id))
                              .map((sku) => (
                                <button key={sku.id} type="button" onClick={() => chooseSku(index, sku)} className="block w-full border-b border-slate-100 px-3 py-3 text-left last:border-0 hover:bg-blue-50">
                                  <span className="block text-sm font-semibold text-slate-900">{sku.variant_sku} · {sku.product_name}</span>
                                  <span className="mt-1 block text-xs text-slate-500">{sku.variant_name}{sku.product_sku ? ` · SKU induk: ${sku.product_sku}` : ""}{sku.barcode ? ` · Barcode: ${sku.barcode}` : ""}</span>
                                  {!sku.supplierMappingExists && <span className="mt-1 block text-xs font-medium text-red-700">Relasi SKU pemasok belum tersedia · belum dapat dimasukkan ke PO</span>}
                                  {sku.supplierMappingExists && sku.purchasePrice === null && <span className="mt-1 block text-xs text-amber-700">Harga referensi belum tersedia</span>}
                                </button>
                              ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={`quantity-${index}`}
                      className="mb-2 block text-sm font-medium text-slate-700"
                    >
                      Jumlah
                    </label>

                    <input
                      id={`quantity-${index}`}
                      type="number"
                      min={selectedProduct?.minimumOrderQuantity ?? "0.001"}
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
                    {selectedProduct && selectedProduct.purchasePrice === null && (
                      <p className="mt-1 text-xs text-amber-700">Harga referensi belum tersedia. Masukkan harga sesuai kesepakatan dengan pemasok.</p>
                    )}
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
                      Catatan Barang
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
                    Total baris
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
            <span>Total Akhir</span>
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
            Biaya pengiriman langsung dihitung dalam pratinjau Total Akhir dan nilai Pesanan Pembelian saat disimpan.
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

        <PurchaseSubmitButton disabled={items.length === 0 || hasInvalidItems} />
      </div>
    </form>
  );
}
