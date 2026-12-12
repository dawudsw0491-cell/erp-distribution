"use client";

import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import ErpSidebar from "@/components/layout/erp-sidebar";
import BackLinkStyler from "@/components/layout/back-link-styler";
import CustomerNavigationProgress from "@/app/customers/customer-navigation-progress";

const STANDALONE_PATHS = ["/login", "/change-password"];

function isStandalonePath(path: string) {
  return STANDALONE_PATHS.some(
    (base) => path === base || path.startsWith(`${base}/`)
  );
}

export default function MasterDataNavigationShell({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname() || "";

  if (isStandalonePath(pathname)) return <>{children}</>;

  return (
    <div className="flex h-dvh min-h-0 w-full overflow-hidden bg-slate-100">
      <ErpSidebar persistent />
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
