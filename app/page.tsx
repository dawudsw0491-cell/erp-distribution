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
    canInventory ? inventory.supabase.from("inventory_movements").select("id,movement_group_id,product_id,product_variant_id,warehouse_id,product_unit_id,movement_type,status,quantity_delta,inventory_status,source_reference_number,created_at").in("movement_type", ["transfer_in","transfer_out"]).order("created_at", { ascending: false }).limit(16) : Promise.resolve({ data: null, error: null }),
    canInventory ? inventory.supabase.from("stock_opname_sessions").select("id,opname_number,status,created_at,posted_at").order("created_at", { ascending: false }).limit(5) : Promise.resolve({ data: null, error: null }),
    dashboard.supabase.from("user_roles").select("roles(role_name,role_code)").eq("user_id", dashboard.user.id).maybeSingle(),
  ]);

  const movementRows = (recentMovementResult.data ?? []) as {id:string;movement_group_id:string|null;product_id:string;product_variant_id:string|null;warehouse_id:string;product_unit_id:string|null;movement_type:string;status:string;quantity_delta:number|string;inventory_status:string|null;source_reference_number:string|null;created_at:string}[];
  const movementProductIds=[...new Set(movementRows.map(row=>row.product_id).filter(Boolean))];
  const movementVariantIds=[...new Set(movementRows.map(row=>row.product_variant_id).filter((value):value is string=>Boolean(value)))];
  const movementWarehouseIds=[...new Set(movementRows.map(row=>row.warehouse_id).filter(Boolean))];
  const movementUnitIds=[...new Set(movementRows.map(row=>row.product_unit_id).filter((value):value is string=>Boolean(value)))];
  const [movementProductsResult,movementVariantsResult,movementWarehousesResult,movementUnitsResult,movementValuationsResult]=await Promise.all([
    canInventory&&movementProductIds.length?inventory.supabase.from("products").select("id,sku,product_name").in("id",movementProductIds):Promise.resolve({data:[],error:null}),
    canInventory&&movementVariantIds.length?inventory.supabase.from("product_variants").select("id,variant_sku,variant_name").in("id",movementVariantIds):Promise.resolve({data:[],error:null}),
    canInventory&&movementWarehouseIds.length?inventory.supabase.from("warehouses").select("id,warehouse_code,warehouse_name").in("id",movementWarehouseIds):Promise.resolve({data:[],error:null}),
    canInventory&&movementUnitIds.length?inventory.supabase.from("product_units").select("id,unit_code").in("id",movementUnitIds):Promise.resolve({data:[],error:null}),
    canInventory&&movementRows.length?inventory.supabase.from("inventory_valuation_logs").select("inventory_movement_id,average_cost_before,average_cost_after,inventory_value_delta").in("inventory_movement_id",movementRows.map(row=>row.id)):Promise.resolve({data:[],error:null}),
  ]);
  const movementUnitCodes=(movementUnitsResult.data??[]) as {id:string;unit_code:string}[];
  const movementUnitCodeMap=new Map(movementUnitCodes.map(row=>[row.id,row.unit_code]));
  const movementIdentifierResult=canInventory&&movementUnitIds.length?await inventory.supabase.from("product_unit_identifiers").select("product_unit_id,identifier_type,identifier_value").in("product_unit_id",movementUnitIds):{data:[],error:null};
  const movementIdentifierMap=new Map<string,string[]>();
  for(const identifier of (movementIdentifierResult.data??[]) as {product_unit_id:string;identifier_type:string;identifier_value:string}[]){const list=movementIdentifierMap.get(identifier.product_unit_id)??[];list.push(identifier.identifier_type+": "+identifier.identifier_value);movementIdentifierMap.set(identifier.product_unit_id,list);}
  const movementProductMap=new Map(((movementProductsResult.data??[]) as {id:string;sku:string;product_name:string}[]).map(row=>[row.id,row]));
  const movementVariantMap=new Map(((movementVariantsResult.data??[]) as {id:string;variant_sku:string;variant_name:string}[]).map(row=>[row.id,row]));
  const movementWarehouseMap=new Map(((movementWarehousesResult.data??[]) as {id:string;warehouse_code:string;warehouse_name:string}[]).map(row=>[row.id,row]));
  const movementValuationMap=new Map(((movementValuationsResult.data??[]) as {inventory_movement_id:string;average_cost_before:number|string;average_cost_after:number|string;inventory_value_delta:number|string}[]).map(row=>[row.inventory_movement_id,row]));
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
  const movementGroups=new Map<string,{out?:typeof movementRows[number];in?:typeof movementRows[number]}>();
  for(const row of movementRows){if(!row.movement_group_id)continue;const group=movementGroups.get(row.movement_group_id)??{};if(row.movement_type==="transfer_out")group.out=row;else if(row.movement_type==="transfer_in")group.in=row;movementGroups.set(row.movement_group_id,group);}
  notificationRows.push(...Array.from(movementGroups.entries()).flatMap(([groupId,pair])=>{
    const row=pair.out??pair.in;if(!row)return [];
    const product=movementProductMap.get(row.product_id),variant=row.product_variant_id?movementVariantMap.get(row.product_variant_id):undefined;
    const source=pair.out?movementWarehouseMap.get(pair.out.warehouse_id):undefined,destination=pair.in?movementWarehouseMap.get(pair.in.warehouse_id):undefined;
    const qty=Math.abs(Number(row.quantity_delta||0)),unitId=row.product_unit_id;
    const identifiers=unitId?movementIdentifierMap.get(unitId)??[]:[];
    const unitCost=pair.out?movementValuationMap.get(pair.out.id)?.average_cost_before:undefined;
    const unitCode=unitId?movementUnitCodeMap.get(unitId):undefined;
    const details=[
      {label:"Nomor transfer",value:row.source_reference_number||groupId},
      {label:"Gudang asal",value:source?source.warehouse_code+" · "+source.warehouse_name:"Tidak tersedia"},
      {label:"Gudang tujuan",value:destination?destination.warehouse_code+" · "+destination.warehouse_name:"Tidak tersedia"},
      {label:"Produk",value:[product?.sku,product?.product_name].filter(Boolean).join(" · ")||"Tidak tersedia"},
      {label:"SKU / Varian",value:[variant?.variant_sku,variant?.variant_name].filter(Boolean).join(" · ")||"Tidak tersedia"},
      {label:"Kuantitas dipindahkan",value:qty.toLocaleString("id-ID")+" unit"},
      {label:"IMEI / Serial",value:identifiers.length?identifiers.join(", "):(unitCode||"Tidak ada unit serial individual")},
      {label:"Harga pokok per unit",value:unitCost!==undefined?money(Number(unitCost)):"Tidak tersedia pada catatan valuasi"},
      {label:"Total nilai perpindahan",value:unitCost!==undefined?money(Number(unitCost)*qty):"Tidak tersedia pada catatan valuasi"},
      {label:"Status persediaan",value:row.inventory_status||"Tidak tersedia"},
      {label:"Status transfer",value:row.status},
    ];
    return [{id:"movement-"+groupId,title:"Perpindahan stok · "+(row.source_reference_number||groupId),detail:qty.toLocaleString("id-ID")+" unit · "+row.status,date:row.created_at,href:"/inventory/transfers",kind:"movement" as const,details}];
  }));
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
    <main className="hexa-dashboard-page flex min-h-screen min-w-0 flex-1 flex-col bg-[#F7FAFC]">
      <DashboardHeader profileName={dashboard.profile.full_name || dashboard.user.email || "Pengguna"} roleName={dashboardRoleName} notifications={notificationRows} />
      <div className="hexa-dashboard-content mx-auto w-full max-w-[1600px] flex-1 space-y-4 bg-[#F7FAFC] px-5 pb-5 pt-3 md:px-8 md:pb-8 md:pt-4">
        {(masterError || inventoryError || salesError) && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Sebagian data gagal dimuat. Nilai yang tidak tersedia tidak ditampilkan sebagai nol.</p>}
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card) => { const Icon = card.icon; return <Link key={card.title} href={card.href} className="hexa-kpi-card group flex min-w-0 items-center gap-3 rounded-xl border bg-white p-4 shadow-sm"><span className={`hexa-kpi-icon hexa-kpi-icon-${card.tone} flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white`}><Icon size={23} strokeWidth={2.3}/></span><span className="min-w-0 flex-1"><span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">{card.title}</span><span className="mt-1 block break-words text-lg font-extrabold leading-tight text-[#071D36]">{card.value}</span><span className="mt-1 block text-[11px] font-semibold text-slate-500">{card.note}</span></span><Activity size={15} className="shrink-0 text-[#0799B8] opacity-70 transition-transform group-hover:-translate-y-0.5"/></Link>; })}</section>
        <section className="grid gap-6 xl:grid-cols-3">
          <div className="hexa-dashboard-panel hexa-dashboard-chart rounded-xl border border-slate-200 p-5 shadow-sm xl:col-span-2"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold text-slate-900">Grafik Penjualan 7 Hari</h3><p className="mt-1 text-sm text-slate-500">Nilai transaksi per hari</p></div><span className="text-sm font-semibold">{canSales && !salesError ? money(days.reduce((sum, item) => sum + item.value, 0)) : "—"}</span></div>
            {canSales && !salesError ? <div className="mt-6 grid h-56 grid-cols-7 items-end gap-3 border-b border-slate-200 pb-2">{days.map((item) => <div key={item.key} className="flex h-full flex-col items-center justify-end gap-2"><span className="text-center text-[10px] text-slate-500">{item.value > 0 ? money(item.value) : "—"}</span><div className="flex w-full flex-1 items-end"><div title={item.label + ": " + money(item.value)} className="hexa-dashboard-sales-bar w-full rounded-t-md" style={{ height: (item.value > 0 ? Math.max(4, item.value / maxSales * 100) : 0) + "%" }} /></div><span className="text-xs text-slate-500">{item.label}</span></div>)}</div> : <p className="mt-6 rounded-lg bg-slate-50 p-6 text-sm text-slate-500">{canSales ? "Data penjualan gagal dimuat." : "Akses data penjualan tidak tersedia."}</p>}
          </div>
          <div className="hexa-dashboard-panel hexa-dashboard-inventory rounded-xl border border-slate-200 p-5 shadow-sm"><h3 className="font-bold text-slate-900">Ringkasan Persediaan</h3><p className="mt-1 text-sm text-slate-500"></p><div className="mt-5 space-y-4"><div><p className="text-xs text-slate-500">Unit tersedia</p><p className="mt-1 text-2xl font-bold">{canInventory && !inventoryError ? number(totalAvailable) : "—"}</p></div><div><p className="text-xs text-slate-500">Total unit</p><p className="mt-1 text-xl font-semibold">{canInventory && !inventoryError ? number(totalOnHand) : "—"}</p></div><div><p className="text-xs text-slate-500">Nilai persediaan</p><p className="mt-1 text-lg font-semibold">{canInventory && !inventoryError ? money(totalValue) : "—"}</p></div><Link href="/inventory/balances" className="inline-flex text-sm font-semibold text-blue-700 hover:underline">Lihat saldo persediaan →</Link></div></div>
        </section>
        <section className="grid gap-6 xl:grid-cols-2">
          <div className="hexa-dashboard-panel hexa-dashboard-list rounded-xl border border-slate-200 p-5 shadow-sm"><div className="mb-3"><h3 className="font-bold text-slate-900">Produk Stok Rendah</h3><p className="mt-1 text-sm text-slate-500">Di bawah batas minimum</p></div>{!canMaster || !canInventory ? <p className="py-4 text-sm text-slate-600">Akses Master Data dan Persediaan diperlukan.</p> : masterError || inventoryError ? <p className="py-4 text-sm font-semibold text-red-700">Data stok rendah gagal dimuat.</p> : lowStock.length === 0 ? <p className="py-5 text-sm text-slate-700">Tidak ada stok yang perlu diperhatikan.</p> : <div className="divide-y divide-slate-300">{lowStock.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="font-bold text-slate-900">{item.product_name}</p><p className="mt-0.5 text-xs font-medium text-slate-600">{item.sku}</p></div><div className="shrink-0 text-right"><p className="text-sm font-bold text-slate-900">{number(item.available)} unit</p><p className="text-xs text-slate-600">Minimum {number(item.minimum)}</p></div></div>)}</div>}<div className="mt-3 border-t border-slate-300 pt-3"><Link href="/inventory/balances" className="text-sm font-bold text-blue-800 underline underline-offset-2">Buka Stock Balance →</Link></div></div>
          <div className="hexa-dashboard-panel hexa-dashboard-list rounded-xl border border-slate-200 p-5 shadow-sm"><div className="mb-3"><h3 className="font-bold text-slate-900">Slow-Moving</h3><p className="mt-1 text-sm text-slate-500">Tidak terjual lebih dari 5 hari</p></div>{!canMaster || !canSales ? <p className="py-4 text-sm text-slate-600">Akses Master Data dan Penjualan diperlukan.</p> : masterError || salesError ? <p className="py-4 text-sm font-semibold text-red-700">Data perputaran produk gagal dimuat.</p> : slowMoving.length === 0 ? <p className="py-5 text-sm text-slate-700">Tidak ada produk slow-moving.</p> : <div className="divide-y divide-slate-300">{slowMoving.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="font-bold text-slate-900">{item.product_name}</p><p className="mt-0.5 text-xs font-medium text-slate-600">{item.sku}</p></div><div className="shrink-0 text-right"><p className="text-sm font-bold text-slate-900">{item.last ? dateLabel(new Date(item.last)) : "Belum pernah tercatat"}</p><p className="text-xs font-semibold text-amber-800">{item.days === null ? "Belum ada penjualan" : number(item.days) + " hari tanpa penjualan"}</p></div></div>)}</div>}<div className="mt-3 border-t border-slate-300 pt-3"><Link href="/sales" className="text-sm font-bold text-blue-800 underline underline-offset-2">Buka Penjualan →</Link></div></div>
        </section>
        <section className="hexa-dashboard-panel hexa-dashboard-rotation rounded-xl border border-slate-200 p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold text-slate-900">Rotasi Produk</h3><p className="mt-1 text-sm text-slate-500">Berdasarkan jumlah unit pada transaksi</p></div><Link href="/sales" className="text-sm font-semibold text-blue-700 hover:underline">Lihat transaksi →</Link></div>{!canSales || salesError ? <p className="mt-4 text-sm text-slate-500">Data penjualan tidak tersedia untuk menghitung perputaran.</p> : soldByProduct.size === 0 ? <p className="mt-4 text-sm text-slate-500">Belum ada data unit terjual.</p> : <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from(soldByProduct.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, quantity]) => <div key={id} className="rounded-lg border border-slate-200 bg-slate-50 p-4"><p className="text-sm font-semibold">{products.find((product) => product.id === id)?.product_name ?? "Produk"}</p><p className="mt-2 text-xl font-bold">{number(quantity)} unit</p><p className="text-xs text-slate-500">Unit terjual</p></div>)}</div>}</section>
        <footer className="pb-4 text-center text-xs text-slate-400">HEXA CORE</footer>
      </div>
    </main>
  </div>;
}

export default function Home() {
  return <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-slate-100"><p className="text-sm text-slate-500">Memuat Dashboard...</p></main>}><DashboardContent /></Suspense>;
}
