
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import ErpSidebar from "@/components/layout/erp-sidebar";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import CustomerForm from "./customer-form";
import ProductBackButton from "@/app/products/product-back-button";

export const metadata = {
  title: "Tambah Pelanggan | HEXACORE ERP",
};

async function NewCustomerContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();

  const params = await searchParams;

  const auth = await getAuthorizationContext("master.create");

  if (!auth.user) {
    redirect("/login");
  }

  if (!auth.profile || !auth.authorized) {
    return (
      <div className="flex min-h-screen flex-col bg-gray-50 md:flex-row">
        <ErpSidebar activePath="/customers" />

        <main className="min-w-0 flex-1 p-6 hexa-master-data-theme hexa-master-data-theme">
          <div className="mx-auto max-w-4xl rounded-xl border border-red-200 bg-white p-6">
            <h1 className="text-xl font-bold text-red-700">
              Akses Ditolak
            </h1>

            <p className="mt-2 text-sm text-gray-600">
              Anda tidak memiliki izin untuk menambahkan pelanggan.
              Silakan hubungi administrator sistem.
            </p>

            <Link
              href="/customers"
              className="mt-5 inline-block text-sm font-medium text-blue-600 hover:underline"
            >
              Kembali ke Daftar Pelanggan
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const errorMessages: Record<string, string> = {
    unauthorized: "Anda tidak memiliki hak akses.",
    forbidden: "Anda tidak memiliki izin untuk menambahkan pelanggan.",
    customer_name_too_long: "Nama pelanggan maksimal 200 karakter.",
    phone_too_long: "Nomor telepon maksimal 30 karakter.",
    email_too_long: "Email maksimal 150 karakter.",
    tax_number_too_long: "NPWP maksimal 50 karakter.",
    city_too_long: "Kota/Kabupaten maksimal 100 karakter.",
    province_too_long: "Provinsi maksimal 100 karakter.",
    invalid_customer_name: "Nama pelanggan wajib diisi.",
    invalid_customer_type: "Jenis pelanggan tidak valid.",
    invalid_email: "Format email tidak valid.",
    invalid_payment_term: "Termin pembayaran tidak valid.",
    invalid_credit_limit: "Limit kredit tidak valid.",
    create_failed: "Gagal menyimpan pelanggan. Silakan coba kembali.",
  };

  const errorMessage = params.error
    ? errorMessages[params.error]
    : null;

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 md:flex-row">
      <ErpSidebar activePath="/customers" />

      <main className="min-w-0 flex-1 hexa-master-data-theme hexa-master-data-theme">
        <div className="mx-auto max-w-5xl p-6 lg:p-8">
          <div className="mb-6">
            <div className="flex items-center gap-2">
              <ProductBackButton href="/customers" label="Kembali ke daftar pelanggan" variant="purchase" />
              <h1 className="hexa-page-title text-2xl font-bold text-gray-900">
                Tambah Pelanggan
              </h1>
            </div>
            <p className="mt-1 text-sm text-gray-500">
              Masukkan informasi pelanggan baru.
            </p>
          </div>

          {errorMessage && (
            <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {errorMessage}
            </div>
          )}

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm md:p-8">
            <CustomerForm />
          </div>
        </div>
      </main>
    </div>
  );
}

export default function NewCustomerPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-gray-50 hexa-master-data-theme hexa-master-data-theme">
          <p className="text-sm text-gray-500">
            Memuat halaman tambah pelanggan...
          </p>
        </main>
      }
    >
      <NewCustomerContent searchParams={searchParams} />
    </Suspense>
  );
}
