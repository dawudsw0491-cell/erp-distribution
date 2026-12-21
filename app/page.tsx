import { Suspense } from "react";
import { Activity, BarChart3, ShoppingCart, Package, Boxes } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import ErpSidebar from "@/components/layout/erp-sidebar";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import DashboardHeader, { type DashboardNotification } from "@/components/layout/dashboard-header";

type Product = { id: string; sku: string; product_name: string; minimum_stock: number | null; is_active: boolean };
type Balance = { product_id: string | null; warehouse_id: string; available_quantity: number | string | null; reserved_quantity?: number | string | null; quarantine_quantity?: number | string | null; damaged_quantity?: number | string | null; repair_quantity?: number | string | null; inventory_value: number | string | null };
type SalesOrder = { id: string; sales_order_number: string; order_date: string; status: string; created_at: string };
type PostedSaleMovement = { product_id: string; quantity_delta: number | string; posted_at: string | null };
type PostedDelivery = { id: string; delivery_date: string; delivery_order_items?: { quantity: number | string; sales_order_items?: { unit_price: number | string | null } | { unit_price: number | string | null }[] | null }[] };

const number = (value: number) => Number(value || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 });
const money = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value || 0);
const dateLabel = (value: Date) => new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", timeZone: "UTC" }).format(value);
const dateKey = (value: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(value);
const shiftDateKey = (key: string, days: number) => {
  const [year, month, day] = key.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day + days));
  return [value.getUTCFullYear(), String(value.getUTCMonth() + 1).padStart(2, "0"), String(value.getUTCDate()).padStart(2, "0")].join("-");
};
const dateKeyOrdinal = (key: string) => Date.parse(key + "T00:00:00.000Z");

