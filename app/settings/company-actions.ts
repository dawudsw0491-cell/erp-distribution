"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAuthorizationContext } from "@/lib/auth/authorization";

const value = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export async function saveCompanyProfileAction(form: FormData): Promise<never> {
  const companyName = value(form, "company_name");
  const legalName = value(form, "legal_name");
  const logoUrl = value(form, "logo_url");
  const address = value(form, "address");
  const phone = value(form, "phone");
  const email = value(form, "email");
  const website = value(form, "website");
  const taxNumber = value(form, "tax_number");

  const validUrl = (input: string) => !input || /^https?:\/\//i.test(input);
  const validEmail = (input: string) => !input || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input);

  if (
    !companyName || companyName.length > 160 || legalName.length > 200 ||
    address.length > 2000 || phone.length > 40 || email.length > 160 ||
    website.length > 200 || taxNumber.length > 80 ||
    !validUrl(logoUrl) || !validUrl(website) || !validEmail(email)
  ) redirect("/settings?error=invalid_company_profile");

  const { supabase, user, profile, authorized } = await getAuthorizationContext("users.manage");
  if (!user) redirect("/login");
  if (!profile || !authorized) redirect("/settings?error=permission_denied");

  const { error } = await supabase.from("company_profile").upsert({
    id: 1,
    company_name: companyName,
    legal_name: legalName || null,
    logo_url: logoUrl || null,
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

  revalidatePath("/settings");
  revalidatePath("/sales/invoices");
  revalidatePath("/sales");
  redirect("/settings?saved=company_profile");
}
