"use client";

import { useState } from "react";
import { ArrowRight, CalendarClock, Hash, MapPin, Package, X } from "lucide-react";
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

  const transferStatus =
    transfer.status === "posted" ? "Selesai" :
    transfer.status === "cancelled" ? "Dibatalkan" : "Draft";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hexa-stock-transfer-detail-action inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-[#397FC1] bg-white px-3 py-2 text-xs font-bold text-[#2466A5] shadow-sm transition-colors hover:bg-[#EAF2FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#397FC1] focus-visible:ring-offset-2"
      >
        Detail
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-[#06172B]/65 p-4 backdrop-blur-[2px]"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="stock-transfer-detail-title"
            className="hexa-activity-dialog flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
          >
            <header className="hexa-activity-dialog-header flex shrink-0 items-start justify-between gap-4 px-5 py-4 text-white sm:px-6">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[.12em]">Rincian transaksi persediaan</p>
                <h2 id="stock-transfer-detail-title" className="mt-1 text-lg font-extrabold">Detail Stock Transfer</h2>
                <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-white/90">
                  <Hash size={13} /> Referensi: {transfer.reference}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup detail transfer"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <X size={19} />
              </button>
            </header>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-[#F7FAFC] p-4 sm:p-6">
              <section className="rounded-xl border border-[#DCE6EF] bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#D8E8F4] bg-[#EEF5FA] text-[#246C9C]">
                      <Package size={19} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Produk yang dipindahkan</p>
                      <h3 className="mt-1 text-sm font-extrabold text-[#102B46]">{transfer.productName}</h3>
                      <p className="mt-1 text-xs font-semibold text-slate-500">SKU / Varian: <span className="font-mono text-[#315F83]">{transfer.sku}</span></p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-bold ${
                    transfer.status === "posted" ? "border-emerald-200 bg-emerald-50 text-emerald-700" :
                    transfer.status === "cancelled" ? "border-slate-200 bg-slate-100 text-slate-600" :
                    "border-amber-200 bg-amber-50 text-amber-700"
                  }`}>{transferStatus}</span>
                </div>
              </section>

              <section className="rounded-xl border border-[#DCE6EF] bg-white p-4 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#315F83]">Rute perpindahan gudang</h3>
                  <span className="text-[11px] font-semibold text-slate-500">Quantity: {transfer.quantity}</span>
                </div>
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
                  <div className="min-w-0 rounded-lg border border-[#DCE6EF] bg-[#F7FAFC] p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Gudang asal</p>
                    <p className="mt-1 break-words text-sm font-bold text-[#102B46]">{transfer.sourceWarehouse}</p>
                  </div>
                  <ArrowRight size={20} className="text-[#397FC1]" />
                  <div className="min-w-0 rounded-lg border border-[#DCE6EF] bg-[#F7FAFC] p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Gudang tujuan</p>
                    <p className="mt-1 break-words text-sm font-bold text-[#102B46]">{transfer.destinationWarehouse}</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-[#F2F6FA] px-3 py-2.5">
                    <p className="text-[10px] font-semibold text-slate-500">Status persediaan</p>
                    <p className="mt-1 text-sm font-bold text-[#102B46]">{statusLabels[transfer.inventoryStatus] ?? transfer.inventoryStatus}</p>
                  </div>
                  <div className="rounded-lg bg-[#F2F6FA] px-3 py-2.5">
                    <p className="text-[10px] font-semibold text-slate-500">Tanggal dibuat</p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-[#102B46]"><CalendarClock size={13} />{new Date(transfer.createdAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })}</p>
                  </div>
                </div>
              </section>

              <section className="rounded-xl border border-[#DCE6EF] bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#315F83]">Identitas IMEI / Serial</h3>
                  <span className="rounded-md border border-[#D8E8F4] bg-[#EEF5FA] px-2.5 py-1 text-[11px] font-bold text-[#2466A5]">{transfer.identity.length} unit</span>
                </div>
                {transfer.identity.length ? (
                  <ol className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {transfer.identity.map((value, index) => (
                      <li key={value} className="flex items-start gap-3 px-3 py-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#EEF5FA] text-[11px] font-bold text-[#2466A5]">{index + 1}</span>
                        <span className="break-all pt-1 font-mono text-xs font-semibold text-slate-700">{value}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-3 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">Tidak ada identitas unit individual pada transfer ini.</p>
                )}
              </section>

              <section className="rounded-xl border border-[#DCE6EF] bg-white p-4 shadow-sm">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#315F83]">Catatan transfer</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{transfer.notes || "Tidak ada catatan untuk transaksi ini."}</p>
              </section>

              {!transfer.consistent && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700">
                  Pasangan movement tidak konsisten. Proses transfer dinonaktifkan sampai data diperiksa.
                </div>
              )}

              {transfer.status === "draft" && transfer.consistent && (
                <section className="space-y-3 rounded-xl border border-[#DCE6EF] bg-white p-4 shadow-sm">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#102B46]">Tindakan draft</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Draft belum mengurangi stok. Proses transfer hanya jika unit ini benar-benar akan dikirim. Jika tidak jadi, batalkan draft dengan alasan. Unit yang dibatalkan tetap berada di gudang asal.
                    </p>
                  </div>
                  <form action={processInventoryTransferAction}>
                    <input type="hidden" name="movement_group_id" value={transfer.id} />
                    <button
                      type="submit"
                      className="hexa-solid-action inline-flex min-h-10 w-full cursor-pointer items-center justify-center rounded-lg border border-[#69AEDA] bg-[#246C9C] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#2B78A8]"
                    >
                      Proses Transfer Ini
                    </button>
                  </form>

                  <form action={cancelInventoryTransferAction} className="space-y-2 rounded-lg border border-red-200 bg-[#FFF8F8] p-3">
                    <div>
                      <h4 className="text-xs font-extrabold text-red-800">Batalkan draft</h4>
                      <p className="mt-1 text-[11px] text-slate-600">Alasan pembatalan disimpan pada catatan movement.</p>
                    </div>
                    <label htmlFor={`cancel-reason-${transfer.id}`} className="block text-xs font-semibold text-slate-700">
                      Alasan pembatalan <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id={`cancel-reason-${transfer.id}`}
                      name="reason"
                      required
                      minLength={3}
                      maxLength={1000}
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      rows={3}
                      placeholder="Tuliskan alasan pembatalan draft..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#397FC1] focus:ring-2 focus:ring-[#397FC1]/20"
                    />
                    <button
                      type="submit"
                      disabled={reason.trim().length < 3}
                      className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center rounded-lg border border-red-300 bg-white px-4 py-2.5 text-sm font-bold text-red-700 shadow-sm transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Batalkan Draft Ini
                    </button>
                  </form>
                </section>
              )}

              {transfer.status === "posted" && (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
                  Transfer sudah diposting. Pembatalan draft tidak tersedia untuk transaksi yang sudah selesai.
                </p>
              )}

              {transfer.status === "cancelled" && (
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm font-medium text-slate-600">
                  Draft ini sudah dibatalkan. Stok tetap berada di gudang asal karena draft belum diposting.
                </p>
              )}
            </div>

            <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white px-5 py-3 sm:px-6">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                Tutup
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
