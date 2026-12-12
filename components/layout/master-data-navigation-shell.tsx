"use client";

import { Suspense, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import ErpSidebar from "@/components/layout/erp-sidebar";
import BackLinkStyler from "@/components/layout/back-link-styler";
import CustomerNavigationProgress from "@/app/customers/customer-navigation-progress";

const STANDALONE_PATHS = ["/login", "/change-password"];

function isStandalonePath(path: string) {
  return STANDALONE_PATHS.some(
    (base) => path === base || path.startsWith(`${base}/`)
  );
}

/*
 * This is the only shell child that reads the active route. With cacheComponents
 * enabled, usePathname can suspend on dynamic routes. Its boundary is deliberately
 * limited to the sidebar slot so page loading never replaces the application shell.
 */
function RouteAwareSidebar() {
  const pathname = usePathname() || "";
  if (isStandalonePath(pathname)) return null;
  return <ErpSidebar persistent activePath={pathname} />;
}

export default function MasterDataNavigationShell({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="flex h-dvh min-h-0 w-full overflow-hidden bg-slate-100">
      <Suspense fallback={<ErpSidebar persistent activePath="/" />}>
        <RouteAwareSidebar />
      </Suspense>
      <div className="relative h-full min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-y-contain">
        <BackLinkStyler />
        <Suspense fallback={null}>
          <CustomerNavigationProgress />
        </Suspense>
        {children}
      </div>
    </div>
  );
}
