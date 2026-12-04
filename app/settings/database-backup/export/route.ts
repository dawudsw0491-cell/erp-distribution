import { NextResponse } from "next/server";
import { requireSettingsOwner } from "../settings-admin-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const groups = [
  { name: "Ringkasan", tables: [] },
  { name: "Master Data", tables: ["products","product_models","product_variants","product_categories","brands","customers","suppliers","warehouses"] },
  { name: "Inventory", tables: ["inventory_balances","inventory_movements","product_units","product_unit_identifiers","sku_registry","goods_receipts","goods_receipt_items","goods_receipt_units","goods_receipt_unit_identifiers"] },
  { name: "Pembelian", tables: ["purchase_orders","purchase_order_items"] },
  { name: "Penjualan", tables: ["sales_orders","sales_order_items","sales_order_item_units","delivery_orders","delivery_order_items","sales_invoices","sales_invoice_items","sales_invoice_payments","sales_returns","sales_return_items"] },
  { name: "Role & Akses", tables: ["roles","permissions","role_permissions","user_profiles","user_roles","user_warehouse_access"] },
  { name: "Audit & Identitas", tables: ["user_audit_logs","user_deletion_requests","company_profile"] },
];

function xml(value: unknown) {
  const s = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
}
function cell(value: unknown, type = "String", formula?: string) {
  return `<Cell${formula ? ` ss:Formula="${xml(formula)}"` : ""}><Data ss:Type="${type}">${xml(value)}</Data></Cell>`;
}
function worksheet(name: string, rows: unknown[][], headers: string[]) {
  const header = `<Row>${headers.map(v=>cell(v)).join("")}</Row>`;
  const body = rows.map(row=>`<Row>${row.map(v=>cell(v)).join("")}</Row>`).join("");
  return `<Worksheet ss:Name="${xml(name.slice(0,31))}"><Table>${header}${body}</Table></Worksheet>`;
}

export async function GET() {
  const { admin, userId } = await requireSettingsOwner();
  const stamp = new Date().toISOString();
  const collected: Record<string, unknown[][]> = {};
  const counts: { sheet: string; table: string; count: number; status: string }[] = [];

  for (const group of groups) {
    collected[group.name] = [];
    for (const table of group.tables) {
      const { data, error } = await admin.from(table).select("*");
      if (error) {
        counts.push({sheet:group.name,table,count:0,status:"GAGAL: "+error.message});
        continue;
      }
      const records = (data ?? []) as Record<string, unknown>[];
      counts.push({sheet:group.name,table,count:records.length,status:"OK"});
      for (const record of records) {
        collected[group.name].push([table, ...Object.entries(record).map(([k,v])=>`${k}=${JSON.stringify(v)}` )]);
      }
    }
  }

  const summaryRows = [
    ["Waktu Backup",stamp],["Dibuat Oleh",userId],["Total Tabel",String(counts.length)],
    ["Total Baris",String(counts.reduce((n,x)=>n+x.count,0))],["Status",counts.every(x=>x.status==="OK")?"LENGKAP":"SEBAGIAN - periksa sheet log"]
  ];
  const workbook = `<?xml version="1.0" encoding="UTF-8"?>
  <?mso-application progid="Excel.Sheet"?>
  <Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles><Style ss:ID="Default"><Font ss:FontName="Aptos" ss:Size="10"/></Style><Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#102B4B" ss:Pattern="Solid"/></Style></Styles>
  ${worksheet("Ringkasan",summaryRows,["METRIK","NILAI"])}
  ${worksheet("Log Backup",counts.map(x=>[x.sheet,x.table,x.count,x.status]),["SHEET","TABEL","JUMLAH BARIS","STATUS"])}
  ${Object.entries(collected).filter(([name])=>name!=="Ringkasan").map(([name,rows])=>worksheet(name,rows,["NAMA TABEL","DATA KOLOM (key=value)"])).join("")}
  </Workbook>`;

  return new NextResponse(workbook,{
    headers:{
      "Content-Type":"application/vnd.ms-excel; charset=utf-8",
      "Content-Disposition":`attachment; filename="HEXA-CORE-Backup-${stamp.slice(0,10)}.xml"`,
      "Cache-Control":"no-store",
    }
  });
}
