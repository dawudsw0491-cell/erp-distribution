
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";

export type CustomerType = "individual" | "company";

export type RegionLevel =
  | "province"
  | "regency"
  | "district"
  | "village";

export type RegionOption = {
  id: string;
  name: string;
};

export type RegionSearchResult = {
  data: RegionOption[];
  error: string;
};

function getString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function getOptionalString(
  formData: FormData,
  key: string
): string | null {
  return getString(formData, key) || null;
}

function getCustomerData(formData: FormData) {
  const customerName = getString(formData, "customer_name");
  const customerType = getString(formData, "customer_type");
  const email = getOptionalString(formData, "email");
  const paymentTermDays = Number(
    getString(formData, "payment_term_days") || "0"
  );
  const creditLimit = Number(
    getString(formData, "credit_limit") || "0"
  );

  if (!customerName) return { error: "invalid_customer_name", data: null };
  if (customerName.length > 200) return { error: "customer_name_too_long", data: null };

  if (
    customerType !== "individual" &&
    customerType !== "company"
  ) {
    return { error: "invalid_customer_type", data: null };
  }

  if (
    email &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return { error: "invalid_email", data: null };
  }

  if (email && email.length > 150) return { error: "email_too_long", data: null };
  if (!Number.isInteger(paymentTermDays) || paymentTermDays < 0) return { error: "invalid_payment_term", data: null };
  if (!Number.isFinite(creditLimit) || creditLimit < 0) return { error: "invalid_credit_limit", data: null };

  const phone = getOptionalString(formData, "phone");
  const taxNumber = getOptionalString(formData, "tax_number");
  const city = getOptionalString(formData, "city");
  const province = getOptionalString(formData, "province");
  if (phone && phone.length > 30) return { error: "phone_too_long", data: null };
  if (taxNumber && taxNumber.length > 50) return { error: "tax_number_too_long", data: null };
  if (city && city.length > 100) return { error: "city_too_long", data: null };
  if (province && province.length > 100) return { error: "province_too_long", data: null };

  return {
    error: "",
    data: {
      customer_name: customerName,
      customer_type: customerType,
      phone,
      email,
      tax_number: taxNumber,
      address: getOptionalString(formData, "address"),
      city,
      province,
      payment_term_days: paymentTermDays,
      credit_limit: creditLimit,
    },
  };
}

/**
 * Membuat pelanggan baru.
 * customer_code dibuat otomatis oleh trigger database.
 */
export async function createCustomerAction(
  formData: FormData
): Promise<void> {
  const auth = await getAuthorizationContext("master.create");

  if (!auth.user) {
    redirect("/login");
  }

  if (!auth.authorized) {
    redirect("/customers/new?error=forbidden");
  }

  const result = getCustomerData(formData);

  if (!result.data) {
    redirect(
      `/customers/new?error=${result.error}`
    );
  }

  const { data, error } = await auth.supabase
    .from("customers")
    .insert(result.data)
    .select("id")
    .single();

  if (error || !data) {
    redirect(
      `/customers/new?error=${'create_failed'}`
    );
  }

  revalidatePath("/customers");
  revalidatePath("/master-data");

  redirect(`/customers/${data.id}?success=created`);
}

/**
 * Memperbarui data pelanggan.
 */
export async function updateCustomerAction(
  formData: FormData
): Promise<void> {
  const auth = await getAuthorizationContext("master.update");

  if (!auth.user) {
    redirect("/login");
  }

  const id = getString(formData, "id");

  if (!id) {
    redirect("/customers?error=invalid_id");
  }

  if (!auth.authorized) {
    redirect(`/customers/${id}/edit?error=forbidden`);
  }

  const result = getCustomerData(formData);

  if (!result.data) {
    redirect(
      `/customers/${id}/edit?error=${encodeURIComponent(result.error)}`
    );
  }

  const { data, error } = await auth.supabase
    .from("customers")
    .update(result.data)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirect(
      `/customers/${id}/edit?error=${'update_failed'}`
    );
  }

  revalidatePath("/customers");
  revalidatePath(`/customers/${id}`);
  revalidatePath(`/customers/${id}/edit`);

  redirect(`/customers/${id}?success=updated`);
}

