"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Normalizes existing parent navigation links into one Back control. */
export default function BackLinkStyler() {
  const pathname = usePathname();

  useEffect(() => {
    const apply = () => {
      const main = document.querySelector("main");
      if (!main) return;
      const heading = main.querySelector("h1") as HTMLHeadingElement | null;
      if (!heading) return;

      const labelOf = (node: Element) =>
        (node.textContent ?? "").replace(/\s+/g, " ").trim();

      const explicitBack = Array.from(main.querySelectorAll("a[href]"))
        .filter((node) => /^(?:←\s*.+|Back|Kembali(?:\s+ke)?\b.*)$/i.test(labelOf(node)))
        .sort((a, b) => {
          const da = Math.abs(a.getBoundingClientRect().top - heading.getBoundingClientRect().top);
          const db = Math.abs(b.getBoundingClientRect().top - heading.getBoundingClientRect().top);
          return da - db;
        })[0] as HTMLAnchorElement | undefined;

      // Only inspect semantic breadcrumb containers. Generic div/p elements
      // can contain "/" in dropdown labels and must never be treated as navigation.
      const breadcrumb = Array.from(
        main.querySelectorAll("nav[aria-label*='breadcrumb' i], ol[aria-label*='breadcrumb' i], [aria-label*='breadcrumb' i], [class~='breadcrumb'], [class*='breadcrumb-']")
      )
        .filter((node) => !node.contains(heading) && node.querySelector("a[href]"))
        .sort((a, b) => labelOf(a).length - labelOf(b).length)[0] as HTMLElement | undefined;

      const breadcrumbLinks = breadcrumb
        ? Array.from(breadcrumb.querySelectorAll("a[href]")) as HTMLAnchorElement[]
        : [];
      const breadcrumbParent = breadcrumbLinks.length
        ? breadcrumbLinks[breadcrumbLinks.length - 1]
        : undefined;

      const back = explicitBack ?? breadcrumbParent;
      if (!back) return;

      // Do not change the href: the existing parent destination is preserved.
      if (back.textContent !== "← Back") back.textContent = "← Back";
      if (back.getAttribute("aria-label") !== "Kembali ke halaman sebelumnya") {
        back.setAttribute("aria-label", "Kembali ke halaman sebelumnya");
      }
      if (back.classList.contains("hexa-back-glass")) back.classList.remove("hexa-back-glass");
      if (!back.classList.contains("hexa-back-solid")) back.classList.add("hexa-back-solid");

      if (breadcrumb && breadcrumb !== back && !breadcrumb.contains(back)) {
        breadcrumb.hidden = true;
        breadcrumb.setAttribute("aria-hidden", "true");
      } else if (breadcrumb && breadcrumb.contains(back)) {
        // Move the parent link out before hiding the breadcrumb container.
        breadcrumb.parentElement?.insertBefore(back, breadcrumb);
        breadcrumb.hidden = true;
        breadcrumb.setAttribute("aria-hidden", "true");
      }

      const headingGroup = heading.parentElement ?? heading;
      let stack = headingGroup.parentElement?.classList.contains("hexa-deep-heading-stack")
        ? headingGroup.parentElement as HTMLElement
        : null;
      if (!stack) {
        stack = document.createElement("div");
        stack.className = "hexa-deep-heading-stack";
        headingGroup.parentElement?.insertBefore(stack, headingGroup);
        stack.appendChild(headingGroup);
      }

      let row = stack.querySelector(".hexa-deep-back-row") as HTMLElement | null;
      if (!row) {
        row = document.createElement("div");
        row.className = "hexa-deep-back-row";
        stack.insertBefore(row, stack.firstChild);
      }
      if (back.parentElement !== row) row.appendChild(back);
    };

    apply();
    const observer = new MutationObserver(() => apply());
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [pathname]);

  return null;
}
