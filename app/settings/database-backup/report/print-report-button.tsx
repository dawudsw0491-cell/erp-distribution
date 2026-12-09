"use client";

export default function PrintReportButton() {
  return <button type="button" onClick={() => window.print()} className="rounded-lg bg-[#071D36] px-4 py-2 text-sm font-semibold text-white">Cetak / Simpan PDF</button>;
}
