"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export default function CustomerNavigationProgress() {
  const pathname = usePathname() || "";
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [isLoading, setIsLoading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setIsLoading(false);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, [routeKey]);

  useEffect(() => {
    function startProgress() {
      setIsLoading(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setIsLoading(false);
        timerRef.current = null;
      }, 15000);
    }

    function handleClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const destination = new URL(link.href, window.location.href);
      const isCustomerRoute = (path: string) => path === "/customers" || path.startsWith("/customers/");
      if (destination.origin !== window.location.origin || (!isCustomerRoute(pathname) && !isCustomerRoute(destination.pathname))) return;
      const current = `${pathname}${window.location.search}`;
      const next = `${destination.pathname}${destination.search}`;
      if (current !== next) startProgress();
    }

    function handleSubmit(event: SubmitEvent) {
      if (event.target instanceof HTMLFormElement && (pathname === "/customers" || pathname.startsWith("/customers/"))) startProgress();
    }

    function handleExplicitStart() {
      if (pathname === "/customers" || pathname.startsWith("/customers/")) startProgress();
    }

    function handlePopState() {
      const isCustomerRoute = (path: string) => path === "/customers" || path.startsWith("/customers/");
      if (isCustomerRoute(pathname) || isCustomerRoute(window.location.pathname)) startProgress();
    }

    document.addEventListener("click", handleClick, true);
    document.addEventListener("submit", handleSubmit, true);
    window.addEventListener("popstate", handlePopState);
    window.addEventListener("hexa:customer-navigation-start", handleExplicitStart);
    return () => {
      document.removeEventListener("click", handleClick, true);
      document.removeEventListener("submit", handleSubmit, true);
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("hexa:customer-navigation-start", handleExplicitStart);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [pathname]);

  if (!isLoading) return null;
  return (
    <div className="hexa-customer-route-progress" role="status" aria-label="Memuat halaman pelanggan">
      <span />
    </div>
  );
}
