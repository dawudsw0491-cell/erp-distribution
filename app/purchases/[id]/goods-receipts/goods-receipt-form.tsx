
"use client";

import { useMemo, useState } from "react";
import { createGoodsReceiptAction } from "../../actions";
import UniversalScanner from "@/components/scanner/universal-scanner";

type PelacakanType = "quantity" | "imei" | "serial";

type ReceiptIdentifier = {
  identifier_type: "IMEI_1" | "SERIAL_NUMBER";
  identifier_value: string;
};

type ReceiptUnit = { imei1: string; serialNumber: string; };

export type GoodsReceiptFormItem = {
  id: string;
  product_name: string;
  product_sku: string;
  product_model?: string;
  variant_sku?: string;
  variant_name?: string;
  variant_attributes?: { name: string; value: string }[];
  tracking_type: PelacakanType;
  ordered_quantity: number;
  received_quantity: number;
  draft_quantity: number;
  remaining_quantity: number;
};

type ItemState = { quantity: string; units: ReceiptUnit[]; };

type Props = {
  purchaseOrderId: string;
  receiptItems: GoodsReceiptFormItem[];
  receiptDate: string;
};

function emptyUnit(): ReceiptUnit {
  return { imei1: "", serialNumber: "" };
}

function createInitialState(
  items: GoodsReceiptFormItem[]
): ItemState[] {
  return items.map((item) => ({
    quantity:
      item.tracking_type === "quantity"
        ? String(item.remaining_quantity)
        : String(Math.floor(item.remaining_quantity)),
    units:
      item.tracking_type === "quantity"
        ? []
        : Array.from(
            {
              length: Math.min(
                Math.floor(item.remaining_quantity),
                100
              ),
            },
            () => emptyUnit()
          ),
  }));
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 3,
  }).format(value || 0);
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

