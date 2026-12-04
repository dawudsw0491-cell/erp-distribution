import { NextResponse } from "next/server";
import { requireSettingsOwner } from "../../settings-admin-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const groups = [
  { name: "Master Data", tables: ["products","product_models","product_variants","product_categories","brands","customers","suppliers","warehouses"] },
  { name: "Inventory", tables: ["inventory_balances","inventory_movements","product_units","product_unit_identifiers","sku_registry","goods_receipts","goods_receipt_items","goods_receipt_units","goods_receipt_unit_identifiers"] },
  { name: "Pembelian", tables: ["purchase_orders","purchase_order_items"] },
  { name: "Penjualan", tables: ["sales_orders","sales_order_items","sales_order_item_units","delivery_orders","delivery_order_items","sales_invoices","sales_invoice_items","sales_invoice_payments","sales_returns","sales_return_items"] },
  { name: "Role & Akses", tables: ["roles","permissions","role_permissions","user_profiles","user_roles","user_warehouse_access"] },
  { name: "Audit & Identitas", tables: ["user_audit_logs","user_deletion_requests","company_profile"] },
];

function esc(value: unknown) {
  const s = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
}
function cell(value: unknown, formula?: string) {
  return `<Cell${formula ? ` ss:Formula="${esc(formula)}"` : ""}><Data ss:Type="String">${esc(value)}</Data></Cell>`;
}
function sheet(name: string, headers: string[], records: Record<string, unknown>[]) {
  const head = `<Row>${headers.map(v=>cell(v)).join("")}</Row>`;
  const body = records.map(row=>`<Row>${headers.map(key=>cell(row[key])).join("")}</Row>`).join("");
  return `<Worksheet ss:Name="${esc(name.slice(0,31))}"><Table>${head}${body}</Table></Worksheet>`;
}

export async function GET() {
  const { admin, userId } = await requireSettingsOwner();
  const timestamp = new Date().toISOString();
  const collected: { group: string; table: string; records: Record<string, unknown>[]; error: string | null }[] = [];

  for (const group of groups) {
    for (const table of group.tables) {
      const { data, error } = await admin.from(table).select("*");
      collected.push({ group: group.name, table, records: (data ?? []) as Record<string, unknown>[], error: error?.message ?? null });
    }
  }

  const totalRows = collected.reduce((sum,item)=>sum+item.records.length,0);
  const failed = collected.filter(item=>item.error);
  const summary = [
    `<Row>${cell("HEXA CORE · DATABASE BACKUP")}${cell("")}</Row>`,
    `<Row>${cell("Waktu Backup")}${cell(timestamp)}</Row>`,
    `<Row>${cell("Dibuat Oleh (User ID)")}${cell(userId)}</Row>`,
    `<Row>${cell("Jumlah Tabel")}${cell(String(collected.length))}</Row>`,
    `<Row>${cell("Total Baris")}${cell(String(totalRows))}</Row>`,
    `<Row>${cell("Tabel Gagal Dibaca")}${cell(String(failed.length))}</Row>`,
    `<Row>${cell("Status Backup")}${cell(failed.length ? "SEBAGIAN - cek Log Backup" : "LENGKAP")}</Row>`,
    `<Row>${cell("Validasi Hitungan Sheet")}${cell("")}</Row>`,
    ...collected.map(item=>`<Row>${cell(item.table)}${cell(String(item.records.length))}${cell("",`=COUNTA('${item.table.slice(0,31)}'!R2C1:R65536C1)`)}</Row>`)
  ].join("");
  const logRows = collected.map(item=>`<Row>${cell(item.group)}${cell(item.table)}${cell(String(item.records.length))}${cell(item.error ? "GAGAL" : "OK")}${cell(item.error ?? "")}</Row>`).join("");
  const sheets = collected.map(item=>{
    const headers = item.records.length ? Object.keys(item.records[0]) : ["Informasi"];
    const records = item.records.length ? item.records : [{Informasi:item.error ? "Gagal: "+item.error : "Tidak ada data"}];
    return sheet(item.table,headers,records);
  }).join("");

  const workbook = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="Default"><Font ss:FontName="Aptos" ss:Size="10"/></Style><Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#102B4B" ss:Pattern="Solid"/></Style></Styles>
<Worksheet ss:Name="Ringkasan"><Table><Row>${cell("METRIK")}${cell("NILAI")}</Row>${summary}</Table></Worksheet>
<Worksheet ss:Name="Log Backup"><Table><Row>${["Grup","Tabel","Jumlah Baris","Status","Keterangan"].map(v=>cell(v)).join("")}</Row>${logRows}</Table></Worksheet>
${sheets}
</Workbook>`;

  return new NextResponse(workbook,{headers:{
    "Content-Type":"application/vnd.ms-excel; charset=utf-8",
    "Content-Disposition":`attachment; filename="HEXA-CORE-Backup-${timestamp.slice(0,10)}.xml"`,
    "Cache-Control":"no-store"
  }});
}
