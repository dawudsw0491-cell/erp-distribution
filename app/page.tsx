import { Suspense } from "react";
import { Activity, BarChart3, ShoppingCart, Package, Boxes } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import ErpSidebar from "@/components/layout/erp-sidebar";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import DashboardHeader, { type DashboardNotification } from "@/components/layout/dashboard-header";

type Product = { id: string; sku: string; product_name: string; minimum_stock: number | null; is_active: boolean };
type Balance = { product_id: string | null; warehouse_id: string; available_quantity: number | string | null; on_hand_quantity: number | string | null; inventory_value: number | string | null };
type SalesOrder = { id: string; sales_order_number: string; order_date: string; status: string; subtotal: number | string | null; sales_order_items?: { product_id: string; quantity: number | string }[] };

const number = (value: number) => Number(value || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 });
const money = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value || 0);
const dateLabel = (value: Date) => new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short" }).format(value);
const dayStart = (value: Date) => { const date = new Date(value); date.setHours(0, 0, 0, 0); return date; };

async function DashboardContent() {
  await connection();
  const [dashboard, master, inventory, sales, purchasing] = await Promise.all([
    getAuthorizationContext("dashboard.view"),
    getAuthorizationContext("master.view"),
    getAuthorizationContext("inventory.view"),
    getAuthorizationContext("sales.view"),
    getAuthorizationContext("purchasing.view"),
  ]);
  if (!dashboard.user) redirect("/login");
  if (!dashboard.profile || !dashboard.authorized) return <main className="flex min-h-screen items-center justify-center bg-slate-100"><p className="rounded-xl border bg-white p-8">Akses Dashboard ditolak.</p></main>;

  const canMaster = Boolean(master.user && master.profile && master.authorized);
  const canInventory = Boolean(inventory.user && inventory.profile && inventory.authorized);
  const canSales = Boolean(sales.user && sales.profile && sales.authorized);
  const canPurchasing = Boolean(purchasing.user && purchasing.profile && purchasing.authorized);
  const now = new Date();
  const today = dayStart(now);
  const dateKey = (value: Date) => value.toISOString().slice(0, 10);
  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

  const [productResult, balanceResult, salesHistoryResult, salesWeekResult, recentSalesResult, recentPurchaseResult, recentReceiptResult, recentMovementResult, recentOpnameResult, roleResult] = await Promise.all([
    canMaster ? master.supabase.from("products").select("id,sku,product_name,minimum_stock,is_active").eq("is_active", true).order("product_name").limit(2000) : Promise.resolve({ data: null, error: null }),
    canInventory ? inventory.supabase.from("inventory_balances").select("product_id,available_quantity,on_hand_quantity,inventory_value").limit(5000) : Promise.resolve({ data: null, error: null }),
    canSales ? sales.supabase.from("sales_orders").select("id,order_date,status,subtotal,sales_order_items(product_id,quantity)").in("status", ["confirmed", "partially_delivered", "delivered", "partially_returned"]).order("order_date", { ascending: false }).limit(2000) : Promise.resolve({ data: null, error: null }),
    canSales ? sales.supabase.from("sales_orders").select("id,order_date,subtotal").in("status", ["confirmed", "partially_delivered", "delivered", "partially_returned", "returned"]).gte("order_date", dateKey(sevenDaysAgo)).lte("order_date", dateKey(today)).order("order_date", { ascending: true }).limit(2000) : Promise.resolve({ data: null, error: null }),
    canSales ? sales.supabase.from("sales_orders").select("id,sales_order_number,status,order_date,created_at").order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: null, error: null }),
    canPurchasing ? purchasing.supabase.from("purchase_orders").select("id,po_number,status,order_date,created_at").order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: null, error: null }),
    canPurchasing ? purchasing.supabase.from("goods_receipts").select("id,receipt_number,status,receipt_date,posted_at,created_at").order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: null, error: null }),
    canInventory ? inventory.supabase.from("inventory_movements").select("id,movement_type,status,quantity_delta,source_reference_number,created_at").in("movement_type", ["transfer_in","transfer_out"]).order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: null, error: null }),
    canInventory ? inventory.supabase.from("stock_opname_sessions").select("id,opname_number,status,created_at,posted_at").order("created_at", { ascending: false }).limit(5) : Promise.resolve({ data: null, error: null }),
    dashboard.supabase.from("user_roles").select("roles(role_name,role_code)").eq("user_id", dashboard.user.id).maybeSingle(),
  ]);

  const products = (productResult.data ?? []) as Product[];
  const rawBalances = (balanceResult.data ?? []) as Balance[];
  const balanceWarehouseIds = Array.from(new Set(rawBalances.map((row) => row.warehouse_id).filter(Boolean)));
  const warehouseChecks = canInventory
    ? await Promise.all(balanceWarehouseIds.map(async (warehouseId) => {
        const result = await inventory.supabase.rpc("has_warehouse_access", { target_warehouse_id: warehouseId });
        return { warehouseId, allowed: !result.error && result.data === true, hasError: Boolean(result.error) };
      }))
    : [];
  const allowedWarehouseIds = new Set(warehouseChecks.filter((item) => item.allowed).map((item) => item.warehouseId));
  const balances = rawBalances.filter((row) => allowedWarehouseIds.has(row.warehouse_id));
  const warehouseScopeError = warehouseChecks.some((item) => item.hasError);
  const salesHistory = (salesHistoryResult.data ?? []) as SalesOrder[];
  const salesWeek = (salesWeekResult.data ?? []) as Pick<SalesOrder, "id" | "order_date" | "subtotal">[];
  const masterError = Boolean(productResult.error);
  const inventoryError = Boolean(balanceResult.error || warehouseScopeError);
  const salesError = Boolean(salesHistoryResult.error || salesWeekResult.error);

  const stockByProduct = new Map<string, number>();
  for (const row of balances) {
    if (row.product_id) stockByProduct.set(row.product_id, (stockByProduct.get(row.product_id) ?? 0) + Number(row.available_quantity ?? 0));
  }
  const totalAvailable = balances.reduce((sum, row) => sum + Number(row.available_quantity ?? 0), 0);
  const totalOnHand = balances.reduce((sum, row) => sum + Number(row.on_hand_quantity ?? 0), 0);
  const totalValue = balances.reduce((sum, row) => sum + Number(row.inventory_value ?? 0), 0);

  const lowStock = products.map((product) => ({
    ...product,
    available: stockByProduct.get(product.id) ?? 0,
    minimum: Number(product.minimum_stock ?? 0),
  })).filter((product) => product.minimum > 0 && product.available <= product.minimum)
    .sort((a, b) => a.available - b.available).slice(0, 8);

  const lastSale = new Map<string, string>();
  const soldByProduct = new Map<string, number>();
  for (const order of salesHistory) {
    for (const line of order.sales_order_items ?? []) {
      const previous = lastSale.get(line.product_id);
      if (!previous || order.order_date > previous) lastSale.set(line.product_id, order.order_date);
      soldByProduct.set(line.product_id, (soldByProduct.get(line.product_id) ?? 0) + Number(line.quantity ?? 0));
    }
  }
  const slowMoving = products.map((product) => {
    const last = lastSale.get(product.id);
    const days = last ? Math.max(0, Math.floor((today.getTime() - dayStart(new Date(last)).getTime()) / 86400000)) : null;
    return { ...product, last, days };
  }).filter((product) => product.days === null || product.days > 5)
    .sort((a, b) => (b.days ?? 99999) - (a.days ?? 99999)).slice(0, 8);

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(sevenDaysAgo);
    date.setDate(date.getDate() + index);
    const key = dateKey(date);
    return { key, label: dateLabel(date), value: salesWeek.filter((order) => order.order_date === key).reduce((sum, order) => sum + Number(order.subtotal ?? 0), 0) };
  });
  const maxSales = Math.max(1, ...days.map((item) => item.value));
  const notificationRows: DashboardNotification[] = [
    ...((recentSalesResult.data ?? []) as {id:string;sales_order_number:string;status:string;order_date:string;created_at:string}[]).map((row) => ({
      id: "sales-" + row.id,
      title: "Aktivitas penjualan · " + row.sales_order_number,
      detail: "Status pesanan: " + row.status.replaceAll("_"," "),
      date: row.created_at || row.order_date,
      href: "/sales/" + row.id,
      kind: "sales" as const,
    })),
    ...((recentPurchaseResult.data ?? []) as {id:string;po_number:string;status:string;order_date:string;created_at:string}[]).map((row) => ({
      id: "purchase-" + row.id,
      title: "Aktivitas pembelian · " + row.po_number,
      detail: "Status pesanan: " + row.status.replaceAll("_"," "),
      date: row.created_at || row.order_date,
      href: "/purchases/" + row.id,
      kind: "purchase" as const,
    })),
    ...((recentReceiptResult.data ?? []) as {id:string;receipt_number:string;status:string;receipt_date:string;posted_at:string|null;created_at:string}[]).map((row) => ({
      id: "receipt-" + row.id,
      title: (row.status === "posted" ? "Barang masuk · " : "Penerimaan barang · ") + row.receipt_number,
      detail: row.status === "posted" ? "Goods Receipt telah diposting ke persediaan." : "Status penerimaan: " + row.status,
      date: row.posted_at || row.created_at || row.receipt_date,
      href: "/purchases",
      kind: "receipt" as const,
    })),
  ];
  notificationRows.push(...((recentMovementResult.data ?? []) as {id:string;movement_type:string;status:string;quantity_delta:number|string;source_reference_number:string|null;created_at:string}[]).map((row) => ({
    id: "movement-" + row.id,
    title: (row.movement_type === "transfer_in" ? "Perpindahan barang masuk" : "Perpindahan barang keluar"),
    detail: (row.source_reference_number || "Transfer persediaan") + " · " + Number(row.quantity_delta || 0) + " unit · " + row.status,
    date: row.created_at,
    href: "/inventory/transfers",
    kind: "movement" as const,
  })));
  notificationRows.push(...((recentOpnameResult.data ?? []) as {id:string;opname_number:string;status:string;created_at:string;posted_at:string|null}[]).map((row) => ({
    id: "opname-" + row.id,
    title: "Aktivitas Stock Opname · " + row.opname_number,
    detail: "Status pemeriksaan: " + row.status,
    date: row.posted_at || row.created_at,
    href: "/inventory/opname/" + row.id,
    kind: "opname" as const,
  })));
  notificationRows.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  notificationRows.splice(12);
  const roleRelation = roleResult.data?.roles;
  const activeRole = Array.isArray(roleRelation) ? roleRelation[0] : roleRelation;
  const dashboardRoleName = activeRole?.role_name || activeRole?.role_code || "Role belum ditetapkan";
  const todayOrders = salesWeek.filter((order) => order.order_date === dateKey(today));
  const todaySales = todayOrders.reduce((sum, order) => sum + Number(order.subtotal ?? 0), 0);

  const cards = [
    { title: "Omzet Hari Ini", value: canSales ? (salesError ? "Gagal dimuat" : money(todaySales)) : "—", note: "Nilai transaksi hari ini", href: "/sales", icon: BarChart3, tone: "cyan" },
    { title: "Penjualan", value: canSales ? (salesError ? "Gagal dimuat" : number(todayOrders.length) + " Transaksi") : "—", note: "Transaksi tercatat hari ini", href: "/sales", icon: ShoppingCart, tone: "blue" },
    { title: "Produk Aktif", value: canMaster ? (masterError ? "Gagal dimuat" : number(products.length)) : "—", note: "Produk terdaftar", href: "/master-data", icon: Package, tone: "teal" },
    { title: "Stok Aktif", value: canInventory ? (inventoryError ? "Gagal dimuat" : number(totalAvailable) + " Unit") : "—", note: "Unit tersedia", href: "/inventory/balances", icon: Boxes, tone: "navy" },
  ];

  return <div className="flex min-h-screen bg-white text-slate-800 md:flex">
    <ErpSidebar activePath="/" />
    <main className="flex min-h-screen min-w-0 flex-1 flex-col bg-[#F7FAFC]">
      <DashboardHeader profileName={dashboard.profile.full_name || dashboard.user.email || "Pengguna"} roleName={dashboardRoleName} notifications={notificationRows} />
      <div className="mx-auto w-full max-w-[1600px] flex-1 space-y-6 bg-[#F7FAFC] p-5 md:p-8">
        <section className="hexa-operational-summary relative isolate overflow-hidden rounded-2xl px-6 py-5 md:px-7 md:py-6">
          <div className="relative z-10 max-w-3xl">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#D8F5FC]">HEXA CORE · OPERATIONAL OVERVIEW</p>
            <h2 className="text-xl font-extrabold tracking-tight text-white md:text-2xl">Ringkasan Operasional</h2>
            <p className="mt-2 text-sm font-medium leading-relaxed text-[#E2EDF7] md:text-base">Pantau penjualan, persediaan, serta pergerakan barang dalam satu tampilan untuk mendukung proses kerja yang efisien, data yang konsisten, dan keputusan operasional yang tepat.</p>
          </div>
          <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-24 -z-0 h-64 w-64 rounded-full bg-[#08C5E8]/10 blur-3xl"/>
        </section>
        {(masterError || inventoryError || salesError) && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Sebagian data gagal dimuat. Nilai yang tidak tersedia tidak ditampilkan sebagai nol.</p>}
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card) => { const Icon = card.icon; return <Link key={card.title} href={card.href} className="hexa-kpi-card group flex min-w-0 items-center gap-3 rounded-xl border bg-white p-4 shadow-sm"><span className={`hexa-kpi-icon hexa-kpi-icon-${card.tone} flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white`}><Icon size={23} strokeWidth={2.3}/></span><span className="min-w-0 flex-1"><span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">{card.title}</span><span className="mt-1 block break-words text-lg font-extrabold leading-tight text-[#071D36]">{card.value}</span><span className="mt-1 block text-[11px] font-semibold text-slate-500">{card.note}</span></span><Activity size={15} className="shrink-0 text-[#0799B8] opacity-70 transition-transform group-hover:-translate-y-0.5"/></Link>; })}</section>
        <section className="grid gap-6 xl:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold text-slate-900">Grafik Penjualan 7 Hari</h3><p className="mt-1 text-sm text-slate-500">Nilai transaksi per hari</p></div><span className="text-sm font-semibold">{canSales && !salesError ? money(days.reduce((sum, item) => sum + item.value, 0)) : "—"}</span></div>
            {canSales && !salesError ? <div className="mt-6 grid h-56 grid-cols-7 items-end gap-3 border-b border-slate-200 pb-2">{days.map((item) => <div key={item.key} className="flex h-full flex-col items-center justify-end gap-2"><span className="text-center text-[10px] text-slate-500">{item.value > 0 ? money(item.value) : "—"}</span><div className="flex w-full flex-1 items-end"><div title={item.label + ": " + money(item.value)} className="w-full rounded-t-md bg-blue-600" style={{ height: (item.value > 0 ? Math.max(4, item.value / maxSales * 100) : 0) + "%" }} /></div><span className="text-xs text-slate-500">{item.label}</span></div>)}</div> : <p className="mt-6 rounded-lg bg-slate-50 p-6 text-sm text-slate-500">{canSales ? "Data penjualan gagal dimuat." : "Akses data penjualan tidak tersedia."}</p>}
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h3 className="font-bold text-slate-900">Ringkasan Persediaan</h3><p className="mt-1 text-sm text-slate-500"></p><div className="mt-5 space-y-4"><div><p className="text-xs text-slate-500">Unit tersedia</p><p className="mt-1 text-2xl font-bold">{canInventory && !inventoryError ? number(totalAvailable) : "—"}</p></div><div><p className="text-xs text-slate-500">Total unit</p><p className="mt-1 text-xl font-semibold">{canInventory && !inventoryError ? number(totalOnHand) : "—"}</p></div><div><p className="text-xs text-slate-500">Nilai persediaan</p><p className="mt-1 text-lg font-semibold">{canInventory && !inventoryError ? money(totalValue) : "—"}</p></div><Link href="/inventory/balances" className="inline-flex text-sm font-semibold text-blue-700 hover:underline">Lihat saldo persediaan →</Link></div></div>
        </section>
        <section className="grid gap-6 xl:grid-cols-2">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h3 className="font-bold text-slate-900">Produk Stok Rendah</h3><p className="mt-1 text-sm text-slate-500">Di bawah batas minimum</p></div>{!canMaster || !canInventory ? <p className="p-5 text-sm text-slate-500">Akses Master Data dan Persediaan diperlukan.</p> : masterError || inventoryError ? <p className="p-5 text-sm text-red-700">Data stok rendah gagal dimuat.</p> : lowStock.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Tidak ada stok yang perlu diperhatikan.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-5 py-3">Produk</th><th className="px-5 py-3">Stok tersedia</th><th className="px-5 py-3">Batas minimum</th></tr></thead><tbody className="divide-y divide-slate-100">{lowStock.map((item) => <tr key={item.id}><td className="px-5 py-3"><p className="font-semibold">{item.product_name}</p><p className="text-xs text-slate-500">{item.sku}</p></td><td className="px-5 py-3 font-semibold text-amber-700">{number(item.available)}</td><td className="px-5 py-3">{number(item.minimum)}</td></tr>)}</tbody></table></div>}<div className="border-t border-slate-100 px-5 py-3"><Link href="/inventory/balances" className="text-sm font-semibold text-blue-700 hover:underline">Buka Stock Balance →</Link></div></div>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h3 className="font-bold text-slate-900">Slow-Moving</h3><p className="mt-1 text-sm text-slate-500">Tidak terjual lebih dari 5 hari</p></div>{!canMaster || !canSales ? <p className="p-5 text-sm text-slate-500">Akses Master Data dan Penjualan diperlukan.</p> : masterError || salesError ? <p className="p-5 text-sm text-red-700">Data perputaran produk gagal dimuat.</p> : slowMoving.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Tidak ada produk slow-moving.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-5 py-3">Produk</th><th className="px-5 py-3">Penjualan terakhir</th><th className="px-5 py-3">Hari tanpa penjualan</th></tr></thead><tbody className="divide-y divide-slate-100">{slowMoving.map((item) => <tr key={item.id}><td className="px-5 py-3"><p className="font-semibold">{item.product_name}</p><p className="text-xs text-slate-500">{item.sku}</p></td><td className="px-5 py-3">{item.last ? dateLabel(new Date(item.last)) : "Belum pernah tercatat"}</td><td className="px-5 py-3 font-semibold text-amber-700">{item.days === null ? "Belum ada" : number(item.days) + " hari"}</td></tr>)}</tbody></table></div>}<div className="border-t border-slate-100 px-5 py-3"><Link href="/sales" className="text-sm font-semibold text-blue-700 hover:underline">Buka Penjualan →</Link></div></div>
        </section>
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold text-slate-900">Rotasi Produk</h3><p className="mt-1 text-sm text-slate-500">Berdasarkan jumlah unit pada transaksi</p></div><Link href="/sales" className="text-sm font-semibold text-blue-700 hover:underline">Lihat transaksi →</Link></div>{!canSales || salesError ? <p className="mt-4 text-sm text-slate-500">Data penjualan tidak tersedia untuk menghitung perputaran.</p> : soldByProduct.size === 0 ? <p className="mt-4 text-sm text-slate-500">Belum ada data unit terjual.</p> : <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from(soldByProduct.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, quantity]) => <div key={id} className="rounded-lg border border-slate-200 bg-slate-50 p-4"><p className="text-sm font-semibold">{products.find((product) => product.id === id)?.product_name ?? "Produk"}</p><p className="mt-2 text-xl font-bold">{number(quantity)} unit</p><p className="text-xs text-slate-500">Unit terjual</p></div>)}</div>}</section>
        <footer className="pb-4 text-center text-xs text-slate-400">HEXA CORE</footer>
      </div>
    </main>
  </div>;
}

export default function Home() {
  return <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-slate-100"><p className="text-sm text-slate-500">Memuat Dashboard...</p></main>}><DashboardContent /></Suspense>;
}
