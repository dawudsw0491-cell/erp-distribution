
import { redirect } from "next/navigation";
import { connection } from "next/server";
import ErpSidebar from "@/components/layout/erp-sidebar";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import ProductForm from "./product-form";
import ProductBackButton from "../product-back-button";

export const instant = false;

const errorMessages: Record<string, string> = {
  required: "Nama produk dan satuan wajib diisi.",
  invalid_length: "Panjang karakter salah satu field melebihi batas.",
  invalid_barcode: "Barcode tidak memenuhi ketentuan.",
  invalid_type: "Jenis produk tidak valid.",
  invalid_tracking: "Metode tracking tidak valid.",
  identifier_tracking_required: "Kategori ini wajib menggunakan tracking IMEI atau Serial Number. Quantity tidak diperbolehkan.",
  invalid_stock: "Minimum stock harus berupa angka dan tidak boleh negatif.",
  invalid_reference: "Referensi kategori atau brand tidak valid.",
  invalid_category: "Kategori tidak ditemukan atau sudah tidak aktif.",
  invalid_brand: "Brand tidak ditemukan atau sudah tidak aktif.",
  invalid_model: "Product Model tidak ditemukan, tidak aktif, atau tidak sesuai dengan Brand.",
  invalid_condition: "Kondisi produk tidak valid.",
  condition_required: "Kondisi produk wajib dipilih untuk produk barang.",
  duplicate: "SKU atau barcode benar-benar sudah digunakan oleh entitas lain.",
  duplicate_variant: "Kombinasi varian sudah digunakan dalam produk ini. Periksa Network, RAM, ROM, dan warna.",
  duplicate_barcode: "Barcode sudah digunakan oleh produk atau varian lain.",
  invalid_variants: "Periksa Network, kombinasi spesifikasi, barcode, dan panjang spesifikasi. Kombinasi Network, RAM, ROM, dan warna tidak boleh duplikat.",
  variant_required: "Produk barang wajib memiliki minimal satu varian dan maksimal 100 varian per penyimpanan.",
  service_variants: "Produk jasa tidak menggunakan varian persediaan.",
  forbidden: "Anda tidak memiliki izin membuat produk dan varian.",
  save_failed: "Produk gagal disimpan. Silakan coba kembali.",
};

type NewProductPageProps = {
  searchParams: Promise<{
    error?: string | string[];
  }>;
};

export default async function NewProductPage({
  searchParams,
}: NewProductPageProps) {
  await connection();

  const params = await searchParams;
  const errorCode = Array.isArray(params.error)
    ? params.error[0]
    : params.error;

  const errorMessage = errorCode
    ? errorMessages[errorCode]
    : undefined;

  const auth = await getAuthorizationContext("master.create");

  if (!auth.user) {
    redirect("/login");
  }

  if (!auth.authorized) {
    redirect("/products?error=forbidden");
  }

  const [
    { data: categories, error: categoryError },
    { data: brands, error: brandError },
    { data: models, error: modelError },
  ] = await Promise.all([
    auth.supabase
      .from("product_categories")
      .select("id, category_name, parent_id")
      .eq("is_active", true)
      .order("category_name", { ascending: true }),

    auth.supabase
      .from("brands")
      .select("id, brand_name")
      .eq("is_active", true)
      .order("brand_name", { ascending: true }),

    auth.supabase
      .from("product_models")
      .select("id, brand_id, model_code")
      .eq("is_active", true)
      .order("model_code", { ascending: true }),
  ]);

  if (categoryError) {
    console.error("Load product categories failed:", categoryError);
  }

  if (brandError) {
    console.error("Load brands failed:", brandError);
  }

  if (modelError) {
    console.error("Load product models failed:", modelError);
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <ErpSidebar activePath="/products" />

      <main className="min-w-0 flex-1 bg-slate-100 p-5 md:p-8 hexa-master-data-theme">
        <div className="mx-auto max-w-5xl space-y-6">
          <div>
            <div className="flex items-center gap-2">
              <ProductBackButton href="/products" label="Kembali ke Master Product" variant="purchase" />
              <h1 className="hexa-primary-title hexa-page-title hexa-page-title-deep text-2xl font-bold text-slate-900">
              Tambah Produk
              </h1>
            </div>

            <p className="mt-1 text-sm text-slate-500">
              Kelola identitas produk, kategori, seluruh SKU varian, spesifikasi, dan garansi dalam satu proses.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              {errorMessage}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
            <ProductForm
              categories={categories ?? []}
              brands={brands ?? []}
              models={models ?? []}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
