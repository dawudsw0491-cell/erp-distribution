"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAuthorizationContext } from "@/lib/auth/authorization";

const value = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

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

    const { error: updateLogoError } = await supabase
      .from("company_profile")
      .update({ logo_url: null, updated_by: user.id, updated_at: new Date().toISOString() })
      .eq("id", 1);

    if (updateLogoError) {
      console.error("Remove company logo failed", updateLogoError);
      redirect("/settings?error=company_logo_remove_failed");
    }

    if (currentLogo?.logo_url) {
      const marker = "/storage/v1/object/public/company-logos/";
      const oldPath = currentLogo.logo_url.split(marker)[1];
      if (oldPath) {
        const { error: cleanupError } = await supabase.storage.from("company-logos").remove([decodeURIComponent(oldPath)]);
        if (cleanupError) console.error("Removed company logo storage cleanup failed", cleanupError);
      }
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
    if (!extension || logoFile.size > 5 * 1024 * 1024) {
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
    console.error("Save company profile failed", error);
    redirect("/settings?error=company_profile_save_failed");
  }

  if (logoUrl && currentProfile?.logo_url) {
    const marker = "/storage/v1/object/public/company-logos/";
    const oldPath = currentProfile.logo_url.split(marker)[1];
    if (oldPath) {
      const { error: cleanupError } = await supabase.storage.from("company-logos").remove([decodeURIComponent(oldPath)]);
      if (cleanupError) console.error("Old company logo cleanup failed", cleanupError);
    }
  }

  revalidatePath("/settings");
  revalidatePath("/sales/invoices");
  revalidatePath("/sales");
  redirect("/settings?saved=company_profile");
}
