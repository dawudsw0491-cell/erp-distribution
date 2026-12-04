"use server";

import { scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSettingsOwner } from "../settings-admin-guard";

const scrypt = promisify(scryptCallback);

async function verifyOwnerPin(pin: string, storedHash: string, pepper: string) {
  const [algorithm, salt, storedKey] = storedHash.split("$");
  if (algorithm !== "scrypt" || !salt || !storedKey || !/^[a-f0-9]{128}$/i.test(storedKey)) {
    return false;
  }

  const derivedKey = (await scrypt(`${pin}:${pepper}`, salt, 64)) as Buffer;
  const storedBuffer = Buffer.from(storedKey, "hex");
  return storedBuffer.length === derivedKey.length && timingSafeEqual(derivedKey, storedBuffer);
}

async function listStorageFiles(
  storage: ReturnType<typeof import("@/lib/supabase/admin").getSupabaseAdmin>["storage"],
  prefix = ""
): Promise<string[]> {
  const paths: string[] = [];
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await storage.from("company-logos").list(prefix, {
      limit: pageSize,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw new Error("storage_list_failed");

    for (const entry of data ?? []) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id === null) {
        paths.push(...(await listStorageFiles(storage, path)));
      } else {
        paths.push(path);
      }
    }

    if (!data || data.length < pageSize) break;
  }

  return paths;
}

export async function resetDatabaseAction(form: FormData): Promise<never> {
  const { userId, admin } = await requireSettingsOwner();
  const pin = String(form.get("owner_pin") ?? "").trim();
  const confirmation = String(form.get("confirmation") ?? "").trim();

  if (!/^\d{4}$/.test(pin)) redirect("/settings/database-reset?error=invalid_pin");
  if (confirmation !== "RESET HEXA CORE") redirect("/settings/database-reset?error=confirmation_mismatch");

  const pepper = process.env.PIN_PEPPER;
  if (!pepper) redirect("/settings/database-reset?error=security_config");

  const { data: profile, error: profileError } = await admin
    .from("user_profiles")
    .select("id,is_active,pin_hash,pin_failed_attempts,pin_locked_until")
    .eq("id", userId)
    .maybeSingle();

  if (profileError || !profile || !profile.is_active || !profile.pin_hash) {
    redirect("/settings/database-reset?error=owner_credential_unavailable");
  }

  if (profile.pin_locked_until && new Date(profile.pin_locked_until).getTime() > Date.now()) {
    redirect("/settings/database-reset?error=pin_locked");
  }

  const validPin = await verifyOwnerPin(pin, profile.pin_hash, pepper);
  if (!validPin) {
    const { error: failureError } = await admin.rpc("register_pin_failure", {
      target_user_id: userId,
    });
    if (failureError) console.error("Owner reset PIN failure registration failed:", failureError.message);
    redirect("/settings/database-reset?error=invalid_owner_pin");
  }

  const { error: resetPinError } = await admin.rpc("reset_pin_failures", {
    target_user_id: userId,
  });
  if (resetPinError) console.error("Owner reset PIN counter reset failed:", resetPinError.message);

  let logoPaths: string[];
  try {
    logoPaths = await listStorageFiles(admin.storage);
  } catch (error) {
    console.error("Company logo storage inventory failed:", error);
    redirect("/settings/database-reset?error=storage_cleanup_failed");
  }

  if (logoPaths.length > 0) {
    for (let index = 0; index < logoPaths.length; index += 100) {
      const { error: removeError } = await admin.storage
        .from("company-logos")
        .remove(logoPaths.slice(index, index + 100));
      if (removeError) {
        console.error("Company logo storage cleanup failed:", removeError.message);
        redirect("/settings/database-reset?error=storage_cleanup_failed");
      }
    }
  }

  const { data: resetResult, error: resetError } = await admin.rpc("reset_business_data", {
    p_requested_by: userId,
  });

  if (resetError) {
    // The logo objects have already been removed; avoid leaving a stale public URL
    // if the database transaction itself is rejected.
    const { error: logoReferenceError } = await admin
      .from("company_profile")
      .update({ logo_url: null, updated_at: new Date().toISOString() })
      .eq("id", 1);
    if (logoReferenceError) console.error("Logo reference cleanup after failed reset:", logoReferenceError.message);
    console.error("Business database reset failed:", resetError.message);
    redirect("/settings/database-reset?error=reset_failed");
  }

  const deletedTotal = Number(resetResult?.deleted_total ?? 0);
  for (const path of [
    "/settings",
    "/products",
    "/customers",
    "/suppliers",
    "/warehouses",
    "/inventory",
    "/purchases",
    "/sales",
    "/sales/invoices",
    "/sales/returns",
  ]) {
    revalidatePath(path);
  }

  redirect(`/settings/database-reset?reset=success&deleted=${deletedTotal}`);
}
