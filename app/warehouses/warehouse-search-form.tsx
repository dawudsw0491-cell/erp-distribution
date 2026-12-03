"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

type Props = {
  initialKeyword: string;
  initialStatus: string;
};

export default function WarehouseSearchForm({ initialKeyword, initialStatus }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [keyword, setKeyword] = useState(initialKeyword);
  const [status, setStatus] = useState(initialStatus);

  useEffect(() => {
    const urlKeyword = searchParams.get("q") ?? "";
    const urlStatus = searchParams.get("status") ?? "all";
    if (urlKeyword !== keyword || urlStatus !== status) {
      setKeyword(urlKeyword);
      setStatus(urlStatus);
    }
  }, [searchParams]);

  useEffect(() => {
    const normalizedKeyword = keyword.trim();
    const normalizedStatus = status || "all";
    const currentKeyword = searchParams.get("q") ?? "";
    const currentStatus = searchParams.get("status") ?? "all";

    if (normalizedKeyword === currentKeyword && normalizedStatus === currentStatus) return;

    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (normalizedKeyword) params.set("q", normalizedKeyword);
      if (normalizedStatus !== "all") params.set("status", normalizedStatus);
      params.set("page", "1");
      router.replace(pathname + "?" + params.toString(), { scroll: false });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [keyword, status, pathname, router, searchParams]);

  return (
    <div className="hexa-list-search-toolbar hexa-warehouse-search">
      <div className="hexa-server-search-form">
        <input
          name="q"
          type="search"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          maxLength={100}
          autoComplete="off"
          placeholder="Kode, nama, atau kota warehouse..."
          aria-label="Cari warehouse"
          className="hexa-search-input"
        />
        <select
          name="status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter status warehouse"
          className="hexa-search-filter"
        >
          <option value="all">Semua Status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </select>
      </div>
    </div>
  );
}