async function fetchAllRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<{ data: T[] | null; error: unknown }> {
  const rows: T[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) return { data: null, error };
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return { data: rows, error: null };
}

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
  const todayKey = dateKey(now);
  const sevenDaysAgoKey = shiftDateKey(todayKey, -6);

  const [productResult, balanceResult, salesHistoryResult, salesWeekResult, recentSalesResult, recentPurchaseResult, recentReceiptResult, recentMovementResult, recentOpnameResult, roleResult, customerCountResult, deliveryOrderCountResult, recentReturnResult, recentQcResult] = await Promise.all([
    canMaster ? fetchAllRows((from, to) => master.supabase.from("products").select("id,sku,product_name,minimum_stock,is_active").eq("is_active", true).order("product_name").range(from, to)) : Promise.resolve({ data: null, error: null }),
    canInventory ? fetchAllRows((from, to) => inventory.supabase.from("inventory_balances").select("product_id,available_quantity,reserved_quantity,quarantine_quantity,damaged_quantity,repair_quantity,inventory_value,warehouse_id").range(from, to)) : Promise.resolve({ data: null, error: null }),
    canSales ? fetchAllRows((from, to) => sales.supabase.from("inventory_movements").select("product_id,quantity_delta,posted_at").eq("movement_type", "sale").eq("status", "posted").order("posted_at", { ascending: false }).range(from, to)) : Promise.resolve({ data: null, error: null }),
    canSales ? fetchAllRows((from, to) => sales.supabase.from("delivery_orders").select("id,delivery_date,delivery_order_items(quantity,sales_order_items(unit_price))").eq("status", "posted").gte("delivery_date", sevenDaysAgoKey).lte("delivery_date", todayKey).order("delivery_date", { ascending: true }).range(from, to)) : Promise.resolve({ data: null, error: null }),
    canSales ? sales.supabase.from("sales_orders").select("id,sales_order_number,status,order_date,created_at").order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: null, error: null }),
    canPurchasing ? purchasing.supabase.from("purchase_orders").select("id,po_number,status,order_date,created_at").order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: null, error: null }),
    canPurchasing ? purchasing.supabase.from("goods_receipts").select("id,receipt_number,status,receipt_date,posted_at,created_at").order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: null, error: null }),
    canInventory ? inventory.supabase.from("inventory_movements").select("id,movement_group_id,product_id,product_variant_id,warehouse_id,product_unit_id,movement_type,status,quantity_delta,inventory_status,source_reference_number,created_at").in("movement_type", ["transfer_in","transfer_out"]).order("created_at", { ascending: false }).limit(16) : Promise.resolve({ data: null, error: null }),
    canInventory ? inventory.supabase.from("stock_opname_sessions").select("id,opname_number,status,created_at,posted_at").order("created_at", { ascending: false }).limit(5) : Promise.resolve({ data: null, error: null }),
    dashboard.supabase.from("user_roles").select("roles(role_name,role_code)").eq("user_id", dashboard.user.id).maybeSingle(),
    canMaster ? master.supabase.from("customers").select("id", { count: "exact", head: true }) : Promise.resolve({ count: null, error: null }),
    canSales ? sales.supabase.from("delivery_orders").select("id", { count: "exact", head: true }).eq("status", "posted") : Promise.resolve({ count: null, error: null }),
    canSales ? sales.supabase.from("sales_returns").select("id,return_number,status,return_type,created_at,posted_at").eq("return_type", "customer").order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: null, error: null }),
    canInventory ? inventory.supabase.from("inventory_movements").select("id,source_reference_number,created_at,product_unit_id").eq("movement_type", "status_change").eq("source_reference_type", "sales_return_qc").eq("status", "posted").order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: null, error: null }),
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
  const salesHistory = (salesHistoryResult.data ?? []) as PostedSaleMovement[];
  const salesWeek = (salesWeekResult.data ?? []) as PostedDelivery[];
  const masterError = Boolean(productResult.error);
  const inventoryError = Boolean(balanceResult.error || warehouseScopeError || recentQcResult.error);
  const salesError = Boolean(salesHistoryResult.error || salesWeekResult.error || recentReturnResult.error);

  const stockByProduct = new Map<string, number>();
  for (const row of balances) {
    if (row.product_id) stockByProduct.set(row.product_id, (stockByProduct.get(row.product_id) ?? 0) + Number(row.available_quantity ?? 0));
  }
  const totalAvailable = balances.reduce((sum, row) => sum + Number(row.available_quantity ?? 0), 0);
  const totalValue = balances.reduce((sum, row) => sum + Number(row.inventory_value ?? 0), 0);

  const lowStock = products.map((product) => ({
    ...product,
    available: stockByProduct.get(product.id) ?? 0,
    minimum: Number(product.minimum_stock ?? 0),
  })).filter((product) => product.minimum > 0 && product.available <= product.minimum)
    .sort((a, b) => a.available - b.available).slice(0, 8);

  const lastSale = new Map<string, string>();
  const soldByProduct = new Map<string, number>();
  for (const movement of salesHistory) {
    if (!movement.product_id || !movement.posted_at) continue;
    const previous = lastSale.get(movement.product_id);
    if (!previous || movement.posted_at > previous) lastSale.set(movement.product_id, movement.posted_at);
    soldByProduct.set(movement.product_id, (soldByProduct.get(movement.product_id) ?? 0) + Math.abs(Number(movement.quantity_delta ?? 0)));
  }
  const slowMoving = products.map((product) => {
    const last = lastSale.get(product.id);
    const lastKey = last ? dateKey(new Date(last)) : null;
    const days = lastKey ? Math.max(0, Math.floor((dateKeyOrdinal(todayKey) - dateKeyOrdinal(lastKey)) / 86400000)) : null;
    return { ...product, last, days };
  }).filter((product) => product.days === null || product.days > 5)
    .sort((a, b) => (b.days ?? 99999) - (a.days ?? 99999)).slice(0, 8);

  const days = Array.from({ length: 7 }, (_, index) => {
    const key = shiftDateKey(sevenDaysAgoKey, index);
    const labelDate = new Date(key + "T00:00:00.000Z");
    return { key, label: dateLabel(labelDate), value: salesWeek.filter((delivery) => delivery.delivery_date === key).reduce((sum, delivery) => sum + (delivery.delivery_order_items ?? []).reduce((lineSum, line) => {
        const relation = line.sales_order_items;
        const item = Array.isArray(relation) ? relation[0] : relation;
        return lineSum + Number(line.quantity ?? 0) * Number(item?.unit_price ?? 0);
      }, 0), 0) };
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
  notificationRows.push(...((recentReturnResult.data ?? []) as {id:string;return_number:string;status:string;created_at:string;posted_at:string|null}[]).map((row) => ({
    id: "customer-return-" + row.id,
    title: "Retur pelanggan · " + row.return_number,
    detail: "Status retur: " + row.status.replaceAll("_", " "),
    date: row.posted_at || row.created_at,
    href: "/returns/" + row.id,
    kind: "movement" as const,
  })));
  notificationRows.push(...((recentQcResult.data ?? []) as {id:string;source_reference_number:string|null;created_at:string;product_unit_id:string|null}[]).map((row) => ({
    id: "return-qc-" + row.id,
    title: "QC retur selesai · " + (row.source_reference_number || row.id),
    detail: "Unit Product " + (row.product_unit_id ? "telah dipindahkan ke Available." : "diperiksa."),
    date: row.created_at,
    href: "/inventory/movements",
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
  const todaySales = days.find((item) => item.key === todayKey)?.value ?? 0;
  const todaySoldUnits = salesWeek.filter((delivery) => delivery.delivery_date === todayKey).reduce((sum,delivery) => sum + (delivery.delivery_order_items ?? []).reduce((lineSum,line) => lineSum + Number(line.quantity ?? 0),0),0);

  const totalProducts = products.length;
  const totalCustomers = customerCountResult.count ?? 0;
  const totalDeliveryOrders = deliveryOrderCountResult.count ?? 0;
  const reservedTotal = balances.reduce((sum, row) => sum + Number(row.reserved_quantity ?? 0), 0);
  const quarantineTotal = balances.reduce((sum, row) => sum + Number(row.quarantine_quantity ?? 0), 0);
  const availableTotal = balances.reduce((sum, row) => sum + Number(row.available_quantity ?? 0), 0);
  const damagedTotal = balances.reduce((sum, row) => sum + Number(row.damaged_quantity ?? 0), 0);
  const repairTotal = balances.reduce((sum, row) => sum + Number(row.repair_quantity ?? 0), 0);
  const stockCompositionTotal = availableTotal + reservedTotal + quarantineTotal + damagedTotal + repairTotal;
  const fastMoving = Array.from(soldByProduct.entries()).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([id,quantity])=>({product:products.find(p=>p.id===id),quantity})).filter(item=>item.product);
  const chartPoints = days.map((item,index)=>({ ...item, x: 24 + index * 52, y: 154 - (item.value / maxSales) * 118 }));
  const chartLine = chartPoints.map(point=>point.x+","+point.y).join(" ");
  const chartArea = "24,154 "+chartLine+" 336,154";
  const stockPercent = (value:number) => stockCompositionTotal > 0 ? (value / stockCompositionTotal) * 100 : 0;
  const cards = [
    { title: "Omzet Penjualan", value: canSales && !salesError ? money(todaySales) : "—", note: canSales && !salesError ? "Omzet hari ini · " + number(todaySoldUnits) + " unit terjual" : "Data penjualan tidak tersedia", icon: BarChart3 },
    { title: "Total Barang", value: canMaster && !masterError ? number(totalProducts) + " SKU" : "—", note: "Produk aktif", icon: Package },
    { title: "Total DO", value: canSales && !deliveryOrderCountResult.error ? number(totalDeliveryOrders) : "—", note: "Delivery Order tercatat", icon: ShoppingCart },
    { title: "Total Pelanggan", value: canMaster && !customerCountResult.error ? number(totalCustomers) : "—", note: "Pelanggan terdaftar", icon: Boxes },
  ];

  return <div className="flex min-h-screen bg-white text-slate-800 md:flex">
    <ErpSidebar activePath="/" />
    <main className="hexa-dashboard-page flex min-h-screen min-w-0 flex-1 flex-col bg-white">
      <DashboardHeader profileName={dashboard.profile.full_name || "-"} roleName={dashboardRoleName} notifications={notificationRows} />
      <div className="hexa-dashboard-content mx-auto w-full max-w-[1600px] flex-1 space-y-4 px-5 pb-6 pt-4 md:px-8">
        {(masterError || inventoryError || salesError || customerCountResult.error || deliveryOrderCountResult.error) && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Sebagian data dashboard gagal dimuat. Data yang tidak tersedia ditampilkan sebagai tanda strip.</p>}
        <div><h1 className="text-xl font-bold text-[#071D36]">Dashboard Operasional</h1><p className="mt-1 text-xs font-medium text-slate-500">Ringkasan aktivitas, penjualan, persediaan, dan performa distribusi.</p></div>
        <section id="dashboard-kpi-cards" className="grid grid-cols-2 gap-2 border-0 bg-white shadow-none outline-none sm:gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card) => { const Icon = card.icon; return <div key={card.title} className="hexa-dashboard-kpi-card flex min-w-0 items-center gap-3 rounded-xl border p-4 text-white transition-none"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10"><Icon size={21} className="!text-white" color="#FFFFFF" stroke="#FFFFFF" strokeWidth={2.2}/></span><span className="min-w-0"><span className="block text-[11px] font-bold !text-white" style={{ color: "#FFFFFF" }}>{card.title}</span><span className="mt-1 block truncate text-lg font-bold !text-white" style={{ color: "#FFFFFF" }}>{card.value}</span><span className="mt-1 block text-[10px] font-semibold !text-white" style={{ color: "#FFFFFF" }}>{card.note}</span></span></div>; })}</section>
        <section className="grid gap-4 xl:grid-cols-5">
          <div className="hexa-dashboard-panel rounded-xl border border-[#DCE5F0] bg-white p-4 shadow-sm xl:col-span-3">
            <div className="flex items-start justify-between"><div><h2 className="text-sm font-bold text-[#071D36]">Penjualan 7 Hari Terakhir</h2><p className="mt-1 text-[11px] text-slate-500">Omzet dari Delivery Order yang sudah diposting</p></div><span className="text-xs font-bold text-[#0B3A7A]">{canSales&&!salesError?money(days.reduce((sum,item)=>sum+item.value,0)):"—"}</span></div>
            {canSales&&!salesError ? <div className="mt-3"><svg viewBox="0 0 360 190" className="h-48 w-full" role="img" aria-label="Grafik omzet penjualan tujuh hari"><defs><linearGradient id="dashboardSalesFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#2D8CFA" stopOpacity=".35"/><stop offset="100%" stopColor="#2D8CFA" stopOpacity=".03"/></linearGradient></defs>{[35,75,115,154].map(y=><line key={y} x1="24" x2="336" y1={y} y2={y} stroke="#E6EDF5" strokeDasharray="3 4"/>)}<polygon points={chartArea} fill="url(#dashboardSalesFill)"/><polyline points={chartLine} fill="none" stroke="#1677E8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>{chartPoints.map(point=><g key={point.key}><circle cx={point.x} cy={point.y} r="3.5" fill="#1677E8" stroke="white" strokeWidth="1.5"/><text x={point.x} y="177" textAnchor="middle" fontSize="9" fill="#64748B">{point.label}</text></g>)}</svg></div> : <p className="mt-5 py-10 text-center text-sm text-slate-500">Data penjualan tidak tersedia.</p>}
          </div>
          <div className="hexa-dashboard-panel rounded-xl border border-[#DCE5F0] bg-white p-4 shadow-sm xl:col-span-2">
            <h2 className="text-sm font-bold text-[#071D36]">Komposisi Stok</h2><p className="mt-1 text-[11px] text-slate-500">Distribusi status unit persediaan</p>
            {canInventory&&!inventoryError ? <div className="mt-4 flex flex-wrap items-center justify-center gap-5"><div className="relative h-36 w-36 shrink-0 rounded-full border border-white/70" style={{background:stockCompositionTotal>0?`radial-gradient(ellipse at 34% 12%, rgba(255,255,255,.78) 0%, rgba(255,255,255,.28) 16%, transparent 38%), radial-gradient(ellipse at 68% 88%, rgba(3,48,122,.28) 0%, transparent 48%), conic-gradient(#2878E8 0 ${stockPercent(availableTotal)}%, #22C5D8 ${stockPercent(availableTotal)}% ${stockPercent(availableTotal+reservedTotal)}%, #8B5CF6 ${stockPercent(availableTotal+reservedTotal)}% ${stockPercent(availableTotal+reservedTotal+quarantineTotal)}%, #F59E0B ${stockPercent(availableTotal+reservedTotal+quarantineTotal)}% ${stockPercent(availableTotal+reservedTotal+quarantineTotal+damagedTotal)}%, #64748B ${stockPercent(availableTotal+reservedTotal+quarantineTotal+damagedTotal)}% 100%)`:"#E2E8F0",boxShadow:"0 8px 22px rgba(40,120,232,.22), inset 0 2px 4px rgba(255,255,255,.72), inset 0 -4px 8px rgba(7,29,54,.18)",border:"1px solid rgba(255,255,255,.92)"}}><div className="absolute inset-5 flex flex-col items-center justify-center rounded-full border border-white/80" style={{background:"rgba(255,255,255,.97)",backdropFilter:"blur(3px)",WebkitBackdropFilter:"blur(3px)",border:"1px solid rgba(255,255,255,.96)",boxShadow:"inset 0 2px 7px rgba(255,255,255,.98), inset 0 -2px 5px rgba(40,80,120,.035), 0 1px 5px rgba(7,29,54,.055)"}}><strong className="text-lg text-[#071D36]">{number(stockCompositionTotal)}</strong><span className="text-[10px] text-slate-500">Total unit</span></div></div><div className="min-w-[130px] space-y-3 text-xs"><div className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-[#2878E8]"/><span className="flex-1 text-slate-600">Ready Stock</span><b>{stockPercent(availableTotal).toFixed(1)}%</b></div><div className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-[#22C5D8]"/><span className="flex-1 text-slate-600">Stok Reserved</span><b>{stockPercent(reservedTotal).toFixed(1)}%</b></div><div className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-[#8B5CF6]"/><span className="flex-1 text-slate-600">Karantina</span><b>{stockPercent(quarantineTotal).toFixed(1)}%</b></div><div className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]"/><span className="flex-1 text-slate-600">Rusak</span><b>{stockPercent(damagedTotal).toFixed(1)}%</b></div><div className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-[#64748B]"/><span className="flex-1 text-slate-600">Perbaikan</span><b>{stockPercent(repairTotal).toFixed(1)}%</b></div></div></div> : <p className="py-10 text-center text-sm text-slate-500">Data persediaan tidak tersedia.</p>}
          </div>
        </section>
        <section id="dashboard-ops-tables" className="grid gap-4 xl:grid-cols-3">
          <div className="hexa-dashboard-bottom-card hexa-dashboard-uniform-table-card flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#DCE5F0] bg-white shadow-sm"><div className="border-b border-[#E7EDF5] px-4 py-3"><h2 className="text-sm font-bold text-[#071D36]">Barang Fast-Moving</h2><p className="mt-1 text-[11px] text-slate-500">Produk dengan unit penjualan tertinggi</p></div><div className="hexa-dashboard-bottom-table-wrap min-w-0 flex-1 overflow-x-auto"><table className="hexa-dashboard-bottom-table w-full text-left text-xs"><colgroup><col style={{ width: "8%" }}/><col style={{ width: "62%" }}/><col style={{ width: "30%" }}/></colgroup><thead className="bg-[#164B78] text-white"><tr><th className="px-2 py-2 text-center">No</th><th className="px-2 py-2 text-center">Nama Produk</th><th className="px-2 py-2 text-center">Terjual</th></tr></thead><tbody>{!canSales||!canMaster||salesError||masterError?<tr><td colSpan={3} className="px-2 py-5 text-center text-slate-500">Data tidak tersedia.</td></tr>:fastMoving.length===0?<tr><td colSpan={3} className="px-2 py-5 text-center text-slate-500">Belum ada penjualan.</td></tr>:fastMoving.map((item,index)=><tr key={item.product!.id} className="border-t border-slate-100"><td className="px-2 py-2 text-center">{index+1}</td><td className="px-2 py-2 text-center"><b className="block text-slate-800">{item.product!.product_name}</b><span className="text-[10px] text-slate-500">{item.product!.sku}</span></td><td className="px-2 py-2 text-center font-bold text-[#0B3978]">{number(item.quantity)}</td></tr>)}</tbody></table></div></div>
          <div className="hexa-dashboard-bottom-card hexa-dashboard-uniform-table-card flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#DCE5F0] bg-white shadow-sm"><div className="border-b border-[#E7EDF5] px-4 py-3"><h2 className="text-sm font-bold text-[#071D36]">Peringatan Stok</h2><p className="mt-1 text-[11px] text-slate-500">Produk mencapai atau di bawah stok minimum</p></div><div className="hexa-dashboard-bottom-table-wrap min-w-0 flex-1 overflow-x-auto"><table className="hexa-dashboard-bottom-table w-full text-left text-xs"><colgroup><col style={{ width: "8%" }}/><col style={{ width: "57%" }}/><col style={{ width: "35%" }}/></colgroup><thead className="bg-[#164B78] text-white"><tr><th className="px-2 py-2 text-center">No</th><th className="px-2 py-2 text-center">Nama Produk</th><th className="px-2 py-2 text-center">Saldo</th></tr></thead><tbody>{!canMaster||!canInventory||masterError||inventoryError?<tr><td colSpan={3} className="px-2 py-5 text-center text-slate-500">Data tidak tersedia.</td></tr>:lowStock.length===0?<tr><td colSpan={3} className="px-2 py-5 text-center text-slate-500">Tidak ada peringatan stok.</td></tr>:lowStock.slice(0,5).map((item,index)=><tr key={item.id} className="border-t border-slate-100"><td className="px-2 py-2 text-center">{index+1}</td><td className="px-2 py-2 text-center"><b className="block text-slate-800">{item.product_name}</b><span className="text-[10px] text-slate-500">{item.sku}</span></td><td className="px-2 py-2 text-center"><span className="rounded bg-red-100 px-2 py-1 font-bold text-red-700">{number(item.available)}</span></td></tr>)}</tbody></table></div></div>
          <div className="hexa-dashboard-bottom-card hexa-dashboard-uniform-table-card flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#DCE5F0] bg-white shadow-sm"><div className="border-b border-[#E7EDF5] px-4 py-3"><h2 className="text-sm font-bold text-[#071D36]">Tidak Laku {'>'}5 Hari</h2><p className="mt-1 text-[11px] text-slate-500">Produk tanpa penjualan posted selama lebih dari 5 hari</p></div><div className="hexa-dashboard-bottom-table-wrap min-w-0 flex-1 overflow-x-auto"><table className="hexa-dashboard-bottom-table w-full text-left text-xs"><colgroup><col style={{ width: "8%" }}/><col style={{ width: "62%" }}/><col style={{ width: "30%" }}/></colgroup><thead className="bg-[#164B78] text-white"><tr><th className="px-2 py-2 text-center">No</th><th className="px-2 py-2 text-center">Nama Produk</th><th className="px-2 py-2 text-center">Hari</th></tr></thead><tbody>{!canMaster||!canSales||masterError||salesError?<tr><td colSpan={3} className="px-2 py-5 text-center text-slate-500">Data tidak tersedia.</td></tr>:slowMoving.length===0?<tr><td colSpan={3} className="px-2 py-5 text-center text-slate-500">Semua produk masih memiliki pergerakan.</td></tr>:slowMoving.slice(0,5).map((item,index)=><tr key={item.id} className="border-t border-slate-100"><td className="px-2 py-2 text-center">{index+1}</td><td className="px-2 py-2 text-center"><b className="block text-slate-800">{item.product_name}</b><span className="text-[10px] text-slate-500">{item.sku}</span></td><td className="px-2 py-2 text-center font-bold text-amber-700">{item.days===null?"—":number(item.days)}</td></tr>)}</tbody></table></div></div>
        </section>
        <footer className="hexa-dashboard-footer flex flex-col items-center justify-center gap-1 pb-3 pt-3 text-center"><span className="text-[11px] font-extrabold tracking-wide text-slate-500">Powered by Hexa Core</span><span className="text-[10px] font-semibold tracking-wide text-slate-400">• Dynamic System Workflow •</span></footer>
      </div>
    </main>
  </div>;
}

export default function Home() {
  return <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-slate-100"><p className="text-sm text-slate-500">Memuat Dashboard...</p></main>}><DashboardContent /></Suspense>;
}
