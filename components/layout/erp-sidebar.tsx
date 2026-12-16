
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useEffect, useState } from "react";
import {
  LayoutDashboard,
  Database,
  Package,
  Users,
  Truck,
  Warehouse,
  ShoppingCart,
  Boxes,
  ChevronDown,
  ClipboardList,
  ShoppingBag,
  RotateCcw,
  Wallet,
  Settings,
  Menu,
  X,
} from "lucide-react";


type ErpSidebarProps = {
  activePath?: string;
  persistent?: boolean;
};

type MenuChild = {
  label: string;
  href: string;
  icon?: React.ReactNode;
};

type MenuGroup = {
  label: string;
  href?: string;
  icon: React.ReactNode;
  children?: MenuChild[];
};

const menuGroups: MenuGroup[] = [
  {
    label: "Dashboard",
    href: "/",
    icon: <LayoutDashboard size={18} />,
  },
  {
    label: "Master Data",
    href: "/master-data",
    icon: <Database size={18} />,
    children: [
      {
        label: "Master Product",
        href: "/products",
        icon: <Package size={16} />,
      },
      {
        label: "Pelanggan",
        href: "/customers",
        icon: <Users size={16} />,
      },
      {
        label: "Supplier",
        href: "/suppliers",
        icon: <Truck size={16} />,
      },
      {
        label: "Warehouse",
        href: "/warehouses",
        icon: <Warehouse size={16} />,
      },
    ],
  },
  {
    label: "Pembelian",
    href: "/purchases",
    icon: <ShoppingCart size={18} />,
  },
  {
    label: "Inventory",
    href: "/inventory",
    icon: <Boxes size={18} />,
    children: [
      {
        label: "Stock Balances",
        href: "/inventory/balances",
        icon: <Package size={16} />,
      },
      {
        label: "Stock Transfers",
        href: "/inventory/transfers",
        icon: <Truck size={16} />,
      },
      {
        label: "Stock Opname",
        href: "/inventory/opname",
        icon: <ClipboardList size={16} />,
      },
    ],
  },
  {
    label: "Penjualan",
    href: "/sales",
    icon: <ShoppingBag size={18} />,
  },
  {
    label: "Retur",
    href: "/returns",
    icon: <RotateCcw size={18} />,
  },
  {
    label: "Akuntansi & Laporan",
    href: "/accounting",
    icon: <Wallet size={18} />,
  },
  {
    label: "Pengaturan",
    href: "/settings",
    icon: <Settings size={18} />,
  },
];

function isRouteActive(currentPath: string, href: string) {
  if (href === "/") {
    return currentPath === "/";
  }

  return currentPath === href || currentPath.startsWith(`${href}/`);
}

