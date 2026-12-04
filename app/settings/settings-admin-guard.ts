import { redirect } from "next/navigation";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function requireSettingsOwner() {
  const context = await getAuthorizationContext("users.manage");
  if (!context.user) redirect("/login");
  if (!context.profile || !context.authorized) redirect("/settings?error=permission_denied");
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from("user_roles")
    .select("roles!inner(role_code,is_active)")
    .eq("user_id", context.user.id)
    .eq("roles.role_code", "owner")
    .eq("roles.is_active", true)
    .maybeSingle();
  if (error || !data) redirect("/settings?error=owner_required");
  return { userId: context.user.id, admin };
}
