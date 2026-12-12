"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function RouteStateObserver() {
  const pathname = usePathname() || "/";

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("hexa:route-state", { detail: { pathname } })
    );
  }, [pathname]);

  return null;
}
