import { getAuthenticatedContext } from "@/lib/auth/authorization";

export async function getWarehouseMasterContext() {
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
