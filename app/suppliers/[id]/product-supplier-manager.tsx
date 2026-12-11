
"use client";

import { useCallback, useEffect, useState } from "react";

import {
  createSupplierProductAction,
  deleteSupplierProductAction,
  getSupplierProductsAction,
  searchAvailableProductsAction,
  updateSupplierProductAction,
  type AvailableProduct,
} from "../product-actions";

type Props = {
  supplierId: string;
  currencyCode: string;
  canCreate: boolean;
  canUpdate: boolean;
};

type ProductInfo = {
  id: string;
  sku: string;
  barcode: string | null;
  product_name: string;
  product_type: string;
  tracking_type: string;
  unit: string;
  is_active: boolean;
};

type SupplierProduct = {
  id: string;
  supplier_id: string;
  product_id: string;
  product_variant_id: string | null;
  supplier_product_code: string | null;
  purchase_price: number | string | null;
  minimum_order_quantity: number;
  is_preferred: boolean;
  is_active: boolean;
  notes: string | null;
  products: ProductInfo | null;
  product_variant: { id: string; variant_sku: string; variant_name: string; barcode: string | null } | null;
};

type FormState = {
  supplierProductCode: string;
  purchasePrice: string;
  minimumOrderQuantity: string;
  notes: string;
};

const INITIAL_FORM: FormState = {
  supplierProductCode: "",
  purchasePrice: "",
  minimumOrderQuantity: "1",
  notes: "",
};

const INPUT_CLASS =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 caret-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600";

function formatCurrency(value: number | null, currency: string) {
  if (value === null) return "-";

  try {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 0,
    }).format(value);
  }
}

