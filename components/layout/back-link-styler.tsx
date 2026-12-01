"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const MODULE_AND_SUBMODULE_INDEXES = new Set([
  "/master-data", "/products", "/customers", "/suppliers", "/warehouses",
  "/product-categories", "/product-models", "/product-attributes",
  "/product-attribute-values", "/purchases", "/sales", "/sales/invoices",
  "/returns", "/inventory", "/inventory/balances", "/inventory/movements",
  "/inventory/opname", "/inventory/transfers", "/inventory/units",
  "/accounting", "/reports", "/settings", "/users",
  "/products/[id]/variants",
]);

function isDetailOrFormRoute(pathname: string) {
  const normalized = pathname.replace(/\\/$/, "") || "/";
  const segments = normalized.split("/").filter(Boolean);
  const isVariantIndex = /^\\/products\\/[^/]+\\/variants$/.test(normalized);
  return segments.length >= 2 && !MODULE_AND_SUBMODULE_INDEXES.has(normalized) && !isVariantIndex;
}

/** Enforces the Product Master back-arrow placement on every nested detail/form page. */
export default function BackLinkStyler() {
  const pathname = usePathname();

  useEffect(() => {
    const main = document.querySelector("main");
    if (!main) return;
    const heading = main.querySelector("h1") as HTMLHeadingElement | null;
    if (!heading) return;

    const isTarget = isDetailOrFormRoute(pathname);
    const labelOf = (node: Element) =>
      (node.textContent ?? "").replace(/\\s+/g, " ").trim();
    const backCandidates = Array.from(main.querySelectorAll("a[href]"))
      .filter((node) => /^(?:←\\s*.+|Back|Kembali(?:\\s+ke)?\\b.*)$/i.test(labelOf(node)))
      .sort((a, b) =>
        Math.abs(a.getBoundingClientRect().top - heading.getBoundingClientRect().top) -
        Math.abs(b.getBoundingClientRect().top - heading.getBoundingClientRect().top)
      ) as HTMLAnchorElement[];

    if (!isTarget) {
      // Module and submodule index pages intentionally have no back control.
      return;
    }

    let back = backCandidates[0];
    if (!back) {
      const segments = pathname.replace(/\\/$/, "").split("/").filter(Boolean);
      const parentPath = segments.length > 1 ? "/" + segments.slice(0, -1).join("/") : "/";
      back = document.createElement("a");
      back.href = parentPath;
      back.setAttribute("data-hexa-generated-back", "true");
    }

    back.setAttribute("aria-label", "Kembali ke halaman sebelumnya");
    back.setAttribute("title", "Kembali");
    back.classList.remove("hexa-back-glass");
    back.classList.add("hexa-back-solid");
    back.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"></path><path d="m12 19-7-7 7-7"></path></svg>';

    // Put arrow immediately before the title, never in the right-side action area.
    const headingParent = heading.parentElement;
    if (!headingParent) return;
    let titleRow = headingParent.querySelector(":scope > .hexa-submodule-title-row") as HTMLDivElement | null;
    if (!titleRow) {
      titleRow = document.createElement("div");
      titleRow.className = "hexa-submodule-title-row";
      headingParent.insertBefore(titleRow, heading);
      titleRow.appendChild(heading);
    }
    if (back.parentElement !== titleRow || back.nextElementSibling !== heading) {
      titleRow.insertBefore(back, heading);
    }

    // Remove duplicate legacy back links so only the title-leading arrow remains.
    backCandidates.slice(1).forEach((candidate) => {
      if (candidate !== back) candidate.hidden = true;
    });

    // Remove legacy filled-card treatment from primary header actions.
    main.querySelectorAll("header a[href]").forEach((node) => {
      const link = node as HTMLAnchorElement;
      if (!/(?:bg-blue-600|bg-blue-700|rounded-lg)/.test(link.className)) return;
      link.classList.remove(
        "rounded-lg", "rounded-md", "bg-blue-600", "bg-blue-700",
        "text-white", "shadow-sm", "px-4", "px-5", "py-2", "py-2.5", "py-3"
      );
      link.classList.add("hexa-header-action-link");
    });
  }, [pathname]);

  return null;
}
