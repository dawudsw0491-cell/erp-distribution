import { Suspense } from "react";
import Link from "next/link";
import RealtimeFilterBar from "@/components/filters/realtime-filter-bar";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import ErpSidebar from "@/components/layout/erp-sidebar";
import StockBalanceRealtime from "@/app/inventory/stock-balance-realtime";
import { getAuthorizationContext } from "@/lib/auth/authorization";

export const metadata = {
  title: "Stock Balance | HEXACORE ERP",
  description: "Saldo persediaan produk per gudang",
};

type SearchParams = Promise<{
  q?: string;
  warehouse?: string;
  page?: string;
  status?: string;
  unit_variant?: string;
  unit_warehouse?: string;
}>;

type BalanceRow = {
  product_id: string | null;
  product_variant_id: string | null;
  warehouse_id: string;
  available_quantity: number;
  reserved_quantity: number;
  damaged_quantity: number;
  on_hand_quantity: number;
  inventory_value: number;
  average_unit_cost: number;
};

type ProductRow = {
  id: string;
  sku: string;
  product_name: string;
  variant_name?: string;
  tracking_type: string;
  unit: string;
  minimum_stock: number;
  is_active: boolean;
  product_type: string;
};

type WarehouseRow = {
  id: string;
  warehouse_code: string;
  warehouse_name: string;
};

type UnitDetailRow = {
  id: string;
  product_variant_id: string;
  warehouse_id: string;
  unit_code: string;
  unit_status: string;
  received_at: string | null;
  unit_cost: number | null;
  product_unit_identifiers?: {
    identifier_type: string;
    identifier_value: string;
  }[];
};

type StockStatus =
  | "all"
  | "available"
  | "reserved"
  | "damaged"
  | "zero";

type StockDisplayRow = {
  product: ProductRow;
  warehouse: WarehouseRow;
  available: number;
  reserved: number;
  damaged: number;
  onHand: number;
  value: number;
  averageCost: number;
  minimumStock: number;
};

type StockTableRow = {
  key: string;
  product: ProductRow;
  warehouse: WarehouseRow;
  identifier: string | null;
  identityMissing: boolean;
  status: string;
  quantity: number;
  averageCost: number;
  value: number;
  minimumStock: number;
  availableAtSku: number;
  balanceMismatch: boolean;
};

const PAGE_SIZE = 10;
const QUERY_BATCH_SIZE = 1000;

const STATUS_COLUMNS: Record<
  Exclude<StockStatus, "all" | "zero">,
  keyof Pick<
    StockDisplayRow,
    "available" | "reserved" | "damaged"
  >
> = {
  available: "available",
  reserved: "reserved",
  damaged: "damaged",
};

type RangeQuery<T> = {
  range: (
    from: number,
    to: number
  ) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>;
};

async function fetchAllRows<T>(query: RangeQuery<T>): Promise<{
  data: T[];
  error: { message: string } | null;
}> {
  const allRows: T[] = [];

  for (let offset = 0; ; offset += QUERY_BATCH_SIZE) {
    const { data, error } = await query.range(
      offset,
      offset + QUERY_BATCH_SIZE - 1
    );

    if (error) {
      return { data: [], error };
    }

    const batch = (data ?? []) as T[];
    allRows.push(...batch);

    if (batch.length < QUERY_BATCH_SIZE) {
      break;
    }
  }

  return { data: allRows, error: null };
}

function numberFormat(value: number) {
  return Number(value || 0).toLocaleString("id-ID", {
    maximumFractionDigits: 2,
  });
}

