import { redirect } from "next/navigation";
import { getAuthorizationContext } from "@/lib/auth/authorization";

export default async function NewWarehouseLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const auth = await getAuthorizationContext("master.create");

  if (!auth.user) redirect("/login");
  if (!auth.authorized) redirect("/");

  return children;
}
