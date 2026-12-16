"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

function isStandaloneRoute(pathname: string) {
  return pathname === "/login" || pathname.startsWith("/change-password");
}

export default function NavigationProgress() {
  const pathname = usePathname() || "/";
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [isLoading, setIsLoading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setIsLoading(false);
    window.dispatchEvent(new Event("hexa:navigation-end"));
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, [routeKey]);

  useEffect(() => {
    function clearProgress(announce = true) {
      setIsLoading(false);
      if (announce) window.dispatchEvent(new Event("hexa:navigation-end"));
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }

    function startProgress(announce = true) {
      setIsLoading(true);
      if (announce) window.dispatchEvent(new Event("hexa:navigation-start"));
      if (timerRef.current) clearTimeout(timerRef.current);
      // Prevent a stuck indicator when an intercepted request fails without a route change.
      timerRef.current = setTimeout(clearProgress, 15000);
    }

    function handleClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;

      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;

      const destination = new URL(link.href, window.location.href);
      if (destination.origin !== window.location.origin) return;
      if (destination.pathname === pathname && destination.search === window.location.search) return;

      startProgress();
    }

    function handleSubmit(event: SubmitEvent) {
      if (event.target instanceof HTMLFormElement) startProgress();
    }

    function handlePopState() {
      const current = `${pathname}${window.location.search}`;
      const destination = `${window.location.pathname}${window.location.search}`;
      if (current !== destination) startProgress();
    }

    document.addEventListener("click", handleClick, true);
    document.addEventListener("submit", handleSubmit, true);
    window.addEventListener("popstate", handlePopState);
    const handleExternalNavigationStart = () => startProgress(false);
    const handleExternalNavigationEnd = () => clearProgress(false);
    window.addEventListener("hexa:navigation-start", handleExternalNavigationStart);
    window.addEventListener("hexa:navigation-end", handleExternalNavigationEnd);

    return () => {
      document.removeEventListener("click", handleClick, true);
      document.removeEventListener("submit", handleSubmit, true);
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("hexa:navigation-start", handleExternalNavigationStart);
      window.removeEventListener("hexa:navigation-end", handleExternalNavigationEnd);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [pathname]);

  if (!isLoading) return null;

  const standalone = isStandaloneRoute(pathname);
  return (
    <div
      className={`hexa-global-route-progress${standalone ? " hexa-global-route-progress--standalone" : ""}`}
      role="status"
      aria-label="Memuat halaman"
    >
      <span />
    </div>
  );
}
