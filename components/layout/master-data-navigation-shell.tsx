"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import ErpSidebar from "@/components/layout/erp-sidebar";
import BackLinkStyler from "@/components/layout/back-link-styler";
import RouteStateObserver from "@/components/layout/route-state-observer";

function SystemFooter() {
  const pathname = usePathname();
  const [pageReady, setPageReady] = useState(false);
  useEffect(() => { setPageReady(false); const frame = window.requestAnimationFrame(() => setPageReady(true)); return () => window.cancelAnimationFrame(frame); }, [pathname]);
  if (!pageReady || pathname === "/" || pathname === "/login" || pathname.startsWith("/change-password")) return null;
  return (
    <footer className="hexa-system-footer flex w-full flex-col items-center justify-center gap-1 px-4 py-4 text-center">
      <span className="text-[11px] font-extrabold tracking-wide">Powered by Hexa Core</span>
      <span className="text-[10px] font-semibold italic tracking-wide">• Dynamic System Workflow •</span>
    </footer>
  );
}

export default function MasterDataNavigationShell({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="hexa-app-navigation-shell flex h-dvh min-h-0 w-full overflow-hidden bg-slate-100">
      <ErpSidebar persistent activePath="/" />
      <div className="hexa-app-main relative h-full min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain">
        <BackLinkStyler />
        <Suspense fallback={null}>
          <RouteStateObserver />
        </Suspense>
        {children}
        <Suspense fallback={null}>
          <SystemFooter />
        </Suspense>
      </div>
    </div>
  );
}
