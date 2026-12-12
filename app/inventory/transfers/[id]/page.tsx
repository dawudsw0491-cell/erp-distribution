import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowRight, CalendarClock, Hash } from "lucide-react";
import ErpSidebar from "@/components/layout/erp-sidebar";
import ProductBackButton from "@/app/products/product-back-button";
import StatusBadge from "@/components/ui/status-badge";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import {
  cancelInventoryTransferAction,
  processInventoryTransferAction,
} from "../actions";

export const metadata = {
  title: "Detail Stock Transfer | HEXACORE ERP",
  description: "Rincian perpindahan persediaan antar gudang",
};

type Params = Promise<{ id: string }>;
type UnitIdentifier = { identifier_type: string; identifier_value: string };

function formatDate(value: string) {
  return new Date(value).toLocaleString("id-ID", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  });
}

function formatQuantity(value: number) {
  return Number(value || 0).toLocaleString("id-ID", { maximumFractionDigits: 3 });
}

async function StockTransferDetailPage({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const { supabase, user, profile, authorized } =
    await getAuthorizationContext("inventory.view");

  if (!user) redirect("/login");
  if (!profile || !authorized) {
    return (
      <div className="flex min-h-screen bg-slate-100">
        <ErpSidebar activePath="/inventory" />
        <main className="flex flex-1 items-center justify-center p-6">
          <section className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h1 className="text-lg font-bold text-slate-900">Akses Ditolak</h1>
            <p className="mt-2 text-sm text-slate-600">Anda tidak memiliki permission untuk melihat detail Stock Transfer.</p>
            <div className="mt-5"><ProductBackButton href="/inventory/transfers" label="Kembali ke Stock Transfer" /></div>
          </section>
        </main>
      </div>
    );
  }

  const { data: movements, error } = await supabase
    .from("inventory_movements")
    .select("id,movement_group_id,product_id,product_variant_id,warehouse_id,product_unit_id,movement_type,status,quantity_delta,inventory_status,source_reference_number,notes,created_at")
    .eq("movement_group_id", id)
    .in("movement_type", ["transfer_out", "transfer_in"]);

  if (error) {
    console.error("Stock Transfer detail query failed:", error);
    notFound();
  }
  if (!movements || movements.length === 0) notFound();

  const outbound = movements.find((item) => item.movement_type === "transfer_out");
  const inbound = movements.find((item) => item.movement_type === "transfer_in");
  if (!outbound) notFound();

  const [variantResult, sourceResult, destinationResult, transferUnitsResult] =
    await Promise.all([
      outbound.product_variant_id
        ? supabase.from("product_variants").select("id,product_id,variant_sku,variant_name").eq("id", outbound.product_variant_id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabase.from("warehouses").select("id,warehouse_code,warehouse_name").eq("id", outbound.warehouse_id).maybeSingle(),
      inbound
        ? supabase.from("warehouses").select("id,warehouse_code,warehouse_name").eq("id", inbound.warehouse_id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabase.from("inventory_transfer_units")
        .select("product_unit_id,product_units(id,unit_code,unit_status,product_unit_identifiers(identifier_type,identifier_value))")
        .eq("movement_group_id", id),
    ]);

  const variant = variantResult.data;
  const productId = outbound.product_id ?? variant?.product_id ?? null;
  const { data: product } = productId
    ? await supabase.from("products").select("id,sku,product_name,tracking_type").eq("id", productId).maybeSingle()
    : { data: null };
  const source = sourceResult.data;
  const destination = destinationResult.data;
  const transferUnits = (transferUnitsResult.data ?? [])
    .map((row: any) => row.product_units)
    .filter((unit: any) => unit && unit.id);
  const legacyUnit = outbound.product_unit_id
    ? await supabase.from("product_units").select("id,unit_code,unit_status,product_unit_identifiers(identifier_type,identifier_value)").eq("id", outbound.product_unit_id).maybeSingle()
    : null;
  const identityUnits = transferUnits.length > 0
    ? transferUnits
    : legacyUnit?.data ? [legacyUnit.data] : [];
  const consistent = Boolean(
    inbound &&
    inbound.status === outbound.status &&
    inbound.product_id === outbound.product_id &&
    inbound.product_variant_id === outbound.product_variant_id &&
    inbound.quantity_delta === -outbound.quantity_delta &&
    inbound.inventory_status === outbound.inventory_status &&
    inbound.product_unit_id === outbound.product_unit_id &&
    inbound.warehouse_id !== outbound.warehouse_id
  );
  const identity = identityUnits.flatMap((item: any) => item.product_unit_identifiers ?? []);
  const canAct = outbound.status === "draft" && consistent;

  return (
    <div className="hexa-stock-transfer-detail-page flex min-h-screen bg-slate-100 md:h-screen md:min-h-0 md:overflow-hidden">
      <ErpSidebar activePath="/inventory" />
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-slate-100 p-5 md:p-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <header className="space-y-3">
            <ProductBackButton href="/inventory/transfers" label="Kembali" variant="purchase" />
            <div>
              <h1 className="hexa-page-title text-2xl font-bold text-slate-900">DETAIL STOCK TRANSFER</h1>
              <p className="mt-1 text-sm text-slate-600">Rincian dokumen, identitas unit, dan tindakan perpindahan persediaan.</p>
            </div>
          </header>

          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Referensi transfer</p>
                <p className="mt-1 flex items-center gap-2 font-mono text-sm font-bold text-[#244F73]"><Hash size={15}/>{outbound.source_reference_number ?? outbound.movement_group_id}</p>
              </div>
              <StatusBadge status={outbound.status} label={outbound.status === "posted" ? "Selesai" : outbound.status === "cancelled" ? "Dibatalkan" : "Draft"} />
            </div>
            <div className="grid gap-4 py-5 md:grid-cols-2">
              <div className="border-0 bg-transparent p-0 shadow-none">
                <div className="flex items-center justify-start text-left text-[#315F83]"><h2 className="text-left text-sm font-extrabold">Produk Yang Dipindahkan</h2></div>
                <p className="mt-3 text-base font-bold text-slate-900">{product?.product_name ?? "Produk tidak ditemukan"}</p>
                <p className="mt-1 text-sm text-slate-600">SKU: {variant?.variant_sku ?? product?.sku ?? "-"}</p>
                {variant?.variant_name && <p className="mt-1 text-xs text-slate-500">Varian: {variant.variant_name}</p>}
                {identityUnits.length > 0 && (
                  <div className="mt-3 border-t border-slate-200/80 pt-2">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-500">IDENTITAS UNIT ({identityUnits.length})</p>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[480px] text-xs">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-2 py-2 text-left">IMEI / Serial</th>
                            <th className="px-2 py-2 text-center">Kode Unit</th>
                            <th className="px-2 py-2 text-center">Status Unit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {identityUnits.map((item: any) => {
                            const values = (item.product_unit_identifiers ?? [])
                              .slice()
                              .sort((a: UnitIdentifier, b: UnitIdentifier) => {
                                const rank = (value: string) => value === "IMEI_1" ? 0 : value === "IMEI_2" ? 1 : value === "SERIAL_NUMBER" ? 2 : 3;
                                return rank(a.identifier_type) - rank(b.identifier_type);
                              })
                              .map((identifier: UnitIdentifier) => identifier.identifier_value);
                            return (
                              <tr key={item.id}>
                                <td className="px-2 py-2 font-mono break-all">{values.join(" / ") || "Identitas belum tercatat"}</td>
                                <td className="px-2 py-2 text-center font-mono">{item.unit_code}</td>
                                <td className="px-2 py-2 text-center">{item.unit_status}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
              <div className="border-0 bg-transparent p-0 shadow-none">
                <h2 className="text-sm font-extrabold text-left text-[#315F83]">Rute Perpindahan Gudang</h2>
                <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <div><p className="text-[10px] font-semibold text-slate-500">GUDANG ASAL</p><p className="mt-1 text-sm font-bold text-slate-900">{source?.warehouse_name ?? "-"}</p><p className="text-xs text-slate-500">{source?.warehouse_code ?? ""}</p></div>
                  <ArrowRight size={18} className="text-[#397FC1]"/>
                  <div><p className="text-[10px] font-semibold text-slate-500">GUDANG TUJUAN</p><p className="mt-1 text-sm font-bold text-slate-900">{destination?.warehouse_name ?? "-"}</p><p className="text-xs text-slate-500">{destination?.warehouse_code ?? ""}</p></div>
                </div>
              </div>
            </div>
            <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
              <div><p className="text-xs text-slate-500">Quantity</p><p className="mt-1 text-lg font-bold text-slate-900">{formatQuantity(Math.abs(Number(outbound.quantity_delta)))}</p></div>
              <div><p className="text-xs text-slate-500">Status persediaan</p><div className="mt-1"><StatusBadge status={outbound.inventory_status ?? "-"} label={outbound.inventory_status ?? "-"}/></div></div>
              <div><p className="text-xs text-slate-500">Status transfer</p><div className="mt-1"><StatusBadge status={outbound.status} label={outbound.status === "posted" ? "Selesai" : outbound.status === "cancelled" ? "Dibatalkan" : "Draft"}/></div></div>
              <div><p className="text-xs text-slate-500">Tanggal dibuat</p><p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-800"><CalendarClock size={14}/>{formatDate(outbound.created_at)}</p></div>
            </div>
            <div className="mt-4 border-t border-slate-100 pt-4"><p className="text-xs font-semibold text-slate-500">CATATAN TRANSFER</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{outbound.notes || "Tidak ada catatan."}</p></div>
          </section>



          {!consistent && <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">Pasangan movement tidak konsisten. Tindakan proses dan pembatalan dinonaktifkan.</div>}

          {canAct && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <h2 className="text-sm font-extrabold uppercase text-slate-900">Konfirmasi Perpindahan</h2>
              <form action={processInventoryTransferAction} className="mt-4">
                <input type="hidden" name="movement_group_id" value={id}/>
                <button type="submit" className="hexa-stock-transfer-process-button hexa-solid-action inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg px-4 py-2.5 text-sm font-bold">Proses Transfer</button>
              </form>
              <form action={cancelInventoryTransferAction} className="hexa-stock-transfer-cancel-form mt-4 flex w-full max-w-[560px] flex-col items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <input type="hidden" name="movement_group_id" value={id}/>
                <label className="w-full max-w-[480px] text-xs font-semibold text-slate-700">Alasan pembatalan wajib
                  <input name="reason" required minLength={3} maxLength={1000} placeholder="Masukkan alasan pembatalan" className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-800 focus:border-[#397FC1] focus:outline-none focus:ring-2 focus:ring-[#397FC1]/20"/>
                </label>
                <button type="submit" className="hexa-stock-transfer-cancel-button inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg px-4 py-2.5 text-sm font-bold">Batalkan Transfer</button>
              </form>
            </section>
          )}

          {outbound.status === "posted" && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">Transfer telah selesai diposting. Pembatalan draft tidak tersedia.</div>}
          {outbound.status === "cancelled" && <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">Draft telah dibatalkan. Stok tetap berada di gudang asal.</div>}
        </div>
      </main>
    </div>
  );
}

export default async function Page({ params }: { params: Params }) {
  return <StockTransferDetailPage params={params}/>;
}
