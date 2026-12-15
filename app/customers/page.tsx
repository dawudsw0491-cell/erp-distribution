import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import CustomerLoading from "./customer-loading";
import StatusSwitch from "@/app/products/status-switch";
import { updateCustomerStatusAction } from "./actions";
import CustomerSearchForm from "./customer-search-form";

export const metadata = {
  title: "Master Pelanggan | HEXACORE ERP",
};

type SearchParams = Promise<{
  q?: string;
  status?: string;
  page?: string;
  success?: string;
  error?: string;
}>;

const PAGE_SIZE = 10;

function formatCurrency(value: number | string | null) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value ?? 0));
}

function CustomerNotifications({
  success,
  error,
}: {
  success?: string;
  error?: string;
}) {
  const successMessages: Record<string, string> = {
    created: "Pelanggan berhasil dibuat.",
    updated: "Data pelanggan berhasil diperbarui.",
    status_updated: "Status pelanggan berhasil diperbarui.",
  };

  const errorMessages: Record<string, string> = {
    unauthorized: "Anda tidak memiliki hak akses.",
    invalid_customer_id: "ID pelanggan tidak valid.",
    invalid_status: "Status pelanggan tidak valid.",
    status_update_failed: "Gagal memperbarui status pelanggan.",
    create_failed: "Gagal membuat pelanggan.",
    update_failed: "Gagal memperbarui pelanggan.",
  };

  const message = success
    ? successMessages[success]
    : error
      ? errorMessages[error]
      : null;

  if (!message) return null;

  const isError = Boolean(error);

  return (
    <div
      className={`mb-5 rounded-lg border px-4 py-3 text-sm ${
        isError
          ? "border-red-200 bg-red-50 text-red-700"
          : "border-green-200 bg-green-50 text-green-700"
      }`}
    >
      {message}
    </div>
  );
}

