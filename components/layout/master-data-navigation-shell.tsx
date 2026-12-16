"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import ErpSidebar from "@/components/layout/erp-sidebar";
import BackLinkStyler from "@/components/layout/back-link-styler";
import RouteStateObserver from "@/components/layout/route-state-observer";
import MasterDataLoading from "@/components/layout/master-data-loading";

const LOADING_MARKERS = [
  "[data-hexa-loading='true']",
  ".hexa-global-loading-screen",
  ".hexa-customer-loading-screen",
  ".hexa-global-route-progress",
  ".hexa-customer-route-progress",
].join(", ");

function SystemFooter() {
  const pathname = usePathname();
  const [pageReady, setPageReady] = useState(false);

  useEffect(() => {
    setPageReady(false);

    let frame = 0;
    const isPageLoading = () => document.querySelector(LOADING_MARKERS) !== null;

    const syncVisibility = () => {
      if (isPageLoading()) {
        if (frame) {
          window.cancelAnimationFrame(frame);
          frame = 0;
        }
        setPageReady(false);
        return;
      }

      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        setPageReady(!isPageLoading());
      });
    };

    const handleNavigationStart = () => {
      if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
      setPageReady(false);
    };

    const observer = new MutationObserver(syncVisibility);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "data-hexa-loading"],
    });

    window.addEventListener("hexa:navigation-start", handleNavigationStart);
    window.addEventListener("hexa:navigation-end", syncVisibility);
    syncVisibility();

    return () => {
      observer.disconnect();
      window.removeEventListener("hexa:navigation-start", handleNavigationStart);
      window.removeEventListener("hexa:navigation-end", syncVisibility);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [pathname]);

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
        <div className="hexa-page-content">
          <Suspense fallback={<MasterDataLoading />}>
            {children}
          </Suspense>
        </div>
        <Suspense fallback={null}>
          <SystemFooter />
        </Suspense>
      </div>
    </div>
  );
}
