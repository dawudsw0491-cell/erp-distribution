"use client";

import { useCallback, useEffect, useState } from "react";
import {
  createSupplierBankAccountAction,
  deleteSupplierBankAccountAction,
  getSupplierBankAccountsAction,
  updateSupplierBankAccountAction,
  setPrimarySupplierBankAccountAction,
} from "../bank-actions";

type BankAccount = {
  id: string;
  supplier_id: string;
  bank_name: string;
  bank_branch: string | null;
  account_name: string;
  account_number: string;
  currency_code: string;
  is_primary: boolean;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type Props = {
  supplierId: string;
};

type FormState = {
  bankName: string;
  bankBranch: string;
  accountName: string;
  accountNumber: string;
  currencyCode: string;
  isActive: boolean;
  notes: string;
};

const emptyForm: FormState = {
  bankName: "",
  bankBranch: "",
  accountName: "",
  accountNumber: "",
  currencyCode: "IDR",
  isActive: true,
  notes: "",
};

// Disamakan dengan SupplierForm
const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400";

const labelClass =
  "mb-1.5 block text-sm font-medium text-slate-700";

// Disamakan dengan tombol utama SupplierForm
const primaryButtonClass =
  "hexa-supplier-primary-action hexa-supplier-header-action inline-flex items-center justify-center gap-2 rounded-lg border px-5 py-2.5 text-sm font-semibold transition duration-150 active:scale-[0.97] disabled:cursor-not-allowed";

export default function BankAccountManager({ supplierId }: Props) {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await getSupplierBankAccountsAction(supplierId);

      if (!result.success) {
        setError(result.message);
        setAccounts([]);
        return;
      }

      setAccounts((result.data ?? []) as BankAccount[]);
    } catch {
      setError("Terjadi kesalahan saat mengambil rekening bank.");
    } finally {
      setLoading(false);
    }
  }, [supplierId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAccounts();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadAccounts]);

  function updateField<K extends keyof FormState>(
    field: K,
    value: FormState[K]
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function openCreateForm() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setError("");
    setShowForm(true);
  }

  function openEditForm(account: BankAccount) {
    setEditingId(account.id);
    setForm({
      bankName: account.bank_name,
      bankBranch: account.bank_branch ?? "",
      accountName: account.account_name,
      accountNumber: account.account_number,
      currencyCode: account.currency_code,
      isActive: account.is_active,
      notes: account.notes ?? "",
    });
    setMessage("");
    setError("");
    setShowForm(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      if (editingId) {
        const result = await updateSupplierBankAccountAction(editingId, {
          supplierId,
          bankName: form.bankName,
          bankBranch: form.bankBranch,
          accountName: form.accountName,
          accountNumber: form.accountNumber,
          currencyCode: form.currencyCode,
          isActive: form.isActive,
          notes: form.notes,
        });

        if (!result.success) {
          setError(result.message);
          return;
        }

        setMessage(result.message);
      } else {
        const result = await createSupplierBankAccountAction({
          supplierId,
          bankName: form.bankName,
          bankBranch: form.bankBranch,
          accountName: form.accountName,
          accountNumber: form.accountNumber,
          currencyCode: form.currencyCode,
          notes: form.notes,
        });

        if (!result.success) {
          setError(result.message);
          return;
        }

        setMessage(result.message);
      }

      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);
      await loadAccounts();
    } catch {
      setError("Terjadi kesalahan saat menyimpan rekening bank.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSetPrimary(accountId: string) {
    if (saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await setPrimarySupplierBankAccountAction(supplierId, accountId);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setMessage(result.message);
      await loadAccounts();
    } catch {
      setError("Gagal mengubah rekening utama supplier.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(account: BankAccount) {
    if (saving) return;

    const confirmed = window.confirm(
      `Hapus rekening ${account.bank_name} atas nama ${account.account_name}?`
    );
    if (!confirmed) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const result = await deleteSupplierBankAccountAction(supplierId, account.id);
      if (!result.success) {
        setError(result.message);
        return;
      }

      setMessage(result.message);
      await loadAccounts();
    } catch {
      setError("Gagal menghapus rekening bank supplier.");
    } finally {
      setSaving(false);
    }
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  }

  return (
    <div className="space-y-5">
      {/* Notifikasi */}
      {message && (
        <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <span className="text-lg">✓</span>
          <p>{message}</p>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span className="text-lg">!</span>
          <p>{error}</p>
        </div>
      )}

      {/* Header */}
      <div className="supplier-inner-glass flex flex-col justify-between gap-4 rounded-xl border p-5 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-base font-semibold text-slate-800">
            Data Rekening Bank
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Kelola rekening bank untuk transaksi pembayaran supplier.
          </p>
          <p className="mt-2 text-xs font-medium text-slate-500">
            Total rekening: {accounts.length}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          disabled={loading || saving}
          className={`${primaryButtonClass} hexa-supplier-header-action hexa-supplier-detail-compact-action shrink-0`}
        >
          <span className="hexa-supplier-action-icon text-base font-bold text-white">+</span>
          <span>Tambah Rekening</span>
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="supplier-inner-glass space-y-6 rounded-xl border p-5 md:p-6"
        >
          <section className="space-y-4">
            <h2 className="border-b border-slate-200 pb-2 text-base font-semibold text-slate-800">
              {editingId ? "Edit Rekening Bank" : "Tambah Rekening Bank"}
            </h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className={labelClass}>
                  Nama Bank <span className="text-red-600">*</span>
                </label>
                <input
                  required
                  maxLength={100}
                  value={form.bankName}
                  onChange={(e) => updateField("bankName", e.target.value)}
                  className={inputClass}
                  placeholder="Contoh: BCA"
                />
              </div>

              <div>
                <label className={labelClass}>Cabang Bank</label>
                <input
                  maxLength={100}
                  value={form.bankBranch}
                  onChange={(e) => updateField("bankBranch", e.target.value)}
                  className={inputClass}
                  placeholder="Nama cabang"
                />
              </div>

              <div>
                <label className={labelClass}>
                  Nama Pemilik Rekening <span className="text-red-600">*</span>
                </label>
                <input
                  required
                  maxLength={255}
                  value={form.accountName}
                  onChange={(e) => updateField("accountName", e.target.value)}
                  className={inputClass}
                  placeholder="Nama sesuai buku rekening"
                />
              </div>

              <div>
                <label className={labelClass}>
                  Nomor Rekening <span className="text-red-600">*</span>
                </label>
                <input
                  required
                  maxLength={100}
                  value={form.accountNumber}
                  onChange={(e) =>
                    updateField("accountNumber", e.target.value)
                  }
                  className={`${inputClass} font-mono tracking-wide`}
                  placeholder="Masukkan nomor rekening"
                />
              </div>

              <div>
                <label className={labelClass}>
                  Mata Uang <span className="text-red-600">*</span>
                </label>
                <input
                  required
                  minLength={3}
                  maxLength={3}
                  pattern="[A-Z]{3}"
                  value={form.currencyCode}
                  onChange={(e) =>
                    updateField("currencyCode", e.target.value.toUpperCase())
                  }
                  className={inputClass}
                  placeholder="IDR"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Gunakan kode ISO mata uang, misalnya IDR, USD, atau SGD.
                </p>
              </div>

              {editingId && (
                <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <input
                    id="bank-active"
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) =>
                      updateField("isActive", e.target.checked)
                    }
                    className="h-4 w-4 shrink-0 rounded border-slate-400 text-blue-700 focus:ring-blue-500"
                  />
                  <label
                    htmlFor="bank-active"
                    className="ml-3 text-sm font-medium text-slate-700"
                  >
                    Rekening aktif
                  </label>
                </div>
              )}
            </div>
          </section><section className="space-y-2">
            <label className={labelClass}>Catatan</label>
            <textarea
              rows={3}
              maxLength={1000}
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              className={inputClass}
              placeholder="Catatan tambahan (opsional)"
            />
          </section>

          <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={closeForm}
              className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Batal
            </button>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan Perubahan"
                  : "Simpan Rekening"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="py-6 text-center text-sm text-slate-500">Memuat rekening bank...</p>
      ) : accounts.length === 0 ? (
        <div className="supplier-inner-glass rounded-xl border px-5 py-8 text-center">
          <p className="text-sm text-slate-500">Belum ada rekening bank supplier.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {accounts.map((account) => (
            <article key={account.id} className="supplier-bank-account-card flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-semibold text-slate-900">{account.bank_name}</h4>
                  {account.is_primary && <span className="supplier-primary-address-badge px-2 py-1 text-xs font-bold">Rekening Utama</span>}
                  <span className={account.is_active ? "supplier-status-complete px-2 py-1 text-xs font-bold" : "supplier-status-neutral px-2 py-1 text-xs font-bold"}>
                    {account.is_active ? "Aktif" : "Nonaktif"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{account.account_name}</p>
                <p className="mt-1 font-mono text-sm tracking-wide text-slate-700">{account.account_number}</p>
                <p className="mt-1 text-xs text-slate-500">{[account.bank_branch, account.currency_code].filter(Boolean).join(" · ")}</p>
                {account.notes && <p className="mt-2 text-xs text-slate-500">{account.notes}</p>}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {!account.is_primary && account.is_active && (
                  <button type="button" disabled={saving} onClick={() => handleSetPrimary(account.id)} className="rounded-lg border border-[#A8DCC5] bg-[#E8F7F0] px-3 py-2 text-xs font-bold text-[#17643A] hover:bg-[#DDF2E8] disabled:opacity-50">Jadikan Utama</button>
                )}
                <button type="button" disabled={saving} onClick={() => openEditForm(account)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Edit</button>
                <button type="button" disabled={saving} onClick={() => handleDelete(account)} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50">Hapus</button>
              </div>
            </article>
          ))}
        </div>
      )}

      {saving && (
        <p className="text-right text-xs font-medium text-slate-500">
          Memproses perubahan rekening...
        </p>
      )}
    </div>
  );
}