/**
 * Mengaktifkan atau menonaktifkan pelanggan.
 */
export async function updateCustomerStatusAction(
  formData: FormData
): Promise<{ success: boolean; isActive?: boolean; message: string }> {
  const auth = await getAuthorizationContext("master.manage_status");
  if (!auth.user) return { success: false, message: "Sesi login tidak valid." };
  const id = getString(formData, "id");
  const status = getString(formData, "is_active");
  if (!id || (status !== "true" && status !== "false")) return { success: false, message: "Data status pelanggan tidak valid." };
  if (!auth.authorized) return { success: false, message: "Anda tidak memiliki izin mengubah status pelanggan." };
  const nextActive = status === "true";
  const { data, error } = await auth.supabase.from("customers").update({ is_active: nextActive }).eq("id", id).select("id").maybeSingle();
  if (error || !data) {
    console.error("Customer status update failed:", error);
    return { success: false, message: "Gagal mengubah status pelanggan." };
  }
  revalidatePath("/customers");
  revalidatePath(`/customers/${id}`);
  revalidatePath(`/customers/${id}/edit`);
  return { success: true, isActive: nextActive, message: "Status pelanggan diperbarui." };
}

/**
 * Pencarian wilayah Indonesia secara bertingkat.
 */
/**
 * Pencarian wilayah Indonesia melalui satu RPC database.
 * Autentikasi dan pemeriksaan izin dilakukan di dalam RPC yang sama
 * dengan query wilayah, sehingga tidak ada lookup profil/izin terpisah.
 */
export async function searchCustomerRegionsAction(
  level: RegionLevel,
  keyword: string,
  parentId: string
): Promise<RegionSearchResult> {
  const searchKeyword = keyword.trim().slice(0, 80);
  if (searchKeyword.length === 1) {
    return {
      data: [],
      error: "Ketik minimal 2 huruf atau pilih dari daftar wilayah.",
    };
  }

  if (!["province", "regency", "district", "village"].includes(level)) {
    return { data: [], error: "Tingkat wilayah tidak valid." };
  }

  if (level !== "province" && !parentId.trim()) {
    return { data: [], error: "Pilih wilayah induk terlebih dahulu." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_indonesia_regions", {
    p_level: level,
    p_keyword: searchKeyword,
    p_parent_id: parentId,
    p_required_permission: "master.create",
  });

  if (error) {
    console.error("Region search RPC failed:", error);
    const message = error.code === "42501"
      ? "Anda tidak memiliki izin untuk mencari data wilayah."
      : "Gagal mencari data wilayah. Silakan coba kembali.";
    return { data: [], error: message };
  }

  return {
    data: (data ?? []).map((item: { id: string; name: string }) => ({
      id: item.id,
      name: item.name,
    })),
    error: "",
  };
}


/**
 * Mengambil kode pos dari master wilayah lokal berdasarkan ID desa/kelurahan.
 */
export async function searchCustomerPostalCodeAction(villageId: string): Promise<{ postalCode: string; error: string }> {
  const auth = await getAuthorizationContext("master.create");
  if (!auth.user || !auth.authorized) {
    return { postalCode: "", error: "Anda tidak memiliki izin mengakses rekomendasi kode pos." };
  }

  const normalizedVillageId = villageId.trim();
  if (!/^\d{10}$/.test(normalizedVillageId)) {
    return { postalCode: "", error: "Kode wilayah desa/kelurahan tidak valid." };
  }

  const { data, error } = await auth.supabase
    .from("indonesia_villages")
    .select("postal_code")
    .eq("id", normalizedVillageId)
    .maybeSingle();

  if (error) {
    console.error("Local postal code lookup failed:", error);
    return { postalCode: "", error: "Gagal mengambil kode pos dari database lokal." };
  }

  const postalCode = typeof data?.postal_code === "string" ? data.postal_code : "";
  if (!/^\d{5}$/.test(postalCode)) {
    return { postalCode: "", error: "Kode pos belum tersedia untuk desa/kelurahan ini." };
  }

  return { postalCode, error: "" };
}