export default function GoodsReceiptForm({
  purchaseOrderId,
  receiptItems,
  receiptDate,
}: Props) {
  const [date, setDate] = useState(receiptDate);
  const [notes, setCatatan] = useState("");
  const [items, setItems] = useState<ItemState[]>(() =>
    createInitialState(receiptItems)
  );
  const [clientError, setClientError] = useState("");

  const payload = useMemo(() => {
    return receiptItems
      .map((item, index) => {
        const state = items[index];

        const units =
          item.tracking_type === "quantity"
            ? []
            : state.units
                .filter((unit) =>
                  item.tracking_type === "imei"
                    ? Boolean(unit.imei1.trim())
                    : Boolean(unit.serialNumber.trim())
                )
                .map((unit) => {
                  const identifiers: ReceiptIdentifier[] = [];

                  if (item.tracking_type === "imei") {
                    identifiers.push({
                      identifier_type: "IMEI_1",
                      identifier_value: unit.imei1.trim(),
                    });

                  }

                  if (item.tracking_type === "serial") {
                    identifiers.push({
                      identifier_type: "SERIAL_NUMBER",
                      identifier_value: unit.serialNumber.trim(),
                    });
                  }

                  const unitCode =
                    item.tracking_type === "imei"
                      ? unit.imei1.trim()
                      : unit.serialNumber.trim();

                  return { unit_code: unitCode, identifiers };
                });

        return {
          purchase_order_item_id: item.id,
          quantity_received: Number(state.quantity),
          inventory_status: "available",
          notes: "",
          units,
        };
      })
      .filter((item) => item.quantity_received > 0);
  }, [items, receiptItems]);

  function updateItem(
    index: number,
    changes: Partial<ItemState>
  ) {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, ...changes }
          : item
      )
    );
  }

  function updateQuantity(index: number, value: string) {
    const item = receiptItems[index];
    const current = items[index];

    if (!item || !current) return;

    const numericValue = Number(value);

    if (
      value !== "" &&
      (!Number.isFinite(numericValue) || numericValue < 0)
    ) {
      return;
    }

    if (numericValue > item.remaining_quantity) {
      setClientError(
        `Kuantitas penerimaan ${item.product_name} melebihi sisa PO.`
      );
      return;
    }

    if (item.tracking_type !== "quantity") {
      if (!/^\d*$/.test(value)) return;

      const count = value === "" ? 0 : Number(value);

      if (count > 100) {
        setClientError(
          "Maksimal 100 unit per item dalam satu penerimaan."
        );
        return;
      }

      const units = [...current.units];

      while (units.length < count) {
        units.push(emptyUnit());
      }

      while (units.length > count) {
        units.pop();
      }

      updateItem(index, { quantity: value, units });
    } else {
      updateItem(index, { quantity: value });
    }

    setClientError("");
  }

  function updateUnit(
    itemIndex: number,
    unitIndex: number,
    changes: Partial<ReceiptUnit>
  ) {
    setItems((current) =>
      current.map((item, index) => {
        if (index !== itemIndex) return item;

        return {
          ...item,
          units: item.units.map((unit, index2) =>
            index2 === unitIndex
              ? { ...unit, ...changes }
              : unit
          ),
        };
      })
    );
    setClientError("");
  }

  function validate(): string | null {
    if (!date) {
      return "Tanggal penerimaan wajib diisi.";
    }

    if (notes.length > 2000) {
      return "Catatan maksimal 2.000 karakter.";
    }

    let selectedItems = 0;

    for (let index = 0; index < receiptItems.length; index++) {
      const product = receiptItems[index];
      const state = items[index];
      const quantity = Number(state.quantity);

      if (!Number.isFinite(quantity) || quantity < 0) {
        return `Kuantitas ${product.product_name} tidak valid.`;
      }

      if (quantity > product.remaining_quantity) {
        return `Kuantitas ${product.product_name} melebihi sisa PO.`;
      }

      if (
        product.tracking_type !== "quantity" &&
        !Number.isInteger(quantity)
      ) {
        return `Kuantitas produk serial ${product.product_name} harus bilangan bulat.`;
      }

      if (quantity === 0) continue;

      selectedItems++;

      if (product.tracking_type === "quantity") continue;

      if (
        state.units.length !== quantity
      ) {
        return `Jumlah identitas unit ${product.product_name} harus sama dengan kuantitas penerimaan.`;
      }

      const seenIdentifiers = new Set<string>();

      for (
        let unitIndex = 0;
        unitIndex < state.units.length;
        unitIndex++
      ) {
        const unit = state.units[unitIndex];

        if (product.tracking_type === "imei") {
          if (!unit.imei1.trim()) {
            return `IMEI unit ${unitIndex + 1} pada ${product.product_name} wajib diisi.`;
          }

          if (!isValidImei(unit.imei1.trim())) {
            return `IMEI unit ${unitIndex + 1} pada ${product.product_name} harus 15 digit dan valid.`;
          }
        }

        if (
          product.tracking_type === "serial" &&
          !unit.serialNumber.trim()
        ) {
          return `Nomor Seri unit ${unitIndex + 1} pada ${product.product_name} wajib diisi.`;
        }

        const unitCode =
          product.tracking_type === "imei"
            ? unit.imei1.trim()
            : unit.serialNumber.trim();

        const normalizedCode = unitCode.toUpperCase();

        if (seenIdentifiers.has(normalizedCode)) {
          return `Kode Unit duplikat pada ${product.product_name}.`;
        }

        seenIdentifiers.add(normalizedCode);
      }
    }

    if (selectedItems === 0) {
      return "Masukkan kuantitas penerimaan minimal pada satu item.";
    }

    return null;
  }

  function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    const validationError = validate();

    if (validationError) {
      event.preventDefault();
      setClientError(validationError);
      return;
    }

    setClientError("");
  }

  return (
    <form
      action={createGoodsReceiptAction}
      onSubmit={handleSubmit}
      className="hexa-goods-receipt-form flex flex-col gap-5"
    >
      <input
        type="hidden"
        name="purchase_order_id"
        value={purchaseOrderId}
      />

      <input
        type="hidden"
        name="items"
        value={JSON.stringify(payload)}
      />

      <section className="hexa-goods-receipt-info-card rounded-xl border border-slate-200 bg-white p-5" style={{ color: "#071D36", WebkitTextFillColor: "#071D36" }}>
        <h2 className="mb-4 font-semibold text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36" }}>
          Informasi Penerimaan
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="receipt_date"
              className="mb-1 block text-sm font-medium text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36" }}
            >
              Tanggal Penerimaan
            </label>

            <input
              id="receipt_date"
              name="receipt_date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36" }}
            />
          </div>

          <div>
            <label
              htmlFor="receipt_notes"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Notes
            </label>

            <input
              id="receipt_notes"
              name="notes"
              type="text"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={2000}
              placeholder="Catatan penerimaan barang"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      {clientError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {clientError}
        </div>
      )}

      {receiptItems.map((product, index) => {
        const state = items[index];
        const quantity = Number(state.quantity) || 0;

        return (
          <section
            key={product.id}
            className="hexa-goods-receipt-sku-card relative w-full space-y-4 rounded-2xl p-6 text-[#071D36]"
          >
            <div className="flex flex-wrap items-start justify-between gap-3" style={{ color: "#071D36", WebkitTextFillColor: "#071D36", visibility: "visible", opacity: 1 }}>
              <div className="min-w-0 flex-1" style={{ color: "#071D36", WebkitTextFillColor: "#071D36", visibility: "visible", opacity: 1, display: "block" }}>
                <h3 className="font-semibold !text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36", fontSize: "14px", lineHeight: "20px", display: "block" }}>
                  {product.product_name}
                </h3>

                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs !text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36", fontSize: "12px", lineHeight: "18px" }}>
                  <span>SKU: {product.variant_sku || product.product_sku}</span>
                  {product.product_model && <span>Model: {product.product_model}</span>}
                </div>

                {product.variant_attributes && product.variant_attributes.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5" style={{ color: "#071D36", WebkitTextFillColor: "#071D36" }}>
                    {product.variant_attributes.map((attribute) => (
                      <span
                        key={attribute.name}
                        className="rounded-md border px-2 py-1 text-xs font-semibold !text-[#071D36]" style={{ background: "linear-gradient(135deg, rgba(91, 166, 214, .34) 0%, rgba(38, 112, 168, .22) 100%)", borderColor: "rgba(66, 137, 190, .52)", color: "#071D36", WebkitTextFillColor: "#071D36", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)" }}
                      >
                        {attribute.value}
                      </span>
                    ))}
                  </div>
                ) : product.variant_name ? (
                  <p className="mt-2 text-sm font-medium !text-[#071D36]">
                    {product.variant_name}
                  </p>
                ) : null}
              </div>

              <span className="hexa-goods-receipt-tracking-badge rounded-full border px-3 py-1 text-xs font-semibold !text-[#071D36]" style={{ background: "linear-gradient(135deg, rgba(91, 166, 214, .34) 0%, rgba(38, 112, 168, .22) 100%)", borderColor: "rgba(66, 137, 190, .52)", color: "#071D36", WebkitTextFillColor: "#071D36", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)" }}>
                {product.tracking_type === "imei" ? "IMEI" : product.tracking_type === "serial" ? "Nomor Seri" : "Jumlah"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" style={{ color: "#071D36", WebkitTextFillColor: "#071D36", visibility: "visible", opacity: 1 }}>
              <div>
                <p className="text-xs font-medium !text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36", fontSize: "12px", lineHeight: "18px" }}>Dipesan</p>
                <p className="mt-1 font-semibold !text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36", fontSize: "14px", lineHeight: "20px" }}>
                  {formatNumber(product.ordered_quantity)}
                </p>
              </div>

              <div>
                <p className="text-xs font-medium text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36" }}>Diterima</p>
                <p className="mt-1 font-semibold text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36", fontSize: "14px", lineHeight: "20px" }}>
                  {formatNumber(product.received_quantity)}
                </p>
              </div>

              <div>
                <p className="text-xs font-medium text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36" }}>Sudah dalam Draf</p>
                <p className="mt-1 font-semibold text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36", fontSize: "14px", lineHeight: "20px" }}>
                  {formatNumber(product.draft_quantity)}
                </p>
              </div>

              <div>
                <p className="text-xs font-medium text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36" }}>Sisa</p>
                <p className="mt-1 font-semibold text-[#071D36]">
                  {formatNumber(product.remaining_quantity)}
                </p>
              </div>
            </div>

            {product.tracking_type === "quantity" ? (
              <div>
                <label htmlFor={`quantity-${product.id}`} className="mb-1 block text-sm font-medium text-[#071D36]">
                  Jumlah Diterima
                </label>
                <input id={`quantity-${product.id}`} type="number" min="0" max={product.remaining_quantity} step="0.001" value={state.quantity} onChange={(event) => updateQuantity(index, event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            ) : null}

            {product.tracking_type !== "quantity" &&
              quantity > 0 && (
                <div className="space-y-3 border-t border-slate-200 pt-3" style={{ color: "#071D36", WebkitTextFillColor: "#071D36", visibility: "visible", opacity: 1 }}>
                  <div className="flex items-center justify-between" style={{ color: "#071D36", WebkitTextFillColor: "#071D36" }}>
                    <h4 className="text-sm font-semibold !text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36", fontSize: "14px", lineHeight: "20px" }}>
                      Identitas Unit
                    </h4>

                    <span className="text-xs !text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36", fontSize: "12px", lineHeight: "18px" }}>
                      {state.units.length} unit
                    </span>
                  </div>

                  {product.tracking_type === "imei" && (
                    <>
                      <UniversalScanner
                        label="Pindai IMEI"
                        placeholder="Scan IMEI atau masukkan manual"
                        requireConfirmation
                        scanProfile="imei"
                        iconOnlyCameraButton
                        hideHeader
                        onScan={(rawValue) => {
                          const value = rawValue.replace(/\D/g, "");
                          if (!isValidImei(value)) {
                            return "IMEI tidak valid. Pastikan 15 digit dan checksum benar.";
                          }

                          const alreadyRecorded = state.units.some(
                            (unit) => unit.imei1.trim() === value
                          );
                          if (alreadyRecorded) {
                            return "IMEI sudah tercatat pada unit ini.";
                          }

                          const targetIndex = state.units.findIndex(
                            (unit) => !unit.imei1.trim()
                          );
                          if (targetIndex < 0) {
                            return "Semua slot IMEI untuk varian ini sudah terisi.";
                          }

                          updateUnit(index, targetIndex, { imei1: value });
                          setClientError("");
                          return true;
                        }}
                      />
                    </>
                  )}

                  <div className="space-y-2">
                    <p className="text-xs text-[#071D36]" style={{ color: "#071D36", WebkitTextFillColor: "#071D36", fontSize: "12px", lineHeight: "18px" }}>
                      {product.tracking_type === "imei"
                        ? `Terisi ${state.units.filter((unit) => unit.imei1.trim()).length} dari ${state.units.length} unit. Pemindaian mengisi kolom kosong berikutnya.`
                        : `Terisi ${state.units.filter((unit) => unit.serialNumber.trim()).length} dari ${state.units.length} unit.`}
                    </p>
                    {state.units.map((unit, unitIndex) => (
                      product.tracking_type === "imei" && !unit.imei1.trim() ? null : (
                      <div
                        key={`${product.id}-${unitIndex}`}
                        className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[88px_minmax(0,1fr)] sm:items-center"
                      >
                        <p className="text-xs font-semibold text-slate-600">
                          Unit {unitIndex + 1}
                        </p>
                        <div className="min-w-0">
                          {product.tracking_type === "imei" ? (
                            <p className={`break-all text-sm font-medium ${unit.imei1 ? "text-slate-800" : "text-slate-400"}`}>
                              {unit.imei1}
                            </p>
                          ) : (
                            <>
                              <label
                                htmlFor={`identity-${product.id}-${unitIndex}`}
                                className="mb-1 block text-xs font-medium text-slate-600"
                              >
                                Nomor Seri *
                              </label>
                              <input
                                id={`identity-${product.id}-${unitIndex}`}
                                value={unit.serialNumber}
                                maxLength={255}
                                inputMode="text"
                                onChange={(event) =>
                                  updateUnit(index, unitIndex, { serialNumber: event.target.value })
                                }
                                placeholder="Masukkan nomor seri"
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                              />
                            </>
                          )}
                        </div>
                      </div>
                      )
                    ))}
                  </div>
                </div>
              )}
          </section>
        );
      })}

      <div className="flex flex-wrap justify-end gap-3">
        <a
          href={`/purchases/${purchaseOrderId}`}
          className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Batal
        </a>

        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 active:scale-[.97]"
        >
          Simpan Draf Penerimaan Barang
        </button>
      </div>
    </form>
  );
}
