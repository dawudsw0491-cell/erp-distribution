"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export type RealtimeFilterOption = { value: string; label: string };
export type RealtimeFilterDefinition = { param: string; label: string; initialValue: string; options: RealtimeFilterOption[] };
type RealtimeFilterBarProps = { initialKeyword: string; searchLabel: string; searchPlaceholder: string; filters: RealtimeFilterDefinition[]; helperText?: string; hideSearchLabel?: boolean; hideResetButton?: boolean };

export default function RealtimeFilterBar({ initialKeyword, searchLabel, searchPlaceholder, filters, hideSearchLabel = false, hideResetButton = false }: RealtimeFilterBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const filterParamsKey = filters.map((filter) => filter.param).join("|");
  const [keyword, setKeyword] = useState(initialKeyword);
  const [filterValues, setFilterValues] = useState<Record<string, string>>(() => Object.fromEntries(filters.map((filter) => [filter.param, filter.initialValue])));

  useEffect(() => {
    const normalizedKeyword = keyword.trim();
    const filterParams = filterParamsKey ? filterParamsKey.split("|") : [];
    const urlAlreadyMatches = (searchParams.get("q") ?? "") === normalizedKeyword && filterParams.every((param) => (searchParams.get(param) ?? "") === (filterValues[param] ?? ""));
    if (urlAlreadyMatches) return;
    const timeout = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (normalizedKeyword) params.set("q", normalizedKeyword);
      for (const param of filterParams) {
        const value = (filterValues[param] ?? "").trim();
        if (value) params.set(param, value);
      }
      params.set("page", "1");
      startTransition(() => router.replace(pathname + "?" + params.toString(), { scroll: false }));
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [keyword, filterValues, filterParamsKey, pathname, router, searchParams]);

  return (
    <section className="hexa-list-search-toolbar">
      <div className="hexa-list-search-filters">
        {filters.map((filter) => (
          <label key={filter.param} className="hexa-list-filter-control">
            <span>{filter.label}</span>
            <select id={"realtime-filter-" + filter.param} value={filterValues[filter.param] ?? ""} onChange={(event) => setFilterValues((current) => ({ ...current, [filter.param]: event.target.value }))}>
              {filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className="hexa-search-control">
        {!hideSearchLabel && <label htmlFor="realtime-filter-search">{searchLabel || "Kolom pencarian"}</label>}
        <div className="hexa-search-input-wrap">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
          <input id="realtime-filter-search" type="search" value={keyword} onChange={(event) => setKeyword(event.target.value)} maxLength={100} autoComplete="off" placeholder={searchPlaceholder} className="hexa-search-input" />
          {!hideResetButton && <button type="button" aria-label="Bersihkan pencarian" title="Bersihkan pencarian" onClick={() => setKeyword("")} disabled={!keyword} className="hexa-search-reset"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5"/></svg></button>}
        </div>
        <span className="hexa-search-pending" aria-live="polite">{isPending ? "Memperbarui hasil..." : ""}</span>
      </div>
    </section>
  );
}
