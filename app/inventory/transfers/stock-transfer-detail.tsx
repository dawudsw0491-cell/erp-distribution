"use client";

import { useState } from "react";
import {
  cancelInventoryTransferAction,
  processInventoryTransferAction,
} from "@/app/inventory/transfers/actions";

type Props = {
  transfer: {
    id: string;
    reference: string;
    productName: string;
    sku: string;
    sourceWarehouse: string;
    destinationWarehouse: string;
    quantity: number;
    inventoryStatus: string;
    status: string;
    createdAt: string;
    notes: string | null;
    identity: string[];
    consistent: boolean;
  };
};

const statusLabels: Record<string, string> = {
  available: "Available",
  reserved: "Reserved",
  quarantine: "Quarantine",
  damaged: "Damaged",
  repair: "Repair",
};

export default function StockTransferDetail({ transfer }: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hexa-stock-transfer-detail-action inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-md border border-[#397FC1] bg-white px-3 py-2 text-xs font-semibold text-[#2466A5] transition-colors hover:bg-[#EAF2FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#397FC1] focus-visible:ring-offset-2"
      >
        Detail
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="stock-transfer-detail-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl"
          >
            <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 id="stock-transfer-detail-title" className="text-base font-bold text-slate-900">
                  Detail Stock Transfer
                </h2>
                <p className="mt-1 font-mono text-xs text-slate-500">{transfer.reference}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup detail"
                className="cursor-pointer rounded-md px-2 py-1 text-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                ×
              </button>
            </header>

            <div className="space-y-4 p-5">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><dt className="text-xs text-slate-500">Produk</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{transfer.productName}</dd></div>
                <div><dt className="text-xs text-slate-500">SKU / Varian</dt><dd className="mt-1 text-sm text-slate-800">{transfer.sku}</dd></div>
                <div><dt className="text-xs text-slate-500">Gudang Asal</dt><dd className="mt-1 text-sm text-slate-800">{transfer.sourceWarehouse}</dd></div>
                <div><dt className="text-xs text-slate-500">Gudang Tujuan</dt><dd className="mt-1 text-sm text-slate-800">{transfer.destinationWarehouse}</dd></div>
                <div><dt className="text-xs text-slate-500">Quantity</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{transfer.quantity}</dd></div>
                <div><dt className="text-xs text-slate-500">Status Persediaan</dt><dd className="mt-1 text-sm text-slate-800">{statusLabels[transfer.inventoryStatus] ?? transfer.inventoryStatus}</dd></div>
                <div><dt className="text-xs text-slate-500">Status Transfer</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{transfer.status === "posted" ? "Selesai" : transfer.status === "cancelled" ? "Dibatalkan" : "Draft"}</dd></div>
                <div><dt className="text-xs text-slate-500">Tanggal Dibuat</dt><dd className="mt-1 text-sm text-slate-800">{new Date(transfer.createdAt).toLocaleString("id-ID")}</dd></div>
              </dl>

              <div className="rounded-lg border border-slate-200 p-3">
                <h3 className="text-sm font-semibold text-slate-800">Identitas IMEI / Serial</h3>
                {transfer.identity.length ? (
                  <ul className="mt-2 space-y-2">
                    {transfer.identity.map((value) => (
                      <li key={value} className="break-all font-mono text-xs text-slate-700">{value}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">Tidak ada identitas unit individual pada transfer ini.</p>
                )}
              </div>

              <div>
                <p className="text-xs text-slate-500">Catatan transfer</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{transfer.notes || "Tidak ada catatan."}</p>
              </div>

              {!transfer.consistent && (
                <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  Pasangan movement tidak konsisten. Proses transfer dinonaktifkan sampai data diperiksa.
                </p>
              )}

              {transfer.status === "draft" && transfer.consistent && (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <p className="text-xs text-slate-600">
                    Draft belum mengurangi stok. Jika jumlah yang akan dipindahkan berubah, batalkan draft unit yang tidak jadi dipindahkan. Unit yang dibatalkan tetap berada di gudang asal.
                  </p>
                  <form action={processInventoryTransferAction}>
                    <input type="hidden" name="movement_group_id" value={transfer.id} />
                    <button
                      type="submit"
                      className="inline-flex w-full cursor-pointer items-center justify-center rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                    >
                      Proses Transfer Ini
                    </button>
                  </form>

                  <form action={cancelInventoryTransferAction} className="space-y-2 rounded-lg border border-red-200 bg-red-50/50 p-3">
                    <input type="hidden" name="movement_group_id" value={transfer.id} />
                    <label htmlFor={`cancel-reason-${transfer.id}`} className="block text-xs font-semibold text-slate-700">
                      Alasan pembatalan (wajib)
                    </label>
                    <textarea
                      id={`cancel-reason-${transfer.id}`}
                      name="reason"
                      required
                      minLength={3}
                      maxLength={1000}
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      rows={2}
                      placeholder="Contoh: Unit tidak jadi dikirim; jumlah aktual berubah."
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={reason.trim().length < 3}
                      className="inline-flex w-full cursor-pointer items-center justify-center rounded-lg border border-red-300 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Batalkan Draft Ini
                    </button>
                  </form>
                </div>
              )}

              {transfer.status === "posted" && (
                <p className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                  Transfer sudah diposting. Pembatalan draft tidak tersedia untuk transaksi yang sudah selesai.
                </p>
              )}

              {transfer.status === "cancelled" && (
                <p className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                  Draft ini sudah dibatalkan. Stok tidak pernah dikurangi karena pembatalan dilakukan sebelum posting.
                </p>
              )}
            </div>

            <footer className="flex justify-end border-t border-slate-200 px-5 py-3">
              <button type="button" onClick={() => setOpen(false)} className="cursor-pointer rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                Tutup
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
