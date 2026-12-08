
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import ErpSidebar from "@/components/layout/erp-sidebar";
import CustomerEditForm from "./customer-edit-form";
import ProductBackButton from "@/app/products/product-back-button";

export const metadata = {
  title: "Edit Pelanggan | HEXACORE ERP",
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
};

const editErrorMessages: Record<string, string> = {
  forbidden: "Anda tidak memiliki izin untuk mengubah pelanggan.",
  unauthorized: "Anda tidak memiliki hak akses.",
  invalid_customer_name: "Nama pelanggan wajib diisi.",
  customer_name_too_long: "Nama pelanggan maksimal 200 karakter.",
  invalid_customer_type: "Jenis pelanggan tidak valid.",
  invalid_email: "Format email tidak valid.",
  email_too_long: "Email maksimal 150 karakter.",
  phone_too_long: "Nomor telepon maksimal 30 karakter.",
  tax_number_too_long: "NPWP maksimal 50 karakter.",
  city_too_long: "Kota/Kabupaten maksimal 100 karakter.",
  province_too_long: "Provinsi maksimal 100 karakter.",
  invalid_payment_term: "Termin pembayaran harus berupa bilangan bulat nol atau lebih.",
  invalid_credit_limit: "Limit kredit harus berupa angka nol atau lebih.",
  update_failed: "Gagal memperbarui data pelanggan. Periksa kembali data dan izin Anda.",
};

async function CustomerEditContent({ params, searchParams }: Props) {
  await connection();

  const { id } = await params;
  const query = await searchParams;

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      id
    )
  ) {
    notFound();
  }

  const { supabase, authorized } =
    await getAuthorizationContext("master.update");

  if (!authorized) {
    redirect("/customers?error=unauthorized");
  }

  const { data: customer, error } = await supabase
    .from("customers")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Customer edit data error:", error);
    notFound();
  }

  if (!customer) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-gray-50 md:flex">
      <ErpSidebar activePath="/customers" />

      <main className="min-w-0 flex-1 hexa-master-data-theme hexa-master-data-theme">
        <div className="mx-auto w-full max-w-6xl p-4 sm:p-6 lg:p-8">

          <div className="mb-6">
            <div className="flex items-center gap-2">
              <ProductBackButton href={`/customers/${id}`} label="Kembali ke detail pelanggan" variant="purchase" />
              <h1 className="hexa-page-title text-2xl font-bold text-gray-900">
                Edit Pelanggan
              </h1>
            </div>
            <p className="mt-1 text-sm text-gray-500">
              Perbarui informasi master pelanggan.
            </p>
          </div>

          {query.error && editErrorMessages[query.error] && (
            <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {editErrorMessages[query.error]}
            </div>
          )}
          <CustomerEditForm customer={customer} />

        </div>
      </main>
    </div>
  );
}

export default function CustomerEditPage({ params, searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 p-6">
          Memuat formulir edit pelanggan...
        </div>
      }
    >
      <CustomerEditContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