async function CustomerContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await connection();

  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const status = ["active", "inactive"].includes(params.status ?? "")
    ? params.status!
    : "all";

  const requestedPage = Math.max(1, Number(params.page) || 1);

  const [{ supabase, authorized }, createAuthorization, statusAuthorization] = await Promise.all([
    getAuthorizationContext("master.view"),
    getAuthorizationContext("master.create"),
    getAuthorizationContext("master.manage_status"),
  ]);

  if (!authorized) {
    return (
      <div className="p-8 text-sm text-red-600">
        Anda tidak memiliki hak akses untuk melihat Master Pelanggan.
      </div>
    );
  }

  let countQuery = supabase
    .from("customers")
    .select("id", { count: "exact", head: true });

  if (status === "active") {
    countQuery = countQuery.eq("is_active", true);
  } else if (status === "inactive") {
    countQuery = countQuery.eq("is_active", false);
  }

  if (query) {
    const escapedQuery = query.replace(/[,%()]/g, " ");
    countQuery = countQuery.or(
      `customer_code.ilike.%${escapedQuery}%,customer_name.ilike.%${escapedQuery}%`
    );
  }

  const [
    { count, error: countError },
    { count: activeCount },
    { count: inactiveCount },
  ] = await Promise.all([
    countQuery,
    supabase.from("customers").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("customers").select("id", { count: "exact", head: true }).eq("is_active", false),
  ]);

  if (countError) {
    console.error("Customer count error:", countError);
  }

  const totalRecords = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);

  const from = (currentPage - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let customerQuery = supabase
    .from("customers")
    .select(
      "id, customer_code, customer_name, customer_type, phone, email, city, payment_term_days, credit_limit, is_active, created_at"
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (status === "active") {
    customerQuery = customerQuery.eq("is_active", true);
  } else if (status === "inactive") {
    customerQuery = customerQuery.eq("is_active", false);
  }

  if (query) {
    const escapedQuery = query.replace(/[,%()]/g, " ");
    customerQuery = customerQuery.or(
      `customer_code.ilike.%${escapedQuery}%,customer_name.ilike.%${escapedQuery}%`
    );
  }

  const { data: customers, error: customerError } =
    await customerQuery;

  if (customerError) {
    console.error("Customer list error:", customerError);
  }

  const buildUrl = (page: number) => {
    const search = new URLSearchParams();

    if (query) search.set("q", query);
    if (status !== "all") search.set("status", status);
    if (page > 1) search.set("page", String(page));

    const queryString = search.toString();
    return `/customers${queryString ? `?${queryString}` : ""}`;
  };

  return (
    <>
      <CustomerNotifications
        success={params.success}
        error={params.error}
      />

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="hexa-page-title text-2xl font-bold text-gray-900">
            Master Pelanggan
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Administrasi data pelanggan, informasi kontak, dan status hubungan bisnis.
          </p>
        </div>

        {createAuthorization.authorized && (
          <Link
            href="/customers/new"
            className="hexa-customer-primary-action inline-flex items-center justify-center rounded-lg border px-5 py-2.5 text-sm font-semibold transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
          >
            + Buat Pelanggan
          </Link>
        )}
      </div>

      <div id="customer-stat-cards" className="mb-6 grid grid-cols-3 gap-2 sm:gap-4">
        <div className="hexa-customer-stat-card min-w-0 rounded-xl border p-3 sm:p-5">
          <p className="hexa-list-count text-sm text-gray-500">Total Pelanggan</p>
          <p className="mt-2 text-2xl font-bold text-gray-900">
            {activeCount !== null && inactiveCount !== null
              ? activeCount + inactiveCount
              : "—"}
          </p>
        </div>

        <div className="hexa-customer-stat-card min-w-0 rounded-xl border p-3 sm:p-5">
          <p className="text-sm text-gray-500">Pelanggan Aktif</p>
          <p className="mt-2 text-2xl font-bold text-green-600">
            {activeCount ?? "—"}
          </p>
        </div>

        <div className="hexa-customer-stat-card min-w-0 rounded-xl border p-3 sm:p-5">
          <p className="text-sm font-semibold">Pelanggan Nonaktif</p>
          <p className="mt-2 text-2xl font-bold">
            {inactiveCount ?? "—"}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-gray-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <CustomerSearchForm initialQuery={query} initialStatus={status} />

        </div>

        <div className="overflow-x-auto">
          <table id="customer-list-table" className="w-full min-w-[900px] text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2 text-center align-middle">Kode Pelanggan</th>
                <th className="px-3 py-2 text-center align-middle">Nama Pelanggan</th>
                <th className="px-3 py-2 text-center align-middle">Jenis</th>
                <th className="px-3 py-2 text-center align-middle">Kontak</th>
                <th className="px-3 py-2 text-center align-middle">Termin</th>
                <th className="px-3 py-2 text-center align-middle">Limit Kredit</th>
                <th className="px-3 py-2 text-center align-middle">Status</th>
                
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {customerError ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-red-600 align-middle"
                  >
                    Gagal memuat data pelanggan.
                  </td>
                </tr>
              ) : !customers?.length ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-gray-500 align-middle"
                  >
                    Belum ada data pelanggan.
                  </td>
                </tr>
              ) : (
                customers.map((customer) => (
                  <tr
                    key={customer.id}
                    className="hover:bg-gray-50"
                  >
                    <td className="px-3 py-2 text-center font-semibold text-blue-700 align-middle">
                      <Link href={`/customers/${customer.id}`} className="hover:underline">{customer.customer_code}</Link>
                    </td>

                    <td className="px-3 py-2 text-center align-middle">
                      <p className="font-medium text-gray-900">
                        {customer.customer_name}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        {customer.city || "-"}
                      </p>
                    </td>

                    <td className="px-3 py-2 text-center text-gray-600 align-middle">
                      {customer.customer_type === "company"
                        ? "Perusahaan"
                        : "Perorangan"}
                    </td>

                    <td className="px-3 py-2 text-center text-gray-600 align-middle">
                      <p>{customer.phone || "-"}</p>
                      {customer.email && (
                        <p className="mt-1 text-xs text-gray-500">
                          {customer.email}
                        </p>
                      )}
                    </td>

                    <td className="px-3 py-2 text-center text-gray-600 align-middle">
                      {customer.payment_term_days} hari
                    </td>

                    <td className="px-3 py-2 text-center text-gray-600 align-middle">
                      {formatCurrency(customer.credit_limit)}
                    </td>

                    <td className="px-3 py-2 text-center align-middle">
                      {statusAuthorization.authorized ? (
                        <StatusSwitch
                          isActive={customer.is_active}
                          label={`Status pelanggan ${customer.customer_code}`}
                          action={updateCustomerStatusAction}
                          fields={{ id: customer.id, is_active: customer.is_active ? "false" : "true" }}
                        />
                      ) : (
                        <span className="text-sm font-medium text-slate-600">{customer.is_active ? "Aktif" : "Nonaktif"}</span>
                      )}
                    </td>

                    
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-gray-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-gray-500">
            Halaman {currentPage} dari {totalPages}
            {" · "}
            Menampilkan {customers?.length ?? 0} dari {totalRecords} data
          </p>

          <div className="flex gap-2">
            <Link
              href={buildUrl(Math.max(1, currentPage - 1))}
              aria-disabled={currentPage <= 1}
              className={`rounded-lg border px-3 py-2 text-sm ${
                currentPage <= 1
                  ? "pointer-events-none border-gray-200 text-gray-300"
                  : "border-gray-300 text-gray-700 hover:bg-gray-50"
              }`}
            >
              Sebelumnya
            </Link>

            <Link
              href={buildUrl(Math.min(totalPages, currentPage + 1))}
              aria-disabled={currentPage >= totalPages}
              className={`rounded-lg border px-3 py-2 text-sm ${
                currentPage >= totalPages
                  ? "pointer-events-none border-gray-200 text-gray-300"
                  : "border-gray-300 text-gray-700 hover:bg-gray-50"
              }`}
            >
              Berikutnya
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}


export default function CustomersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <main className="hexa-customer-module min-h-dvh min-w-0 w-full flex-1 hexa-master-data-theme">
      <Suspense fallback={<CustomerLoading label="Master Pelanggan" />}>
        <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
          <CustomerContent searchParams={searchParams} />
        </div>
      </Suspense>
    </main>
  );
}

