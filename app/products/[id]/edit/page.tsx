
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import ErpSidebar from "@/components/layout/erp-sidebar";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import EditProductForm from "./edit-product-form";
import ProductBackButton from "../../product-back-button";

export const instant = false;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const errorMessages: Record<string, string> = {
  required: "Nama produk dan satuan wajib diisi.",
  invalid_length: "Panjang karakter melebihi batas.",
  invalid_barcode: "Barcode tidak memenuhi ketentuan.",
  invalid_type: "Jenis produk tidak valid.",
  invalid_tracking: "Metode tracking tidak valid.",
  identifier_tracking_required: "Kategori ini wajib menggunakan tracking IMEI atau Serial Number. Quantity tidak diperbolehkan.",
  invalid_stock: "Minimum stock tidak boleh negatif.",
  invalid_reference: "Referensi kategori atau brand tidak valid.",
  invalid_category: "Kategori tidak ditemukan atau tidak aktif.",
  invalid_brand: "Brand tidak ditemukan atau tidak aktif.",
  invalid_model: "Product Model tidak ditemukan, tidak aktif, atau tidak sesuai dengan Brand.",
  invalid_condition: "Kondisi produk tidak valid.",
  condition_required: "Kondisi produk wajib dipilih untuk produk barang baru.",
  goods_has_variants: "Produk barang yang sudah memiliki SKU varian tidak dapat diubah menjadi jasa. Buat master jasa terpisah.",
  duplicate: "Barcode sudah digunakan produk lain.",
  save_failed: "Perubahan produk gagal disimpan.",
  load_failed: "Gagal memuat data produk.",
};

type EditProductPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string | string[] }>;
};

export default async function EditProductPage({
  params,
  searchParams,
}: EditProductPageProps) {
  await connection();

  const { id } = await params;
  const query = await searchParams;

  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const errorCode = Array.isArray(query.error)
    ? query.error[0]
    : query.error;

  const errorMessage = errorCode
    ? errorMessages[errorCode]
    : undefined;

  const auth = await getAuthorizationContext("master.update");

  if (!auth.user) {
    redirect("/login");
  }

  if (!auth.authorized) {
    redirect(`/products/${id}?error=forbidden`);
  }

  const { data: product, error: productError } =
    await auth.supabase
      .from("products")
      .select(`
        id,
        sku,
        barcode,
        product_name,
        category_id,
        product_condition,
        brand_id,
        model_id,
        product_type,
        tracking_type,
        unit,
        minimum_stock,
        description
      `)
      .eq("id", id)
      .maybeSingle();

  if (productError) {
    console.error("Load product for edit failed:", productError);
    redirect(`/products/${id}/edit?error=load_failed`);
  }

  if (!product) {
    notFound();
  }

  const [
    { data: categories, error: categoryError },
    { data: brands, error: brandError },
    { data: models, error: modelError },
  ] = await Promise.all([
    auth.supabase
      .from("product_categories")
      .select("id, category_name, parent_id, is_active")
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
    <div className="min-h-screen bg-slate-100 md:flex md:h-screen md:min-h-0 md:overflow-hidden">
      <ErpSidebar activePath="/products" />

      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-slate-100 p-4 md:h-screen md:p-8 hexa-master-data-theme">
        <div className="mx-auto max-w-5xl space-y-6">
          <div>
            <div className="flex items-center gap-2">
              <ProductBackButton href={`/products/${id}`} label="Kembali ke Detail Produk" variant="purchase" />
              <h1 className="text-2xl font-bold text-slate-900">
              Edit Produk
              </h1>
            </div>

            <p className="mt-1 text-sm text-slate-500">
              Perbarui informasi master produk.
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
            <EditProductForm
              product={product}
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
