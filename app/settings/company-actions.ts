"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const value = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

const getCompanyLogoPath = (logoUrl: string | null): string | null => {
  if (!logoUrl) return null;

  try {
    const url = new URL(logoUrl);
    const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!configuredUrl || url.origin !== new URL(configuredUrl).origin) return null;

    const marker = "/storage/v1/object/public/company-logos/";
    const markerIndex = url.pathname.indexOf(marker);
    if (markerIndex < 0) return null;

    const path = url.pathname.slice(markerIndex + marker.length);
    const decodedPath = path ? decodeURIComponent(path) : "";
    return decodedPath.startsWith("company/") ? decodedPath : null;
  } catch {
    return null;
  }
};

export async function saveCompanyProfileAction(form: FormData): Promise<never> {
  const companyName = value(form, "company_name");
  const legalName = value(form, "legal_name");
  const address = value(form, "address");
  const phone = value(form, "phone");
  const email = value(form, "email");
  const website = value(form, "website");
  const taxNumber = value(form, "tax_number");
  const logoFile = form.get("logo_file");

  const validUrl = (input: string) => !input || /^https?:\/\//i.test(input);
  const validEmail = (input: string) => !input || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input);

  const { supabase, user, profile, authorized } = await getAuthorizationContext("users.manage");
  if (!user) redirect("/login");
  if (!profile || !authorized) redirect("/settings?error=permission_denied");

  if (form.get("remove_logo") === "true") {
    const { data: currentLogo, error: readLogoError } = await supabase
      .from("company_profile")
      .select("logo_url")
      .eq("id", 1)
      .maybeSingle();

    if (readLogoError) {
      console.error("Read company logo failed", readLogoError);
      redirect("/settings?error=company_logo_remove_failed");
    }

    const logoPath = getCompanyLogoPath(currentLogo?.logo_url ?? null);
    const admin = getSupabaseAdmin();

    if (logoPath) {
      const { error: storageError } = await admin.storage
        .from("company-logos")
        .remove([logoPath]);

      if (storageError) {
        console.error("Delete company logo from storage failed", storageError);
        redirect("/settings?error=company_logo_storage_delete_failed");
      }
    }

    const { error: updateLogoError } = await admin
      .from("company_profile")
      .update({ logo_url: null, updated_by: user.id, updated_at: new Date().toISOString() })
      .eq("id", 1);

    if (updateLogoError) {
      console.error("Clear company logo reference failed", updateLogoError);
      redirect("/settings?error=company_logo_remove_failed");
    }

    revalidatePath("/settings");
    revalidatePath("/sales/invoices");
    revalidatePath("/sales");
    redirect("/settings?saved=company_logo_removed");
  }

  if (
    !companyName || companyName.length > 160 || legalName.length > 200 ||
    address.length > 2000 || phone.length > 40 || email.length > 160 ||
    website.length > 200 || taxNumber.length > 80 ||
    !validUrl(website) || !validEmail(email)
  ) redirect("/settings?error=invalid_company_profile");

  let logoUrl: string | null | undefined;
  if (logoFile instanceof File && logoFile.size > 0) {
    const allowedTypes: Record<string, string> = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
    };
    const extension = allowedTypes[logoFile.type];
    if (!extension || logoFile.size <= 0 || logoFile.size > 5 * 1024 * 1024) {
      redirect("/settings?error=invalid_logo_file");
    }

    const bytes = new Uint8Array(await logoFile.arrayBuffer());
    const isPng = bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
    const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isWebp = bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
    if ((logoFile.type === "image/png" && !isPng) || (logoFile.type === "image/jpeg" && !isJpeg) || (logoFile.type === "image/webp" && !isWebp)) {
      redirect("/settings?error=invalid_logo_file");
    }

    const path = `company/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("company-logos")
      .upload(path, logoFile, {
        cacheControl: "3600",
        contentType: logoFile.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("Company logo upload failed", uploadError);
      redirect("/settings?error=company_logo_upload_failed");
    }

    logoUrl = supabase.storage.from("company-logos").getPublicUrl(path).data.publicUrl;
  }

  const { data: currentProfile, error: readError } = await supabase
    .from("company_profile")
    .select("logo_url")
    .eq("id", 1)
    .maybeSingle();

  if (readError) {
    console.error("Read company profile failed", readError);
    redirect("/settings?error=company_profile_save_failed");
  }

  const { error } = await supabase.from("company_profile").upsert({
    id: 1,
    company_name: companyName,
    legal_name: legalName || null,
    ...(logoUrl !== undefined ? { logo_url: logoUrl } : {}),
    address: address || null,
    phone: phone || null,
    email: email || null,
    website: website || null,
    tax_number: taxNumber || null,
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  }, { onConflict: "id" });

  if (error) {
    if (logoUrl) {
      const uploadedPath = getCompanyLogoPath(logoUrl);
      if (uploadedPath) {
        const { error: rollbackError } = await getSupabaseAdmin().storage.from("company-logos").remove([uploadedPath]);
        if (rollbackError) console.error("Rollback uploaded company logo failed", rollbackError);
      }
    }
    console.error("Save company profile failed", error);
    redirect("/settings?error=company_profile_save_failed");
  }

  if (logoUrl && currentProfile?.logo_url) {
    const oldPath = getCompanyLogoPath(currentProfile.logo_url);
    if (oldPath) {
      const { error: cleanupError } = await getSupabaseAdmin().storage.from("company-logos").remove([oldPath]);
      if (cleanupError) console.error("Old company logo cleanup failed", cleanupError);
    }
  }

  revalidatePath("/settings");
  revalidatePath("/sales/invoices");
  revalidatePath("/sales");
  redirect("/settings?saved=company_profile");
}
