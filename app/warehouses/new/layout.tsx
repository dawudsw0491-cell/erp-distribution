import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getAuthorizationContext } from "@/lib/auth/authorization";

export default async function NewWarehouseLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Warehouse creation is authenticated per request. Defer this layout to
  // request time so auth/Supabase time-dependent values are not prerendered.
  await connection();

  const auth = await getAuthorizationContext("master.create");

  if (!auth.user) redirect("/login");
  if (!auth.authorized) redirect("/");

  return children;
}
