"use client";

import { useMemo, useState, type FormEvent } from "react";
import { createReturnDraftAction } from "./actions";

type UnitOption = { id: string; unit_code: string; product_unit_id?: string };
type SourceLine = {
  id: string;
  product_name: string;
  variant_sku: string;
  variant_name: string;
  tracking_type: "quantity" | "imei" | "serial";
  source_quantity: number;
  inventory_status: string;
  units: UnitOption[];
  suggested_unit_id: string | null;
  has_source_unit?: boolean;
};

type ReturnItem = {
  source_line_id: string;
  quantity: string;
  product_unit_code?: string;
  product_unit_id?: string;
};

export default function ReturnComposer({
  returnType,
  sourceDocumentId,
  sourceLines,
}: {
  returnType: "customer" | "supplier";
  sourceDocumentId: string;
  sourceLines: SourceLine[];
}) {
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<Record<string, string[]>>({});
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [returnDate, setReturnDate] = useState(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }));
  const [error, setError] = useState("");

  const payload = useMemo(() => sourceLines.flatMap<ReturnItem>((line) => {
    if (!selected[line.id]) return [];
    const selectedCodes = units[line.id] ?? [];
    if (selectedCodes.length) {
      return selectedCodes.map((code) => ({
        source_line_id: line.id,
        quantity: "1",
        product_unit_code: code,
      }));
    }
    return [{
      source_line_id: line.id,
      quantity: line.has_source_unit ? "1" : (quantities[line.id] || "1"),
      ...(line.suggested_unit_id ? { product_unit_id: line.suggested_unit_id } : {}),
    }];
  }), [sourceLines, selected, quantities, units]);

  function submit(event: FormEvent<HTMLFormElement>) {
    const chosenLines = sourceLines.filter((line) => selected[line.id]);
    if (!chosenLines.length || !payload.length) {
      event.preventDefault();
      setError("Pilih minimal satu baris barang.");
      return;
    }
    for (const line of chosenLines) {
      const selectedCodes = units[line.id] ?? [];
      if (line.units.length && line.tracking_type !== "quantity" && selectedCodes.length === 0) {
        event.preventDefault();
        setError(`Pilih Product Unit untuk retur ${line.product_name}; sumber mencatat unit individual.`);
        return;
      }
      const quantity = line.has_source_unit ? 1 : selectedCodes.length ? selectedCodes.length : Number(quantities[line.id] || "1");
      if (!Number.isFinite(quantity) || quantity <= 0 || quantity > line.source_quantity) {
        event.preventDefault();
        setError(`Kuantitas ${line.product_name} melebihi sumber atau tidak valid.`);
        return;
      }
      if (line.tracking_type === "serial" && (quantity !== 1 || (!selectedCodes.length && !line.has_source_unit && !line.suggested_unit_id))) {
        event.preventDefault();
        setError(`Produk serial ${line.product_name} wajib memilih satu Product Unit.`);
        return;
      }
      if (line.tracking_type !== "quantity" && !Number.isInteger(quantity)) {
        event.preventDefault();
        setError(`Kuantitas IMEI/serial ${line.product_name} harus bulat.`);
        return;
      }
      if (selectedCodes.length && selectedCodes.length > line.source_quantity) {
        event.preventDefault();
        setError(`Jumlah Product Unit ${line.product_name} melebihi kuantitas sumber.`);
        return;
      }
    }
    setError("");
  }

  return (
    <form action={createReturnDraftAction} onSubmit={submit} className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
      <input type="hidden" name="return_type" value={returnType} />
      <input type="hidden" name="source_document_id" value={sourceDocumentId} />
      <input type="hidden" name="items" value={JSON.stringify(payload)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">Tanggal Retur<input type="date" name="return_date" required value={returnDate} onChange={(e) => setReturnDate(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
        <label className="text-sm font-medium">Alasan Retur<input name="reason" required maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" placeholder="Contoh: unit rusak / salah kirim" /></label>
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-600"><tr><th className="px-3 py-2 font-semibold text-center align-middle">Pilih</th><th className="px-3 py-2 font-semibold text-center align-middle">Produk / Varian</th><th className="px-3 py-2 font-semibold text-center align-middle">Kuantitas Retur</th><th className="px-3 py-2 font-semibold text-center align-middle">IMEI / Serial Unit</th></tr></thead>
          <tbody className="divide-y">{sourceLines.map((line) => {
            const selectedCodes = units[line.id] ?? [];
            const quantity = line.has_source_unit ? 1 : selectedCodes.length || Number(quantities[line.id] || "0");
            return (
              <tr key={line.id} className="border-t border-slate-100 align-middle transition-colors hover:bg-slate-50/70">
                <td className="px-3 py-2 text-center align-middle"><input type="checkbox" checked={Boolean(selected[line.id])} onChange={(e) => setSelected((old) => ({ ...old, [line.id]: e.target.checked }))} /></td>
                <td className="px-3 py-2 text-center align-middle"><p className="font-medium text-slate-800">{line.product_name}</p><p className="mt-0.5 text-xs text-slate-500">{line.variant_sku} · {line.variant_name}</p></td>
                <td className="px-3 py-2 text-center align-middle">{line.source_quantity} unit</td>
                <td className="px-3 py-2 text-center align-middle">{line.units.length || line.has_source_unit ? <span className="font-semibold">{selected[line.id] ? quantity : 0} unit</span> : <input type="number" min="0.001" max={line.source_quantity} step={line.tracking_type === "quantity" ? "0.001" : "1"} value={quantities[line.id] ?? ""} onChange={(e) => setQuantities((old) => ({ ...old, [line.id]: e.target.value }))} disabled={!selected[line.id]} placeholder="0" className="w-28 rounded-lg border px-2 py-1.5 disabled:bg-slate-100" />}</td>
                <td className="px-3 py-2 text-center align-middle">
                  {line.units.length ? <div className="max-h-32 min-w-48 space-y-1 overflow-y-auto rounded-md bg-slate-50/80 p-2">{line.units.map((unit) => <label key={unit.id} className="flex items-center gap-2 rounded px-1 py-1 text-xs text-slate-700 hover:bg-white"><input type="checkbox" checked={selectedCodes.includes(unit.unit_code)} disabled={!selected[line.id]} onChange={(e) => setUnits((old) => ({ ...old, [line.id]: e.target.checked ? [...(old[line.id] ?? []), unit.unit_code] : (old[line.id] ?? []).filter((code) => code !== unit.unit_code) }))} /><span className="font-mono">{unit.unit_code}</span></label>)}</div> : <span className="text-xs text-slate-400">{line.has_source_unit ? "Identitas unit tidak tersedia" : "Agregat SKU — tanpa IMEI"}</span>}
                </td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <label className="block text-sm font-medium">Catatan<textarea name="notes" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white">Simpan Draft Retur</button>
    </form>
  );
}
