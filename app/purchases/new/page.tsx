
export const instant = false;

import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import ErpSidebar from "@/components/layout/erp-sidebar";
import { getAuthorizationContext } from "@/lib/auth/authorization";

import PurchaseOrderForm from "./purchase-order-form";
import ProductBackButton from "@/app/products/product-back-button";

export const metadata = {
  title: "Buat Pesanan Pembelian | HEXACORE ERP",
  description: "Membuat pesanan pembelian baru",
};

type PurchaseOrderPageProps = {
  searchParams: Promise<{ error?: string }>;
};

function purchaseFormError(code?: string) {
  const messages: Record<string, string> = {
    supplier_sku_not_linked: "SKU belum terdaftar pada Daftar Pasokan pemasok yang dipilih.",
    below_supplier_moq: "Jumlah pesanan berada di bawah Minimal Pembelian pemasok.",
    catalog_validation_failed: "Daftar Pasokan pemasok gagal diperiksa. Coba kembali.",
    save_failed: "Pesanan Pembelian gagal disimpan. Periksa data dan hak akses.",
    duplicate_sku: "SKU yang sama tidak boleh dimasukkan lebih dari satu kali. Gabungkan jumlahnya dalam satu baris.",
  };
  return code ? messages[code] ?? "Data Pesanan Pembelian tidak valid." : null;
}

async function PurchaseOrderPageContent({ searchParams }: PurchaseOrderPageProps) {
  await connection();
  const query = await searchParams;

  const {
    supabase,
    user,
    profile,
    authorized,
  } = await getAuthorizationContext("purchasing.create");

  if (!user) redirect("/login");

  if (!profile || !authorized) {
    redirect("/purchases?error=permission_denied");
  }

  const [supplierResult, warehouseResult, productResult, variantResult, supplierProductResult] =
    await Promise.all([
      supabase
        .from("suppliers")
        .select(
          "id, supplier_code, supplier_name, currency_code, payment_term_days"
        )
        .eq("is_active", true)
        .order("supplier_name"),

      supabase
        .from("warehouses")
        .select("id, warehouse_code, warehouse_name")
        .eq("is_active", true)
        .order("warehouse_name"),

      supabase
        .from("products")
        .select("id, product_name, product_type, tracking_type")
        .eq("is_active", true)
        .eq("product_type", "goods"),

      supabase
        .from("product_variants")
        .select("id, product_id, variant_sku, variant_name")
        .eq("is_active", true)
        .order("variant_sku"),

      supabase
        .from("product_suppliers")
        .select("supplier_id, product_variant_id, is_active, purchase_price, minimum_order_quantity"),
    ]);

  const loadError =
    supplierResult.error ||
    warehouseResult.error ||
    productResult.error ||
    variantResult.error ||
    supplierProductResult.error;

  if (loadError) {
    console.error("Pesanan Pembelian master data error:", loadError);
  }

  const suppliers = supplierResult.data ?? [];
  const warehouses = warehouseResult.data ?? [];
  const productMap = new Map(
    (productResult.data ?? []).map((product) => [product.id, product])
  );
  const supplierProductCatalog = (supplierProductResult.data ?? []).reduce<Record<string, Record<string, { purchasePrice: number | null; minimumOrderQuantity: number }>>>((acc, relation) => {
    if (!relation.is_active || !relation.product_variant_id) return acc;
    const supplierCatalog = acc[relation.supplier_id] ??= {};
    supplierCatalog[relation.product_variant_id] = {
      purchasePrice: relation.purchase_price === null ? null : Number(relation.purchase_price),
      minimumOrderQuantity: Number(relation.minimum_order_quantity ?? 1),
    };
    return acc;
  }, {});
  const variants = (variantResult.data ?? []).flatMap((variant) => {
    const product = productMap.get(variant.product_id);
    if (!product) return [];
    return [{
      id: variant.id,
      variant_sku: variant.variant_sku,
      variant_name: variant.variant_name,
      product_id: variant.product_id,
      product_name: product.product_name,
      tracking_type: product.tracking_type,
    }];
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <div className="hexa-submodule-title-row">
          <ProductBackButton href="/purchases" label="Kembali ke Pesanan Pembelian" variant="purchase" />
          <h1 className="hexa-primary-title hexa-page-title text-2xl font-bold text-slate-900">
            Buat Pesanan Pembelian
          </h1>
        </div>

        <p className="mt-1 text-sm text-slate-600">
          Masukkan informasi pemasok dan daftar produk yang akan dibeli.
        </p>
      </div>

      {purchaseFormError(query.error) && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
          {purchaseFormError(query.error)}
        </div>
      )}

      {loadError ? (
        <div className="rounded-xl border border-red-200 bg-white p-6">
          <h2 className="font-semibold text-red-700">
            Gagal mengambil data master
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Periksa permission dan koneksi database, kemudian coba kembali.
          </p>
        </div>
      ) : suppliers.length === 0 ||
        warehouses.length === 0 ||
        variants.length === 0 ? (
        <div className="rounded-xl border border-amber-200 bg-white p-6">
          <h2 className="font-semibold text-amber-800">
            Data master belum lengkap
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Pastikan tersedia pemasok aktif, gudang aktif, dan
            produk barang aktif sebelum membuat Pesanan Pembelian.
          </p>
        </div>
      ) : (
        <PurchaseOrderForm
          suppliers={suppliers}
          warehouses={warehouses}
          variants={variants}
          supplierProductCatalog={supplierProductCatalog}
        />
      )}
    </div>
  );
}

function PurchaseOrderLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6" role="status" aria-live="polite">
      <header className="space-y-2">
        <div className="hexa-submodule-title-row">
          <ProductBackButton href="/purchases" label="Kembali ke Pesanan Pembelian" variant="purchase" />
          <h1 className="hexa-primary-title hexa-page-title text-2xl font-bold text-slate-900">Buat Pesanan Pembelian</h1>
        </div>
        <p className="text-sm text-slate-600">Masukkan informasi pemasok dan daftar produk yang akan dibeli.</p>
      </header>
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-sm font-medium text-slate-600">Memuat data master...</p>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
        </div>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="h-5 w-48 animate-pulse rounded bg-slate-100" />
        <div className="mt-5 h-24 animate-pulse rounded-lg bg-slate-100" />
      </section>
    </div>
  );
}

export default function NewPurchasePage({ searchParams }: PurchaseOrderPageProps) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <ErpSidebar activePath="/purchases" />

      <main className="hexa-purchases-theme min-w-0 flex-1 bg-slate-100 p-5 md:p-8">
        <Suspense fallback={<PurchaseOrderLoading />}>
          <PurchaseOrderPageContent searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