function currencyFormat(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function buildPageUrl(
  page: number,
  filters: {
    q: string;
    warehouse: string;
    status: string;
  }
) {
  const params = new URLSearchParams();

  if (filters.q) params.set("q", filters.q);

  if (filters.warehouse) {
    params.set("warehouse", filters.warehouse);
  }

  if (filters.status && filters.status !== "all") {
    params.set("status", filters.status);
  }

  params.set("page", String(page));

  return `/inventory/balances?${params.toString()}`;
}

function StockBalanceError({
  message,
}: {
  message: string;
}) {
  return (
    <div className="flex min-h-screen bg-slate-100 md:h-screen md:min-h-0 md:overflow-hidden">
      <ErpSidebar activePath="/inventory" />

      <main className="min-w-0 flex-1 p-5 md:p-8">
        <div className="mx-auto max-w-7xl rounded-xl border border-red-200 bg-white p-6">
          <h1 className="font-bold text-red-700">
            Gagal Memuat Stock Balance
          </h1>

          <p className="mt-2 text-sm text-slate-600">
            Data persediaan belum dapat ditampilkan. Silakan coba
            kembali atau hubungi administrator sistem.
          </p>

          <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">
            {message}
          </p>

          <Link
            href="/inventory/balances"
            className="mt-5 inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Muat Ulang
          </Link>
        </div>
      </main>
    </div>
  );
}

async function StockBalanceContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await connection();

  const { supabase, user, profile, authorized } =
    await getAuthorizationContext("inventory.view");

  if (!user) redirect("/login");

  if (!profile || !authorized) {
    return (
      <div className="flex min-h-screen bg-slate-100 md:h-screen md:min-h-0 md:overflow-hidden">
        <ErpSidebar activePath="/inventory" />

        <main className="flex flex-1 items-center justify-center p-5">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
            <h1 className="text-xl font-bold text-slate-900">
              Akses Ditolak
            </h1>

            <p className="mt-3 text-sm text-slate-600">
              Anda tidak memiliki permission untuk melihat Stock Balance.
            </p>

            <Link
              href="/"
              className="mt-6 inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Kembali ke Dashboard
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const params = await searchParams;

  const keyword = (params.q ?? "").trim().slice(0, 100);
  const warehouseFilter = params.warehouse ?? "";

  const allowedStatuses: StockStatus[] = [
    "all",
    "available",
    "reserved",
    "damaged",
    "zero",
  ];

  const statusFilter: StockStatus = allowedStatuses.includes(
    params.status as StockStatus
  )
    ? (params.status as StockStatus)
    : "all";

  const parsedPage = Number.parseInt(params.page ?? "1", 10);

  const requestedPage =
    Number.isFinite(parsedPage) && parsedPage > 0
      ? parsedPage
      : 1;

  const [productResult, warehouseResult, balanceResult, variantResult] =
    await Promise.all([
      fetchAllRows<ProductRow>(
        supabase
          .from("products")
          .select(
            "id, sku, product_name, product_type, tracking_type, unit, minimum_stock, is_active"
          )
          .eq("is_active", true)
          .order("sku", { ascending: true })
      ),

      fetchAllRows<WarehouseRow>(
        supabase
          .from("warehouses")
          .select("id, warehouse_code, warehouse_name")
          .eq("is_active", true)
          .order("warehouse_name", { ascending: true })
      ),

      fetchAllRows<BalanceRow>(
        supabase
          .from("inventory_balances")
          .select(`
            product_id,
            product_variant_id,
            warehouse_id,
            available_quantity,
            reserved_quantity,
            damaged_quantity,
            on_hand_quantity,
            inventory_value,
            average_unit_cost
          `)
          .not("product_variant_id", "is", null)
          .order("product_variant_id", { ascending: true })
          .order("warehouse_id", { ascending: true })
      ),

      fetchAllRows<{
        id: string;
        product_id: string;
        variant_sku: string;
        variant_name: string;
      }>(
        supabase
          .from("product_variants")
          .select("id, product_id, variant_sku, variant_name")
          .eq("is_active", true)
          .order("variant_sku", { ascending: true })
      ),
    ]);

  if (productResult.error) {
    return <StockBalanceError message={productResult.error.message} />;
  }

  if (warehouseResult.error) {
    return <StockBalanceError message={warehouseResult.error.message} />;
  }

  if (balanceResult.error) {
    return <StockBalanceError message={balanceResult.error.message} />;
  }

  if (variantResult.error) {
    return <StockBalanceError message={variantResult.error.message} />;
  }

  const products = productResult.data;
  const warehouses = warehouseResult.data;
  const balances = balanceResult.data;

  const parentProductMap = new Map(
    products.map((product) => [product.id, product])
  );
  const productMap = new Map<string, ProductRow>();
  for (const variant of variantResult.data) {
    const parent = parentProductMap.get(variant.product_id);
    if (!parent || parent.product_type !== "goods") continue;
    productMap.set(variant.id, {
      ...parent,
      id: variant.id,
      sku: variant.variant_sku,
      product_name: parent.product_name,
      variant_name: variant.variant_name,
    });
  }

  const warehouseMap = new Map(
    warehouses.map((warehouse) => [warehouse.id, warehouse])
  );

  const validWarehouse = warehouses.some(
    (warehouse) => warehouse.id === warehouseFilter
  );

  const effectiveWarehouseFilter = validWarehouse
    ? warehouseFilter
    : "";

  const safeKeyword = keyword.toLowerCase();

  // Active goods variants define the SKU scope. Missing balance records are
  // represented as zero only in the zero-available filter; no database rows are created.
  const balanceByKey = new Map(
    balances
      .filter((balance) => balance.product_variant_id)
      .map((balance) => [
        String(balance.product_variant_id) + ":" + balance.warehouse_id,
        balance,
      ])
  );

  const zeroScope = statusFilter === "zero"
    ? [...productMap.entries()].flatMap(([variantId, product]) =>
        warehouses
          .filter((warehouse) => !effectiveWarehouseFilter || warehouse.id === effectiveWarehouseFilter)
          .map((warehouse) => ({
            product,
            warehouse,
            balance: balanceByKey.get(variantId + ":" + warehouse.id) ?? null,
          }))
      )
    : [];

  let rows: StockDisplayRow[] = (statusFilter === "zero"
    ? zeroScope
    : balances.flatMap((balance) => {
        if (!balance.product_variant_id) return [];
        const product = productMap.get(balance.product_variant_id);
        const warehouse = warehouseMap.get(balance.warehouse_id);
        if (!product || !warehouse) return [];
        if (effectiveWarehouseFilter && warehouse.id !== effectiveWarehouseFilter) return [];
        return [{ product, warehouse, balance }];
      })
  ).map(({ product, warehouse, balance }) => ({
    product,
    warehouse,
    available: Number(balance?.available_quantity ?? 0),
    reserved: Number(balance?.reserved_quantity ?? 0),
    damaged: Number(balance?.damaged_quantity ?? 0),
    onHand: Number(balance?.on_hand_quantity ?? 0),
    value: Number(balance?.inventory_value ?? 0),
    averageCost: Number(balance?.average_unit_cost ?? 0),
    minimumStock: Number(product.minimum_stock ?? 0),
  }));

  if (safeKeyword) {
    rows = rows.filter((row) =>
      [
        row.product.sku,
        row.product.product_name,
        row.warehouse.warehouse_code,
        row.warehouse.warehouse_name,
      ]
        .join(" ")
        .toLowerCase()
        .includes(safeKeyword)
    );
  }

  // inventory_balances remains the authoritative aggregate for quantity and value.
  // product_units supplies the individual IMEI/Serial detail rows for tracked SKUs.
  const trackedVariantIds = [...new Set(
    rows
      .filter((row) => row.product.tracking_type !== "quantity")
      .map((row) => row.product.id)
  )];
  const identityUnitResult = trackedVariantIds.length
    ? await fetchAllRows<{
        id: string;
        product_variant_id: string;
        warehouse_id: string;
        unit_code: string;
        unit_status: string;
        received_at: string | null;
        unit_cost: number | null;
        product_unit_identifiers?: {
          identifier_type: string;
          identifier_value: string;
        }[];
      }>(
        supabase
          .from("product_units")
          .select(`
            id, product_variant_id, warehouse_id, unit_code, unit_status,
            received_at, unit_cost,
            product_unit_identifiers ( identifier_type, identifier_value )
          `)
          .in("product_variant_id", trackedVariantIds)
          .order("unit_code", { ascending: true })
      )
    : { data: [], error: null };
  if (identityUnitResult.error) {
    return <StockBalanceError message={identityUnitResult.error.message} />;
  }

  const identityUnitsByBalance = new Map<string, UnitDetailRow[]>();
  for (const unit of identityUnitResult.data) {
    if (!unit.warehouse_id) continue;
    const key = `${unit.product_variant_id}:${unit.warehouse_id}`;
    const current = identityUnitsByBalance.get(key) ?? [];
    current.push(unit);
    identityUnitsByBalance.set(key, current);
  }

  if (statusFilter === "zero") {
    rows = rows.filter((row) => row.available === 0);
  } else if (statusFilter !== "all") {
    const column = STATUS_COLUMNS[statusFilter];
    rows = rows.filter((row) => row[column] > 0);
  }

  const statusDefinitions = [
    { key: "available", label: "Available" },
    { key: "reserved", label: "Reserved" },
    { key: "damaged", label: "Damaged" },
  ] as const;

  const statusLabel = (status: string) =>
    statusDefinitions.find((item) => item.key === status)?.label ??
    status === "damaged" ? "Damage" : status.replaceAll("_", " ");

  const tableRows: StockTableRow[] = rows.flatMap((row) => {
    const balanceKey = `${row.product.id}:${row.warehouse.id}`;
    const units = row.product.tracking_type === "quantity"
      ? []
      : identityUnitsByBalance.get(balanceKey) ?? [];
    const displayRows: StockTableRow[] = [];
    const identifiedUnitCount = units.filter((unit) =>
      statusDefinitions.some((status) => status.key === unit.unit_status)
    ).length;
    const valuationUnitCount = Math.max(row.onHand, identifiedUnitCount);
    const valuePerUnit = valuationUnitCount > 0
      ? row.value / valuationUnitCount
      : row.averageCost;

    if (row.product.tracking_type === "quantity") {
      for (const status of statusDefinitions) {
        const quantity = row[status.key];
        if (quantity <= 0) continue;
        if (statusFilter !== "all" && statusFilter !== "zero" && statusFilter !== status.key) continue;
        displayRows.push({
          key: `${balanceKey}:${status.key}:quantity`,
          product: row.product,
          warehouse: row.warehouse,
          identifier: null,
          identityMissing: false,
          status: status.key,
          quantity,
          averageCost: row.averageCost,
          value: valuePerUnit * quantity,
          minimumStock: row.minimumStock,
          availableAtSku: row.available,
          balanceMismatch: false,
        });
      }

      if (statusFilter === "zero" && displayRows.length === 0 && row.available === 0) {
        displayRows.push({
          key: `${balanceKey}:zero:quantity`,
          product: row.product,
          warehouse: row.warehouse,
          identifier: null,
          identityMissing: false,
          status: "zero",
          quantity: 0,
          averageCost: row.averageCost,
          value: 0,
          minimumStock: row.minimumStock,
          availableAtSku: row.available,
          balanceMismatch: false,
        });
      }
      return displayRows;
    }

    const activeUnits = units.filter((unit) =>
      statusDefinitions.some((status) => status.key === unit.unit_status)
    );
    const unitCountByStatus = new Map<string, number>();
    for (const unit of activeUnits) {
      unitCountByStatus.set(unit.unit_status, (unitCountByStatus.get(unit.unit_status) ?? 0) + 1);
    }

    const expectedByStatus: Record<string, number> = {
      available: row.available,
      reserved: row.reserved,
      damaged: row.damaged,
    };

    for (const unit of activeUnits) {
      const status = unit.unit_status;
      if (statusFilter !== "all" && statusFilter !== "zero" && statusFilter !== status) continue;
      const identifiers = (unit.product_unit_identifiers ?? [])
        .slice()
        .sort((a, b) => {
          const order = (value: string) =>
            value === "IMEI_1" ? 0 : value === "IMEI_2" ? 1 : value === "SERIAL_NUMBER" ? 2 : 3;
          return order(a.identifier_type) - order(b.identifier_type);
        })
        .map((identifier) => identifier.identifier_value.trim())
        .filter(Boolean);
      displayRows.push({
        key: `${balanceKey}:unit:${unit.id}`,
        product: row.product,
        warehouse: row.warehouse,
        identifier: identifiers.join(" / ") || unit.unit_code,
        identityMissing: false,
        status,
        quantity: 1,
        averageCost: row.averageCost,
        value: valuePerUnit,
        minimumStock: row.minimumStock,
        availableAtSku: row.available,
        balanceMismatch: (unitCountByStatus.get(status) ?? 0) > (expectedByStatus[status] ?? 0),
      });
    }

    // Keep recorded identity-unit details only; do not synthesize legacy aggregate rows.
    for (const status of statusDefinitions) {
      const expected = expectedByStatus[status.key] ?? 0;
      const identified = unitCountByStatus.get(status.key) ?? 0;
      const missing = Math.max(0, expected - identified);
      if (missing <= 0) continue;
      if (statusFilter !== "all" && statusFilter !== "zero" && statusFilter !== status.key) continue;
      displayRows.push({
        key: `${balanceKey}:unidentified:${status.key}`,
        product: row.product,
        warehouse: row.warehouse,
        identifier: null,
        identityMissing: true,
        status: status.key,
        quantity: missing,
        averageCost: row.averageCost,
        value: valuePerUnit * missing,
        minimumStock: row.minimumStock,
        availableAtSku: row.available,
        balanceMismatch: false,
      });
    }

    if (statusFilter === "zero" && displayRows.length === 0 && row.available === 0) {
      displayRows.push({
        key: `${balanceKey}:zero:tracked`,
        product: row.product,
        warehouse: row.warehouse,
        identifier: null,
        identityMissing: true,
        status: "zero",
        quantity: 0,
        averageCost: row.averageCost,
        value: 0,
        minimumStock: row.minimumStock,
        availableAtSku: row.available,
        balanceMismatch: false,
      });
    }

    return displayRows;
  });

  const totalRows = tableRows.length;
  const totalPages = Math.ceil(totalRows / PAGE_SIZE);

  const currentPage = Math.min(
    requestedPage,
    Math.max(totalPages, 1)
  );

  if (
    requestedPage !== currentPage ||
    (warehouseFilter && !validWarehouse)
  ) {
    redirect(
      buildPageUrl(currentPage, {
        q: keyword,
        warehouse: effectiveWarehouseFilter,
        status: statusFilter,
      })
    );
  }

  const offset = (currentPage - 1) * PAGE_SIZE;
  const displayRows = tableRows.slice(offset, offset + PAGE_SIZE);

  // Summary metrics are independent of the status filter. They follow the
  // selected warehouse and keyword scope, not the currently displayed status rows.
  const summaryRows = (statusFilter === "zero"
    ? zeroScope
    : balances.flatMap((balance) => {
        if (!balance.product_variant_id) return [];
        const product = productMap.get(balance.product_variant_id);
        const warehouse = warehouseMap.get(balance.warehouse_id);
        if (!product || !warehouse) return [];
        if (effectiveWarehouseFilter && warehouse.id !== effectiveWarehouseFilter) return [];
        return [{ product, warehouse, balance }];
      })
  ).filter(({ product, warehouse }) =>
    !safeKeyword || [
      product.sku,
      product.product_name,
      warehouse.warehouse_code,
      warehouse.warehouse_name,
    ].join(" ").toLowerCase().includes(safeKeyword)
  );

  const totals = summaryRows.reduce(
    (result, row) => ({
      available: result.available + Number(row.balance?.available_quantity ?? 0),
      value: result.value + Number(row.balance?.inventory_value ?? 0),
    }),
    { available: 0, value: 0 }
  );


  return (
    <div className="flex min-h-screen bg-slate-100 md:h-screen md:min-h-0 md:overflow-hidden">
      <ErpSidebar activePath="/inventory" />

      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-slate-100 p-5 md:p-8">
        <StockBalanceRealtime />
        <div className="mx-auto max-w-[1600px] space-y-6">
          <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center">
                <h1 className="hexa-primary-title hexa-page-title text-2xl font-bold text-slate-900">
                  Stock Balance
                </h1>
              </div>

              <p className="mt-1 text-sm text-slate-600">
                Saldo persediaan produk berdasarkan Product Master dan gudang.
              </p>
            </div>
          </header>

          <section id="stock-balance-metric-cards" className="grid grid-cols-2 gap-2 sm:gap-4">
            <div className="hexa-stock-balance-metric-card min-w-0 rounded-xl border p-3 sm:p-5 shadow-sm">
              <p className="hexa-stock-balance-metric-label text-sm font-medium">Available</p>
              <p className="hexa-stock-balance-metric-value mt-2 text-2xl font-bold">{numberFormat(totals.available)}</p>
              <p className="hexa-stock-balance-metric-description mt-1 text-xs">Unit fisik siap dijual</p>
            </div>
            <div className="hexa-stock-balance-metric-card min-w-0 rounded-xl border p-3 sm:p-5 shadow-sm">
              <p className="hexa-stock-balance-metric-label text-sm font-medium">Stock Value</p>
              <p className="hexa-stock-balance-metric-value mt-2 break-words text-xl font-bold">{currencyFormat(totals.value)}</p>
              <p className="hexa-stock-balance-metric-description mt-1 text-xs">Nilai persediaan</p>
            </div>
          </section>

          <RealtimeFilterBar
            key={[
              keyword,
              effectiveWarehouseFilter,
              statusFilter,
            ].join("|")}
            initialKeyword={keyword}
            searchLabel="Pencarian Stock Balance"
            hideSearchLabel
            hideResetButton
            searchPlaceholder="SKU, nama produk, kode gudang, nama gudang..."
            helperText="Pencarian dan filter gudang serta status persediaan diperbarui otomatis."
            filters={[
              {
                param: "warehouse",
                label: "Gudang",
                initialValue: effectiveWarehouseFilter,
                options: [
                  { value: "", label: "Semua Gudang" },
                  ...warehouses.map((warehouse) => ({
                    value: warehouse.id,
                    label: warehouse.warehouse_code + " - " + warehouse.warehouse_name,
                  })),
                ],
              },
              {
                param: "status",
                label: "Status Persediaan",
                initialValue: statusFilter === "all" ? "" : statusFilter,
                options: [
                  { value: "", label: "Semua Status" },
                  { value: "available", label: "Available" },
                  { value: "reserved", label: "Reserved" },
                  { value: "damaged", label: "Damaged" },
                  { value: "zero", label: "Stok Kosong" },
                ],
              },
            ]}
          />

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="font-semibold text-slate-900">
                Daftar Saldo Persediaan
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Menampilkan {totalRows === 0 ? 0 : offset + 1}
                {" - "}
                {Math.min(offset + PAGE_SIZE, totalRows)}
                {" dari "}
                {totalRows} baris.
              </p>
            </div>

            {totalRows === 0 ? (
              <div className="px-5 py-16 text-center">
                <h3 className="font-semibold text-slate-800">
                  Data tidak ditemukan
                </h3>

                <p className="mt-2 text-sm text-slate-500">
                  Tidak ada unit IMEI/Serial atau saldo SKU yang sesuai dengan filter.
                </p>
              </div>
            ) : (
              <>
                <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain">
                  <table id="stock-balance-detail-table" className="w-full min-w-[1450px] table-fixed text-sm">
                    <colgroup>
                      <col style={{ width: "270px" }} />
                      <col style={{ width: "170px" }} />
                      <col style={{ width: "180px" }} />
                      <col style={{ width: "270px" }} />
                      <col style={{ width: "160px" }} />
                      <col style={{ width: "75px" }} />
                      <col style={{ width: "155px" }} />
                      <col style={{ width: "170px" }} />
                    </colgroup>
                    <thead className="bg-slate-50 text-slate-700">
                      <tr>
                        <th className="px-3 py-2 text-center font-semibold align-middle">Produk</th>
                        <th className="px-3 py-2 text-center font-semibold align-middle">Kode SKU</th>
                        <th className="px-3 py-2 text-center font-semibold align-middle">Gudang</th>
                        <th className="px-3 py-2 text-center font-semibold align-middle">IMEI / Serial</th>
                        <th className="px-3 py-2 text-center font-semibold align-middle">Status</th>
                        <th className="px-3 py-2 text-center font-semibold align-middle">Qty</th>
                        <th className="px-3 py-2 text-center font-semibold align-middle">Harga Modal / Unit</th>
                        <th className="px-3 py-2 text-center font-semibold align-middle">Total Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayRows.map((row) => {
                        const belowMinimum =
                          row.minimumStock > 0 && row.availableAtSku < row.minimumStock;
                        const statusClass = row.identityMissing
                          ? "border-amber-200 bg-amber-50 text-amber-800"
                          : row.status === "available"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : row.status === "reserved"
                              ? "border-blue-200 bg-blue-50 text-blue-800"
                              : row.status === "quarantine"
                                ? "border-amber-200 bg-amber-50 text-amber-800"
                                : row.status === "damaged"
                                  ? "border-rose-200 bg-rose-50 text-rose-800"
                                  : "border-slate-200 bg-slate-100 text-slate-700";
                        return (
                          <tr key={row.key} className="align-middle hover:bg-blue-50/40">
                            <td className="px-3 py-2 text-left align-middle">
                              <div className="flex flex-col items-start gap-1">
                                <p className="w-full whitespace-normal break-words text-left font-semibold leading-5 text-slate-900">
                                  {row.product.product_name}
                                </p>
                                {row.product.variant_name && (
                                  <div className="flex max-w-full flex-wrap items-center justify-center gap-0.5">
                                    {row.product.variant_name
                                      .split("/")
                                      .map((attribute) => attribute.trim())
                                      .filter(Boolean)
                                      .map((attribute, index) => (
                                        <span
                                          key={index}
                                          className="inline-flex max-w-full whitespace-normal break-words rounded border border-blue-200 bg-blue-50 px-1.5 py-0 text-[10px] font-medium leading-3.5 text-blue-800"
                                        >
                                          {attribute}
                                        </span>
                                      ))}
                                  </div>
                                )}
                                {belowMinimum && row.status === "available" && (
                                  <span className="rounded-md bg-amber-100 px-2 py-1 text-xs font-medium text-amber-700">
                                    Di bawah minimum
                                  </span>
                                )}
                                {row.minimumStock > 0 && (
                                  <p className="text-xs text-slate-400">
                                    Minimum: {numberFormat(row.minimumStock)}
                                  </p>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-center align-middle font-semibold text-slate-800">
                              <span className="block whitespace-normal break-all leading-5">{row.product.sku}</span>
                            </td>
                            <td className="px-3 py-2 text-center align-middle text-slate-700">
                              <p className="whitespace-normal break-words font-medium leading-5">{row.warehouse.warehouse_name}</p>
                              <p className="mt-1 whitespace-normal break-all text-xs leading-4 text-slate-400">{row.warehouse.warehouse_code}</p>
                            </td>
                            <td className="px-3 py-2 text-center align-middle">
                              {row.identifier ? (
                                <span className="block whitespace-normal break-all font-mono text-xs leading-5 text-slate-800">{row.identifier}</span>
                              ) : row.identityMissing ? (
                                <span className="block whitespace-normal break-words text-xs font-semibold text-amber-700">Identitas IMEI / Serial belum tercatat</span>
                              ) : (
                                <span className="text-xs text-slate-400">Tidak menggunakan IMEI / Serial</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-center align-middle">
                              <span className={`inline-flex whitespace-normal rounded-md border px-2 py-1 text-xs font-semibold ${statusClass}`}>
                                {row.status === "zero" ? "Stok Kosong" : statusLabel(row.status)}
                              </span>
                              {row.balanceMismatch && (
                                <span className="mt-1 block text-[10px] font-semibold text-rose-700">Jumlah unit berbeda dari saldo</span>
                              )}
                              {row.identityMissing && (
                                <span className="mt-1 block text-[10px] text-amber-700">Rincian unit belum lengkap</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-center align-middle font-semibold tabular-nums text-slate-900">
                              {numberFormat(row.quantity)}
                            </td>
                            <td className="px-3 py-2 text-center align-middle whitespace-nowrap tabular-nums text-slate-700">
                              {currencyFormat(row.averageCost)}
                            </td>
                            <td className="px-3 py-2 text-center align-middle whitespace-nowrap font-semibold tabular-nums text-slate-900">
                              {currencyFormat(row.value)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-col justify-between gap-3 border-t border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
                  <p className="text-sm text-slate-600">
                    Halaman {currentPage} dari {Math.max(totalPages, 1)}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {currentPage > 1 ? (
                      <Link
                        href={buildPageUrl(currentPage - 1, {
                          q: keyword,
                          warehouse: effectiveWarehouseFilter,
                          status: statusFilter,
                        })}
                        className="hexa-stock-pagination-prev is-active rounded-lg border border-[#071D36] bg-white px-4 py-2 text-sm font-semibold text-[#071D36] hover:bg-slate-50"
                      >
                        <span className="hexa-stock-pagination-label">Sebelumnya</span>
                      </Link>
                    ) : (
                      <span aria-disabled="true" className="hexa-stock-pagination-prev is-disabled rounded-lg border border-slate-300 bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-400">
                        <span className="hexa-stock-pagination-label">Sebelumnya</span>
                      </span>
                    )}

                    {currentPage < totalPages ? (
                      <Link
                        href={buildPageUrl(currentPage + 1, {
                          q: keyword,
                          warehouse: effectiveWarehouseFilter,
                          status: statusFilter,
                        })}
                        className="hexa-stock-pagination-next is-active rounded-lg border border-[#071D36] bg-[#071D36] px-4 py-2 text-sm font-semibold hover:bg-[#102B4C]"
                      >
                        <span className="hexa-stock-pagination-label">Berikutnya</span>
                      </Link>
                    ) : (
                      <span aria-disabled="true" className="hexa-stock-pagination-next is-disabled rounded-lg border border-slate-300 bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-400">
                        <span className="hexa-stock-pagination-label">Berikutnya</span>
                      </span>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default function StockBalancePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-100">
          <p className="text-sm text-slate-600">
            Memuat Stock Balance...
          </p>
        </main>
      }
    >
      <StockBalanceContent searchParams={searchParams} />
    </Suspense>
  );
}
