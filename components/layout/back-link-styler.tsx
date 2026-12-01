"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Normalizes parent navigation and header actions to the Product Master style. */
export default function BackLinkStyler() {
  const pathname = usePathname();

  useEffect(() => {
    const apply = () => {
      const main = document.querySelector("main");
      if (!main) return;
      const heading = main.querySelector("h1") as HTMLHeadingElement | null;
      if (!heading) return;

      const labelOf = (node: Element) =>
        (node.textContent ?? "").replace(/\\s+/g, " ").trim();

      const explicitBack = Array.from(main.querySelectorAll("a[href]"))
        .filter((node) => /^(?:←\\s*.+|Back|Kembali(?:\\s+ke)?\\b.*)$/i.test(labelOf(node)))
        .sort((a, b) => {
          const da = Math.abs(a.getBoundingClientRect().top - heading.getBoundingClientRect().top);
          const db = Math.abs(b.getBoundingClientRect().top - heading.getBoundingClientRect().top);
          return da - db;
        })[0] as HTMLAnchorElement | undefined;

      const breadcrumb = Array.from(
        main.querySelectorAll("nav[aria-label*='breadcrumb' i], ol[aria-label*='breadcrumb' i], [aria-label*='breadcrumb' i], [class~='breadcrumb'], [class*='breadcrumb-']")
      )
        .filter((node) => !node.contains(heading) && node.querySelector("a[href]"))
        .sort((a, b) => labelOf(a).length - labelOf(b).length)[0] as HTMLElement | undefined;

      const breadcrumbLinks = breadcrumb
        ? Array.from(breadcrumb.querySelectorAll("a[href]")) as HTMLAnchorElement[]
        : [];
      const back = explicitBack ?? breadcrumbLinks[breadcrumbLinks.length - 1];
      if (back) {
        back.setAttribute("aria-label", "Kembali ke halaman sebelumnya");
        back.setAttribute("title", "Kembali");
        back.classList.remove("hexa-back-glass");
        back.classList.add("hexa-back-solid");

        // Match Product Master: compact arrow control immediately before the submodule title.
        if (!back.querySelector("svg")) {
          back.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"></path><path d="m12 19-7-7 7-7"></path></svg>';
        }
        if (back.parentElement === heading.parentElement && back.nextElementSibling !== heading) {
          heading.parentElement?.insertBefore(back, heading);
        }
        if (breadcrumb && breadcrumb !== back && !breadcrumb.contains(back)) {
          breadcrumb.hidden = true;
          breadcrumb.setAttribute("aria-hidden", "true");
        } else if (breadcrumb && breadcrumb.contains(back)) {
          breadcrumb.parentElement?.insertBefore(back, breadcrumb);
          breadcrumb.hidden = true;
          breadcrumb.setAttribute("aria-hidden", "true");
        }
      }

      // Remove legacy filled-card styling from primary actions in page headers.
      main.querySelectorAll("header a[href]").forEach((node) => {
        const link = node as HTMLAnchorElement;
        if (!/(?:bg-blue-600|bg-blue-700|rounded-lg)/.test(link.className)) return;
        link.classList.remove(
          "rounded-lg", "rounded-md", "bg-blue-600", "bg-blue-700",
          "text-white", "shadow-sm", "px-4", "px-5", "py-2", "py-2.5", "py-3"
        );
        link.classList.add("hexa-header-action-link");
      });
    };

    apply();
    const observer = new MutationObserver(() => apply());
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [pathname]);

  return null;
}