function ErpSidebar({
  activePath = "/",
  persistent = false,
}: ErpSidebarProps) {
  const router = useRouter();
  const [currentPath, setCurrentPath] = useState(activePath);

  useEffect(() => {
    const syncRoute = (event?: Event) => {
      const detail = (event as CustomEvent<{ pathname?: string }> | undefined)?.detail;
      const nextPath = typeof detail?.pathname === "string"
        ? detail.pathname
        : window.location.pathname;
      setCurrentPath(nextPath || activePath);
      setMobileMenuOpen(false);
    };

    syncRoute();
    window.addEventListener("hexa:route-state", syncRoute as EventListener);
    window.addEventListener("popstate", syncRoute);
    return () => {
      window.removeEventListener("hexa:route-state", syncRoute as EventListener);
      window.removeEventListener("popstate", syncRoute);
    };
  }, [activePath]);
  // Warm the App Router cache before the user clicks a destination.
  // This changes navigation timing only; server authorization and data
  // fetching still run normally when the destination is requested.
  function prefetchDestination(href: string) {
    if (href.startsWith("/") && !href.startsWith("/#")) {
      router.prefetch(href);
    }
  }

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({ "Master Data": true });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!persistent || currentPath === "/login" || currentPath.startsWith("/change-password")) return null;

  function toggleGroup(label: string, currentlyExpanded: boolean) {
    setExpandedGroups((previous) => ({
      ...previous,
      [label]: !currentlyExpanded,
    }));
  }

  return (
    <>
      <button
        type="button"
        className={`erp-mobile-menu-trigger${mobileMenuOpen ? " is-sidebar-open" : ""}`}
        aria-label={mobileMenuOpen ? "Tutup navigasi" : "Buka navigasi"}
        aria-expanded={mobileMenuOpen}
        onClick={() => setMobileMenuOpen((open) => !open)}
      >
        <Menu size={21} />
      </button>
      <button
        type="button"
        className={`erp-mobile-menu-backdrop${mobileMenuOpen ? " is-open" : ""}`}
        aria-label="Tutup navigasi"
        aria-hidden={!mobileMenuOpen}
        tabIndex={mobileMenuOpen ? 0 : -1}
        onClick={() => setMobileMenuOpen(false)}
      />
      <aside className={`erp-sidebar flex h-full min-h-0 w-64 shrink-0 flex-col${mobileMenuOpen ? " is-mobile-open" : ""}`}>
        <button
          type="button"
          className="erp-mobile-menu-close"
          aria-label="Tutup navigasi"
          onClick={() => setMobileMenuOpen(false)}
        >
          <X size={20} />
        </button>
      <div className="erp-sidebar-brand px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="erp-sidebar-logo flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white shadow-[0_3px_9px_rgba(76,105,220,0.16)]">
            <Boxes size={22} />
          </div>

          <div>
            <h1 aria-label="HEXA CORE" className="hexa-wordmark inline-flex items-center text-[17px] font-black leading-none tracking-[0.015em]">
              <span className="hexa-brand-word">HEXA</span>
              <span className="hexa-brand-word hexa-brand-word-accent">CORE</span>
            </h1>
            <p className="hexa-enterprise-label text-[10px] font-extrabold uppercase tracking-[0.1em] text-white">
              Enterprise ERP System
            </p>
          </div>
        </div>
      </div>

      <nav className="erp-sidebar-navigation min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-y-contain px-5 py-5">

        {menuGroups.map((group) => {
          const hasChildren = Boolean(group.children?.length);

          const groupActive = group.children
            ? group.children.some((child) =>
                isRouteActive(currentPath, child.href)
              )
            : group.href
              ? isRouteActive(currentPath, group.href)
              : false;

          const isExpanded = expandedGroups[group.label] ?? groupActive;

          if (hasChildren) {
            return (
              <div key={group.label} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label, isExpanded)}
                  aria-expanded={isExpanded}
                  className={`erp-sidebar-menu-item group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${groupActive ? "text-white" : "text-slate-100 hover:text-cyan-200"}`}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className={`erp-nav-icon  transition-colors duration-200 ${
                        groupActive
                          ? "text-cyan-300"
                          : "text-sky-300 group-hover:text-cyan-200"
                      }`}
                    >
                      {group.icon}
                    </span>
                    {group.label}
                  </span>

                  <ChevronDown
                    size={16}
                    className={`shrink-0 transition-transform duration-[400ms] ease-in-out ${
                      isExpanded ? "rotate-180" : "rotate-0"
                    }`}
                  />
                </button>

                <div
                  className={`grid transition-all duration-[400ms] ease-in-out ${
                    isExpanded
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="min-h-0 overflow-hidden">
                    <div className="erp-sidebar-submenu ml-5 space-y-1 border-l border-sky-300/35 py-1 pl-3">
                      {group.children?.map((child) => {
                        const childActive = isRouteActive(
                          currentPath,
                          child.href
                        );

                        return (
                          <Link
                            key={child.href}
                            href={child.href}
                            prefetch={true}
                            onMouseEnter={() => prefetchDestination(child.href)}
                            onFocus={() => prefetchDestination(child.href)}
                            onTouchStart={() => prefetchDestination(child.href)}
                            onClick={() => setMobileMenuOpen(false)}
                            className={`erp-sidebar-submenu-item group/child flex items-center gap-2 rounded-md px-3 py-2 text-xs transition-colors duration-150 ${childActive ? "font-semibold text-cyan-200" : "font-semibold text-slate-100 hover:text-cyan-200"}`}
                          >
                            {child.icon && (
                              <span
                                className="erp-nav-icon text-sky-300 group-hover/child:text-cyan-200"
                              >
                                {child.icon}
                              </span>
                            )}

                            <span>{child.label}</span>

                            {childActive && (
                              <span className="ml-auto h-1.5 w-1.5 rounded-full bg-cyan-300" />
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          }

          return (
            <Link
              key={group.label}
              href={group.href || "#"}
              prefetch={true}
              onMouseEnter={() => prefetchDestination(group.href || "/")}
              onFocus={() => prefetchDestination(group.href || "/")}
              onTouchStart={() => prefetchDestination(group.href || "/")}
              onClick={() => setMobileMenuOpen(false)}
              className={`erp-sidebar-menu-item group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200 ${
                groupActive
                  ? "text-white"
                  : "font-semibold text-slate-100 hover:text-cyan-200"
              }`}
            >
              <span
                className="erp-nav-icon text-sky-300 group-hover:text-cyan-200"
              >
                {group.icon}
              </span>

              {group.label}

              {groupActive && (
                <span className="ml-auto h-1.5 w-1.5 rounded-full bg-blue-600" />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="erp-sidebar-footer p-4">
        <div className="erp-sidebar-footer-card mb-3 rounded-xl border border-sky-300/35 bg-gradient-to-br from-sky-900/55 via-blue-950/45 to-slate-950/55 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <p className="text-xs font-semibold text-white">
            HEXA Core ERP
          </p>
          <p className="mt-1 text-[10px] text-sky-200/80">
            Distribution Management System
          </p>
        </div>

      </div>
      </aside>
    </>
  );
}

export default memo(ErpSidebar);
