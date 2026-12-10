
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAuthenticatedContext } from "@/lib/auth/authorization";

export type WarehouseActionState = {
  error?: string;
  success?: string;
};

function getString(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

async function getWarehouseMasterContext() {
  const context = await getAuthenticatedContext();

  if (!context.user || !context.profile) {
    return { ...context, authorized: false };
  }

  const { data, error } = await context.supabase.rpc(
    "can_manage_warehouse_master"
  );

  return {
    ...context,
    authorized: !error && data === true,
  };
}

export async function createWarehouseAction(
  _prevState: WarehouseActionState,
  formData: FormData
): Promise<WarehouseActionState> {
  const auth = await getWarehouseMasterContext();

  if (!auth.user || !auth.authorized) {
    return { error: "Anda tidak memiliki izin membuat warehouse." };
  }

  const warehouseCode = getString(formData, "warehouse_code").toUpperCase();
  const warehouseName = getString(formData, "warehouse_name");

  if (!warehouseCode || !warehouseName) {
    return { error: "Kode dan nama warehouse wajib diisi." };
  }

  if (!/^[A-Z0-9._-]+$/.test(warehouseCode)) {
    return { error: "Format kode warehouse tidak valid." };
  }

  const { data: existingWarehouse, error: checkError } =
    await auth.supabase
      .from("warehouses")
      .select("id")
      .eq("warehouse_code", warehouseCode)
      .maybeSingle();

  if (checkError) {
    return { error: "Gagal memeriksa kode warehouse." };
  }

  if (existingWarehouse) {
    return { error: "Kode warehouse sudah digunakan." };
  }

  const { error } = await auth.supabase.from("warehouses").insert({
    warehouse_code: warehouseCode,
    warehouse_name: warehouseName,
    address: getString(formData, "address") || null,
    city: getString(formData, "city") || null,
    province: getString(formData, "province") || null,
    postal_code: getString(formData, "postal_code") || null,
    contact_person: getString(formData, "contact_person") || null,
    phone: getString(formData, "phone") || null,
    is_active: true,
  });

  if (error) {
    if (error.code === "23505") {
      return { error: "Kode warehouse sudah digunakan." };
    }

    return {
      error: "Gagal menyimpan warehouse. Periksa kembali data dan hak akses.",
    };
  }

  revalidatePath("/warehouses");
  redirect("/warehouses?success=created");
}

export async function updateWarehouseStatusAction(
  formData: FormData
): Promise<{ success: boolean; isActive?: boolean; message: string }> {
  const warehouseId = getString(formData, "warehouse_id");
  const nextStatus = getString(formData, "is_active");
  if (!/^[0-9a-f-]{36}$/i.test(warehouseId) || !["true", "false"].includes(nextStatus)) {
    return { success: false, message: "Data status warehouse tidak valid." };
  }
  const auth = await getWarehouseMasterContext();
  if (!auth.user) return { success: false, message: "Sesi login tidak valid." };
  if (!auth.authorized) return { success: false, message: "Anda tidak memiliki izin mengubah status warehouse." };
  const nextActive = nextStatus === "true";
  const { data, error } = await auth.supabase.from("warehouses").update({ is_active: nextActive }).eq("id", warehouseId).select("id").maybeSingle();
  if (error || !data) {
    console.error("Warehouse status update failed:", error);
    return { success: false, message: "Gagal mengubah status warehouse." };
  }
  revalidatePath("/warehouses");
  revalidatePath(`/warehouses/${warehouseId}`);
  revalidatePath(`/warehouses/${warehouseId}/edit`);
  return { success: true, isActive: nextActive, message: "Status warehouse diperbarui." };
}

export async function updateWarehouseAction(
  warehouseId: string,
  _prevState: WarehouseActionState,
  formData: FormData
): Promise<WarehouseActionState> {
  const auth = await getWarehouseMasterContext();

  if (!auth.user || !auth.authorized) {
    return { error: "Anda tidak memiliki izin mengubah warehouse." };
  }

  if (!warehouseId || !/^[0-9a-f-]{36}$/i.test(warehouseId)) {
    return { error: "ID warehouse tidak valid." };
  }

  const warehouseName = getString(formData, "warehouse_name");

  if (!warehouseName) {
    return { error: "Nama warehouse wajib diisi." };
  }

  const { data: existing, error: lookupError } = await auth.supabase
    .from("warehouses")
    .select("id")
    .eq("id", warehouseId)
    .maybeSingle();

  if (lookupError || !existing) {
    return { error: "Warehouse tidak ditemukan." };
  }

  const { data, error } = await auth.supabase
    .from("warehouses")
    .update({
      warehouse_name: warehouseName,
      address: getString(formData, "address") || null,
      city: getString(formData, "city") || null,
      province: getString(formData, "province") || null,
      postal_code: getString(formData, "postal_code") || null,
      contact_person: getString(formData, "contact_person") || null,
      phone: getString(formData, "phone") || null,
    })
    .eq("id", warehouseId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return { error: "Gagal memperbarui data warehouse atau akses perubahan ditolak." };
  }

  revalidatePath("/warehouses");
  revalidatePath(`/warehouses/${warehouseId}`);
  revalidatePath(`/warehouses/${warehouseId}/edit`);

  redirect(`/warehouses/${warehouseId}`);
}