export default function ProductSupplierManager({
  supplierId,
  currencyCode,
  canCreate,
  canUpdate,
}: Props) {
  const [relations, setRelations] = useState<SupplierProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierProduct | null>(null);

  const [searchKeyword, setSearchKeyword] = useState("");
  const [searchResults, setSearchResults] = useState<AvailableProduct[]>([]);
  const [selectedProduct, setSelectedProduct] =
    useState<AvailableProduct | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const shouldSearchProducts =
    formOpen && !selectedProduct && searchKeyword.trim().length >= 2;

  const loadRelations = useCallback(async () => {
    setLoading(true);

    try {
      const result = await getSupplierProductsAction(supplierId);

      if (!result.success) {
        setErrorMessage(result.message);
        setRelations([]);
      } else {
        setErrorMessage("");
        setRelations((result.data ?? []) as SupplierProduct[]);
      }
    } catch {
      setErrorMessage("Gagal memuat daftar pasokan pemasok.");
      setRelations([]);
    } finally {
      setLoading(false);
    }
  }, [supplierId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadRelations();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadRelations]);

  useEffect(() => {
    if (!shouldSearchProducts) return;

    let cancelled = false;

    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError("");

      try {
        const result = await searchAvailableProductsAction(searchKeyword);

        if (cancelled) return;

        if (!result.success) {
          setSearchResults([]);
          setSearchError(result.message);
        } else {
          setSearchResults(
            (result.data ?? []) as AvailableProduct[]
          );
        }
      } catch {
        if (!cancelled) {
          setSearchResults([]);
          setSearchError("Gagal mencari produk. Silakan coba kembali.");
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [shouldSearchProducts, searchKeyword]);

  function openCreateForm() {
    setEditing(null);
    setSelectedProduct(null);
    setSearchKeyword("");
    setSearchResults([]);
    setSearchError("");
    setForm(INITIAL_FORM);
    setMessage("");
    setErrorMessage("");
    setFormOpen(true);
  }

  function openEditForm(item: SupplierProduct) {
    setEditing(item);
    setSelectedProduct(item.product_variant ? {
      id: item.product_variant.id, product_id: item.product_id,
      variant_sku: item.product_variant.variant_sku, variant_name: item.product_variant.variant_name,
      sku: item.products?.sku ?? "", barcode: item.product_variant.barcode ?? item.products?.barcode ?? null,
      product_name: item.products?.product_name ?? "", product_type: item.products?.product_type ?? "goods",
      tracking_type: item.products?.tracking_type ?? "quantity", unit: item.products?.unit ?? "Unit",
      is_active: item.products?.is_active ?? true,
    } : null);
    setSearchKeyword("");
    setSearchResults([]);
    setSearchError("");

    setForm({
      supplierProductCode: item.supplier_product_code ?? "",
      purchasePrice:
        item.purchase_price === null
          ? ""
          : String(item.purchase_price),
      minimumOrderQuantity: String(item.minimum_order_quantity),
      notes: item.notes ?? "",
    });

    setMessage("");
    setErrorMessage("");
    setFormOpen(true);
  }

  function closeForm() {
    if (saving) return;

    setFormOpen(false);
    setEditing(null);
    setSelectedProduct(null);
    setSearchKeyword("");
    setSearchResults([]);
    setSearchError("");
    setForm(INITIAL_FORM);
  }

  function updateForm<K extends keyof FormState>(
    key: K,
    value: FormState[K]
  ) {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function selectProduct(product: AvailableProduct) {
    const alreadyLinked = relations.some(
      (item) => item.id !== editing?.id && item.product_variant_id === product.id
    );

    if (alreadyLinked) {
      setErrorMessage("SKU ini sudah terhubung dengan pemasok.");
      return;
    }

    setSelectedProduct(product);
    setSearchKeyword("");
    setSearchResults([]);
    setSearchError("");
    setErrorMessage("");
  }

  async function handleSave() {
    setMessage("");
    setErrorMessage("");

    if (!selectedProduct) {
      setErrorMessage("Pilih SKU terlebih dahulu.");
      return;
    }

    const minimumOrderQuantity = Number(
      form.minimumOrderQuantity
    );

    const purchasePrice =
      form.purchasePrice.trim() === ""
        ? null
        : Number(form.purchasePrice);

    if (
      !Number.isFinite(minimumOrderQuantity) ||
      minimumOrderQuantity <= 0
    ) {
      setErrorMessage("Minimal Pembelian harus lebih besar dari 0.");
      return;
    }
if (
      purchasePrice !== null &&
      (!Number.isFinite(purchasePrice) || purchasePrice < 0)
    ) {
      setErrorMessage("Harga beli tidak boleh negatif.");
      return;
    }

    setSaving(true);

    try {
      const result = editing
        ? await updateSupplierProductAction({
            relationId: editing.id,
            supplierId,
            productVariantId: selectedProduct!.id,
            supplierProductCode: form.supplierProductCode,
            purchasePrice,
            minimumOrderQuantity,
            isPreferred: editing?.is_preferred ?? false,
            isActive: editing?.is_active ?? true,
            notes: form.notes,
          })
        : await createSupplierProductAction({
            supplierId,
            productVariantId: selectedProduct!.id,
            supplierProductCode: form.supplierProductCode,
            purchasePrice,
            minimumOrderQuantity,
            isPreferred: false,
            isActive: true,
            notes: form.notes,
          });

      if (!result.success) {
        setErrorMessage(result.message);
        return;
      }

      setMessage(result.message);
      setFormOpen(false);
      setEditing(null);
      setSelectedProduct(null);
      setSearchKeyword("");
      setSearchResults([]);
      setSearchError("");
      setForm(INITIAL_FORM);

      await loadRelations();
    } catch {
      setErrorMessage("Terjadi kesalahan saat menyimpan relasi produk.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: SupplierProduct) {
    const confirmed = window.confirm(
      `Hapus SKU ${item.product_variant?.variant_sku ?? "belum dipetakan"} dari pemasok ini?`
    );

    if (!confirmed) return;

    setSaving(true);
    setMessage("");
    setErrorMessage("");

    try {
      const result = await deleteSupplierProductAction({
        relationId: item.id,
        supplierId,
      });

      if (!result.success) {
        setErrorMessage(result.message);
        return;
      }

      setMessage(result.message);
      await loadRelations();
    } catch {
      setErrorMessage("Terjadi kesalahan saat menghapus relasi produk.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {message && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          {message}
        </div>
      )}

      {errorMessage && !formOpen && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">
            Daftar SKU yang dapat dipasok oleh pemasok ini.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreateForm}
            className="hexa-supplier-primary-action hexa-supplier-header-action inline-flex items-center justify-center gap-2 rounded-lg border px-5 py-2.5 text-sm font-semibold transition duration-150 active:scale-[0.97]"
          >
            <span className="hexa-supplier-action-icon text-lg leading-none text-white">+</span>
            Tambah SKU
          </button>
        )}
      </div>

      {loading ? (
        <div className="py-8 text-center text-sm text-slate-500">
          Memuat daftar pasokan pemasok...
        </div>
      ) : errorMessage && !relations.length ? (
        <p className="text-sm text-red-600">{errorMessage}</p>
      ) : relations.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 px-4 py-3 text-center text-sm text-slate-500">
          Belum ada relasi SKU dengan pemasok ini.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-[#EAF2FA] text-[#173B5E]">
              <tr>
                <th className="px-3 py-2 text-center align-middle">SKU</th>
                <th className="px-3 py-2 text-center align-middle">Nama Produk</th>
                <th className="px-3 py-2 text-center align-middle">Harga Beli</th>
                <th className="px-3 py-2 text-center align-middle">Minimal Pembelian</th>
                <th className="px-3 py-2 text-center align-middle">Status</th>
                {canUpdate && (
                  <th className="px-3 py-2 text-center align-middle">Tindakan</th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {relations.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-medium text-slate-700 text-center align-middle">
                    {item.product_variant?.variant_sku ?? "Belum dipetakan"}
                  </td>

                  <td className="px-3 py-2 text-center align-middle">
                    <div className="font-medium text-slate-900">{item.products?.product_name ?? "-"}</div>
                    {item.product_variant?.variant_name && <div className="mt-1 text-xs text-slate-600">{item.product_variant.variant_name}</div>}
                    <div className="mt-1 text-xs text-slate-500">
                      {item.supplier_product_code ||
                        "Tanpa kode pemasok"}
                    </div>
                  </td>

                  <td className="px-3 py-2 whitespace-nowrap text-center align-middle">
                    {formatCurrency(
                      item.purchase_price === null
                        ? null
                        : Number(item.purchase_price),
                      currencyCode
                    )}
                  </td>

                  <td className="px-3 py-2 text-center align-middle">
                    {item.minimum_order_quantity}
                  </td>

                  <td className="px-3 py-2 text-center align-middle">

                  </td>

                  <td className="px-3 py-2 text-center align-middle">
                    <div className="flex flex-col items-start gap-1">
                      <span
                        className={!item.product_variant_id ? "supplier-status-neutral px-2 py-1 text-xs font-bold" : item.is_active ? "supplier-status-complete px-2 py-1 text-xs font-bold" : "supplier-status-neutral px-2 py-1 text-xs font-bold"}
                      >
                        {!item.product_variant_id ? "Perlu Dipetakan" : item.is_active ? "Aktif" : "Nonaktif"}
                      </span>

                    </div>
                  </td>

                  {canUpdate && (
                    <td className="px-3 py-2 text-center align-middle">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditForm(item)}
                          disabled={saving}
                          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          disabled={saving}
                          className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void handleSave();
          }}
          className="supplier-inner-glass space-y-6 rounded-xl border p-5 md:p-6"
        >
          <section className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#0756A5]">Pengaturan Pemasok</p>
                <h2 className="mt-1 text-base font-semibold text-slate-800">
                  {editing ? "Edit Daftar Pasokan" : "Tambah SKU"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editing ? "Perbarui informasi pasokan SKU dari pemasok ini." : "Pilih SKU dan lengkapi informasi pasokannya."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
            </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">Pilih SKU</label>
                {selectedProduct ? (
                  <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 p-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{selectedProduct.variant_sku} · {selectedProduct.product_name}</p>
                      <p className="mt-1 text-xs text-slate-600">{selectedProduct.variant_name}{selectedProduct.barcode ? ` · ${selectedProduct.barcode}` : ""}</p>
                    </div>
                    <button type="button" onClick={() => setSelectedProduct(null)} className="text-xs font-semibold text-blue-700 hover:underline">Ganti</button>
                  </div>
                ) : (
                  <>
                    <input type="text" value={searchKeyword} onChange={(event) => setSearchKeyword(event.target.value)} placeholder="Cari SKU, nama produk, varian, atau barcode..." className={INPUT_CLASS} />
                    {shouldSearchProducts && searching && <p className="mt-2 text-xs text-slate-500">Mencari SKU...</p>}
                    {shouldSearchProducts && searchError && <p role="alert" className="mt-2 text-xs text-red-600">{searchError}</p>}
                    {!searching && !searchError && searchKeyword.trim().length >= 2 && searchResults.length === 0 && <p className="mt-2 text-xs text-slate-500">SKU aktif tidak ditemukan.</p>}
                    {shouldSearchProducts && searchResults.length > 0 && (
                      <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-slate-200">
                        {searchResults.map((product) => (
                          <button key={product.id} type="button" onClick={() => selectProduct(product)} className="block w-full border-b border-slate-100 px-3 py-3 text-left last:border-0 hover:bg-blue-50">
                            <span className="block text-sm font-semibold text-slate-900">{product.variant_sku} · {product.product_name}</span>
                            <span className="mt-1 block text-xs text-slate-500">{product.variant_name}{product.barcode ? ` · ${product.barcode}` : ""}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
                {editing && !editing.product_variant_id && <p className="mt-2 text-xs text-amber-700">Data pasokan lama belum memiliki SKU varian. Pilih SKU yang benar untuk memetakannya.</p>}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Kode Produk Pemasok
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={form.supplierProductCode}
                  onChange={(event) =>
                    updateForm("supplierProductCode", event.target.value)
                  }
                  className={INPUT_CLASS}
                  placeholder="Opsional"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Harga Beli ({currencyCode})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={form.purchasePrice}
                  onChange={(event) =>
                    updateForm("purchasePrice", event.target.value)
                  }
                  className={INPUT_CLASS}
                  placeholder="Kosongkan jika belum ditentukan"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Minimal Pembelian
                  </label>
                  <input
                    type="number"
                    min="0.000001"
                    step="any"
                    value={form.minimumOrderQuantity}
                    onChange={(event) =>
                      updateForm(
                        "minimumOrderQuantity",
                        event.target.value
                      )
                    }
                    className={INPUT_CLASS}
                  />
                </div>

                </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Catatan
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={form.notes}
                  onChange={(event) =>
                    updateForm("notes", event.target.value)
                  }
                  className={INPUT_CLASS}
                  placeholder="Catatan tambahan..."
                />
              </div>



              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >
                  {errorMessage}
                </div>
              )}
          </section>
          <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeForm}
              disabled={saving}
              className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || (!editing && !selectedProduct)}
              className="hexa-supplier-primary-action rounded-lg border px-5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Tambah SKU"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
