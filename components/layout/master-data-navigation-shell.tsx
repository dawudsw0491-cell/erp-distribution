"use client";

import { Suspense, type ReactNode } from "react";
import ErpSidebar from "@/components/layout/erp-sidebar";
import BackLinkStyler from "@/components/layout/back-link-styler";
import CustomerNavigationProgress from "@/app/customers/customer-navigation-progress";
import RouteStateObserver from "@/components/layout/route-state-observer";

export default function MasterDataNavigationShell({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="hexa-app-navigation-shell flex h-dvh min-h-0 w-full overflow-hidden bg-slate-100">
      <ErpSidebar persistent activePath="/" />
      <div className="hexa-app-main relative h-full min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-y-contain">
        <BackLinkStyler />
        <Suspense fallback={null}>
          <RouteStateObserver />
        </Suspense>
        <Suspense fallback={null}>
          <CustomerNavigationProgress />
        </Suspense>
        {children}
      </div>
    </div>
  );
}
