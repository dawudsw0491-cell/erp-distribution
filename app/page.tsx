import { Suspense } from "react";
import { Activity, ShieldCheck, UserRound, BarChart3, ShoppingCart, Package, Boxes, Search, Bell } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import ErpSidebar from "@/components/layout/erp-sidebar";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import DashboardClock from "@/components/layout/dashboard-clock";

type Product = { id: string; sku: string; product_name: string; minimum_stock: number | null; is_active: boolean };
type Balance = { product_id: string | null; warehouse_id: string; available_quantity: number | string | null; on_hand_quantity: number | string | null; inventory_value: number | string | null };
type SalesOrder = { id: string; sales_order_number: string; order_date: string; status: string; subtotal: number | string | null; sales_order_items?: { product_id: string; quantity: number | string }[] };

const number = (value: number) => Number(value || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 });
const money = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value || 0);
const dateLabel = (value: Date) => new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short" }).format(value);
const dayStart = (value: Date) => { const date = new Date(value); date.setHours(0, 0, 0, 0); return date; };

async function DashboardContent() {
  await connection();
  const [dashboard, master, inventory, sales] = await Promise.all([
    getAuthorizationContext("dashboard.view"),
    getAuthorizationContext("master.view"),
    getAuthorizationContext("inventory.view"),
    getAuthorizationContext("sales.view"),
  ]);
  if (!dashboard.user) redirect("/login");
  if (!dashboard.profile || !dashboard.authorized) return <main className="flex min-h-screen items-center justify-center bg-slate-100"><p className="rounded-xl border bg-white p-8">Akses Dashboard ditolak.</p></main>;

  const canMaster = Boolean(master.user && master.profile && master.authorized);
  const canInventory = Boolean(inventory.user && inventory.profile && inventory.authorized);
  const canSales = Boolean(sales.user && sales.profile && sales.authorized);
  const now = new Date();
  const today = dayStart(now);
  const dateKey = (value: Date) => value.toISOString().slice(0, 10);
  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

  const [productResult, balanceResult, salesHistoryResult, salesWeekResult] = await Promise.all([
    canMaster ? master.supabase.from("products").select("id,sku,product_name,minimum_stock,is_active").eq("is_active", true).order("product_name").limit(2000) : Promise.resolve({ data: null, error: null }),
    canInventory ? inventory.supabase.from("inventory_balances").select("product_id,available_quantity,on_hand_quantity,inventory_value").limit(5000) : Promise.resolve({ data: null, error: null }),
    canSales ? sales.supabase.from("sales_orders").select("id,order_date,status,subtotal,sales_order_items(product_id,quantity)").in("status", ["confirmed", "partially_delivered", "delivered", "partially_returned"]).order("order_date", { ascending: false }).limit(2000) : Promise.resolve({ data: null, error: null }),
    canSales ? sales.supabase.from("sales_orders").select("id,order_date,subtotal").in("status", ["confirmed", "partially_delivered", "delivered", "partially_returned", "returned"]).gte("order_date", dateKey(sevenDaysAgo)).lte("order_date", dateKey(today)).order("order_date", { ascending: true }).limit(2000) : Promise.resolve({ data: null, error: null }),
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
  const todayOrders = salesWeek.filter((order) => order.order_date === dateKey(today));
  const todaySales = todayOrders.reduce((sum, order) => sum + Number(order.subtotal ?? 0), 0);

  const cards = [
    { title: "Omzet Hari Ini", value: canSales ? (salesError ? "Gagal dimuat" : money(todaySales)) : "—", note: "Nilai transaksi hari ini", href: "/sales", icon: BarChart3, tone: "cyan" },
    { title: "Penjualan", value: canSales ? (salesError ? "Gagal dimuat" : number(todayOrders.length) + " Transaksi") : "—", note: "Transaksi tercatat hari ini", href: "/sales", icon: ShoppingCart, tone: "blue" },
    { title: "Produk Aktif", value: canMaster ? (masterError ? "Gagal dimuat" : number(products.length)) : "—", note: "Produk terdaftar", href: "/master-data", icon: Package, tone: "teal" },
    { title: "Stok Aktif", value: canInventory ? (inventoryError ? "Gagal dimuat" : number(totalAvailable) + " Unit") : "—", note: "Unit tersedia", href: "/inventory/balances", icon: Boxes, tone: "navy" },
  ];

  return <div className="min-h-screen bg-slate-100 text-slate-800 md:flex">
    <ErpSidebar activePath="/" />
    <main className="min-w-0 flex-1">
      <header className="hexa-dashboard-header relative px-5 py-3 md:px-8">
        <div className="flex items-center justify-end gap-3 border-b border-white/15 pb-3">
          <div className="hexa-dashboard-search flex h-9 w-full max-w-[280px] items-center gap-2 rounded-lg border border-slate-300/70 bg-white px-3 text-slate-500 shadow-sm">
            <Search size={15} className="shrink-0 text-[#0756A5]" />
            <span className="truncate text-[11px] font-medium">Cari menu, transaksi, atau data...</span>
          </div>
          <span aria-label="Notifikasi" title="Notifikasi" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white">
            <Bell size={17} strokeWidth={2.1} />
          </span>
          <div className="flex shrink-0 items-center gap-2 border-l border-white/20 pl-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0879C9] text-white shadow-sm"><UserRound size={18} strokeWidth={2.4} /></span>
            <div className="min-w-[72px] leading-tight">
              <p className="text-[9px] font-semibold text-slate-200">Owner</p>
              <p className="text-[10px] font-bold text-white">HEXA CORE</p>
            </div>
            <ShieldCheck size={14} className="text-[#08C5E8]" aria-label="Akun terverifikasi" />
          </div>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4 pt-3">
          <div className="min-w-0 flex items-center gap-3">
            <span className="hexa-dashboard-title-mark" aria-hidden="true" />
            <div>
              <h1 className="hexa-dashboard-title text-lg font-extrabold uppercase tracking-tight">Dashboard</h1>
              <p className="mt-0.5 text-xs font-medium text-slate-200">Monitoring operasional, persediaan, dan kinerja penjualan HEXA CORE.</p>
            </div>
          </div>
          <DashboardClock />
        </div>
      </header>
      <div className="mx-auto max-w-[1600px] space-y-6 p-5 md:p-8">
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-bold text-slate-900">Ringkasan Operasional</h2><p className="mt-1 text-sm text-slate-500">Pantau penjualan, persediaan, dan pergerakan produk dalam satu tampilan.</p></div>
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
