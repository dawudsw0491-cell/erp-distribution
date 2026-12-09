import { connection } from "next/server";
import { requireSettingsOwner } from "../../settings-admin-guard";
import PrintReportButton from "./print-report-button";


const tables = ["products","product_models","product_variants","product_categories","brands","customers","suppliers","warehouses","inventory_balances","inventory_movements","product_units","product_unit_identifiers","goods_receipts","goods_receipt_items","purchase_orders","purchase_order_items","sales_orders","sales_order_items","delivery_orders","delivery_order_items","sales_invoices","sales_invoice_items","sales_invoice_payments","sales_returns","sales_return_items","roles","permissions","role_permissions","user_profiles","user_roles","user_warehouse_access","user_audit_logs","user_deletion_requests","company_profile"];

export default async function BackupReportPage() {
  await connection();
  const { admin } = await requireSettingsOwner();
  const results = await Promise.all(tables.map(async table => {
    const { count, error } = await admin.from(table).select("*",{count:"exact",head:true});
    return { table, count: count ?? 0, status: error ? "Gagal dibaca" : "Siap" };
  }));
  const total = results.reduce((sum,row)=>sum+row.count,0);
  return (
    <html lang="id"><head><title>HEXA CORE - Laporan Backup</title><style>{`body{font-family:Arial,sans-serif;color:#172b43;margin:36px}header{border-bottom:4px solid #102b4b;padding-bottom:18px}.eyebrow{color:#2563eb;font-size:11px;font-weight:bold;letter-spacing:2px}.metric{display:inline-block;background:#f1f5f9;padding:16px 22px;margin:18px 12px 18px 0;border-radius:8px}table{width:100%;border-collapse:collapse;margin-top:24px;font-size:12px}th{background:#102b4b;color:white;text-align:center;padding:8px 12px}td,th{padding:8px 12px;text-align:center;vertical-align:middle;border:1px solid #dbe3ec}.foot{margin-top:30px;color:#64748b;font-size:11px}@media print{button{display:none}body{margin:15mm}}`}</style></head>
    <body><header><div className="eyebrow">HEXA CORE · DATABASE ADMINISTRATION</div><h1>Laporan Backup Database</h1><p>Waktu pembuatan: {new Date().toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})}</p></header>
    <div className="metric"><b>{results.length}</b><br/>Tabel terdaftar</div><div className="metric"><b>{total.toLocaleString("id-ID")}</b><br/>Total baris</div>
    <PrintReportButton />
    <table><thead><tr><th>No.</th><th>Nama Tabel</th><th>Jumlah Baris</th><th>Status</th></tr></thead><tbody>{results.map((r,i)=><tr key={r.table}><td>{i+1}</td><td>{r.table}</td><td>{r.count.toLocaleString("id-ID")}</td><td>{r.status}</td></tr>)}</tbody></table>
    <p className="foot">Powered by HEXA CORE · Laporan ini adalah snapshot jumlah baris saat dibuat, bukan pengganti backup fisik database lengkap.</p></body></html>
  );
}
