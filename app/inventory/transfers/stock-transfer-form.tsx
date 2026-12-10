"use client";

import { useMemo, useState } from "react";
import { createInventoryTransferAction } from "@/app/inventory/transfers/actions";

type VariantOption = {
  id: string;
  variant_sku: string;
  variant_name: string;
  product_name: string;
  tracking_type: string;
};

type WarehouseOption = {
  id: string;
  warehouse_code: string;
  warehouse_name: string;
};

type UnitOption = {
  id: string;
  product_variant_id: string | null;
  warehouse_id: string | null;
  unit_code: string;
  unit_status: string;
  product_unit_identifiers?: {
    identifier_type: string;
    identifier_value: string;
  }[];
};

const STATUS_LABELS: Record<string, string> = {
  available: "Available",
  reserved: "Reserved",
  damaged: "Damaged",
  repair: "Repair",
  quarantine: "Quarantine",
};

export default function StockTransferForm({
  variants,
  warehouses,
  units,
}: {
  variants: VariantOption[];
  warehouses: WarehouseOption[];
  units: UnitOption[];
}) {
  const [variantId, setVariantId] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [inventoryStatus, setInventoryStatus] = useState("available");
  const [quantity, setQuantity] = useState("1");
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>([]);

  const selectedVariant = variants.find((item) => item.id === variantId);
  const isIdentityTracked =
    selectedVariant?.tracking_type === "imei" ||
    selectedVariant?.tracking_type === "serial";

  const eligibleUnits = useMemo(() => {
    if (!variantId || !sourceId || !isIdentityTracked) return [];
    return units.filter((unit) => {
      if (
        unit.product_variant_id !== variantId ||
        unit.warehouse_id !== sourceId ||
        unit.unit_status !== inventoryStatus
      ) return false;

      const identifiers = unit.product_unit_identifiers ?? [];
      return selectedVariant?.tracking_type === "imei"
        ? identifiers.some((item) => item.identifier_type === "IMEI_1" && item.identifier_value.trim() !== "")
        : identifiers.some((item) => item.identifier_type === "SERIAL_NUMBER" && item.identifier_value.trim() !== "");
    });
  }, [units, variantId, sourceId, inventoryStatus, isIdentityTracked]);

  function changeVariant(value: string) {
    setVariantId(value);
    setSelectedUnitIds([]);
    setQuantity("1");
  }

  function changeSource(value: string) {
    setSourceId(value);
    setSelectedUnitIds([]);
  }

  function toggleUnit(id: string, checked: boolean) {
    setSelectedUnitIds((current) =>
      checked ? [...current, id] : current.filter((item) => item !== id)
    );
  }

  const effectiveQuantity = isIdentityTracked
    ? String(selectedUnitIds.length)
    : quantity;

  return (
    <form
      action={createInventoryTransferAction}
      className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
    >
      <div>
        <label htmlFor="transfer-product" className="mb-2 block text-sm font-medium text-slate-700">
          Produk
        </label>
        <select
          id="transfer-product"
          name="product_variant_id"
          required
          value={variantId}
          onChange={(event) => changeVariant(event.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
        >
          <option value="" disabled>Pilih produk</option>
          {variants.map((item) => (
            <option key={item.id} value={item.id}>
              {item.product_name} · {item.variant_sku} ({item.variant_name}) · {item.tracking_type.toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="transfer-source" className="mb-2 block text-sm font-medium text-slate-700">
          Gudang Asal
        </label>
        <select
          id="transfer-source"
          name="source_warehouse_id"
          required
          value={sourceId}
          onChange={(event) => changeSource(event.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
        >
          <option value="" disabled>Pilih gudang asal</option>
          {warehouses.map((item) => (
            <option key={item.id} value={item.id}>
              {item.warehouse_name} ({item.warehouse_code})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="transfer-destination" className="mb-2 block text-sm font-medium text-slate-700">
          Gudang Tujuan
        </label>
        <select
          id="transfer-destination"
          name="destination_warehouse_id"
          required
          value={destinationId}
          onChange={(event) => setDestinationId(event.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
        >
          <option value="" disabled>Pilih gudang tujuan</option>
          {warehouses.filter((item) => item.id !== sourceId).map((item) => (
            <option key={item.id} value={item.id}>
              {item.warehouse_name} ({item.warehouse_code})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="transfer-status" className="mb-2 block text-sm font-medium text-slate-700">
          Status Persediaan
        </label>
        <select
          id="transfer-status"
          name="inventory_status"
          required
          value={inventoryStatus}
          onChange={(event) => {
            setInventoryStatus(event.target.value);
            setSelectedUnitIds([]);
          }}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
        >
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="transfer-quantity" className="mb-2 block text-sm font-medium text-slate-700">
          Quantity
        </label>
        {isIdentityTracked ? (
          <>
            <input
              id="transfer-quantity"
              value={effectiveQuantity}
              readOnly
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm"
            />
            <input type="hidden" name="quantity" value={effectiveQuantity} />
            <p className="mt-1 text-xs text-slate-500">
              Quantity dihitung otomatis dari jumlah IMEI/Serial yang dicentang.
            </p>
          </>
        ) : (
          <input
            id="transfer-quantity"
            name="quantity"
            type="number"
            min="0.001"
            step="0.001"
            required
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
          />
        )}
      </div>

      <div className="md:col-span-2 xl:col-span-3">
        <div className="mb-2 flex items-center justify-between gap-3">
          <label className="block text-sm font-medium text-slate-700">
            Unit IMEI / Serial
          </label>
          {isIdentityTracked && (
            <span className="text-xs font-semibold text-slate-600">
              {selectedUnitIds.length} dipilih dari {eligibleUnits.length} tersedia
            </span>
          )}
        </div>

        {!selectedVariant ? (
          <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-500">
            Pilih SKU produk terlebih dahulu.
          </p>
        ) : !isIdentityTracked ? (
          <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-500">
            Produk ini menggunakan tracking Quantity. Transfer dilakukan berdasarkan jumlah stok.
          </p>
        ) : !sourceId ? (
          <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-500">
            Pilih gudang asal untuk menampilkan unit milik SKU ini.
          </p>
        ) : eligibleUnits.length === 0 ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Tidak ada unit {selectedVariant.tracking_type === "imei" ? "IMEI" : "Serial"} berstatus {STATUS_LABELS[inventoryStatus]} untuk SKU dan gudang asal ini.
          </p>
        ) : (
          <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200">
            {eligibleUnits.map((unit) => {
              const identifiers = (unit.product_unit_identifiers ?? [])
                .map((item) => item.identifier_value)
                .filter(Boolean);
              const label = identifiers.join(" / ") || unit.unit_code;
              return (
                <label
                  key={unit.id}
                  className="flex cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2.5 text-sm last:border-b-0 hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    name="product_unit_ids"
                    value={unit.id}
                    checked={selectedUnitIds.includes(unit.id)}
                    onChange={(event) => toggleUnit(unit.id, event.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span className="min-w-0 flex-1 break-all font-mono text-slate-800">
                    {label}
                  </span>
                  <span className="text-xs text-emerald-700">
                    {STATUS_LABELS[unit.unit_status] ?? unit.unit_status}
                  </span>
                </label>
              );
            })}
          </div>
        )}
        <p className="mt-1 text-xs text-slate-500">
          Daftar hanya memuat unit pada SKU/varian, gudang asal, dan status persediaan yang dipilih.
        </p>
      </div>

      <div className="md:col-span-2 xl:col-span-3">
        <label htmlFor="transfer-notes" className="mb-2 block text-sm font-medium text-slate-700">
          Catatan
        </label>
        <textarea
          id="transfer-notes"
          name="notes"
          rows={3}
          maxLength={2000}
          placeholder="Keterangan atau alasan transfer..."
          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
        />
      </div>

      <div className="md:col-span-2 xl:col-span-3">
        <button
          type="submit"
          disabled={!variantId || !sourceId || !destinationId || sourceId === destinationId || (isIdentityTracked && selectedUnitIds.length === 0)}
          className="hexa-stock-transfer-primary-action inline-flex min-h-10 items-center justify-center rounded-lg border px-5 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
        >
          Buat Draft Transfer
        </button>
      </div>
    </form>
  );
}
