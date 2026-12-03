"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

type Props = {
  initialKeyword: string;
  initialType: string;
  initialStatus: string;
};

export default function SupplierSearchForm({ initialKeyword, initialType, initialStatus }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [keyword, setKeyword] = useState(initialKeyword);
  const [type, setType] = useState(initialType);
  const [status, setStatus] = useState(initialStatus);

  useEffect(() => {
    const normalizedKeyword = keyword.trim();
    if (normalizedKeyword === initialKeyword && type === initialType && status === initialStatus) return;

    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (normalizedKeyword) params.set("q", normalizedKeyword);
      if (type) params.set("type", type);
      if (status) params.set("status", status);
      params.set("page", "1");
      router.replace(pathname + "?" + params.toString(), { scroll: false });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [keyword, type, status, initialKeyword, initialType, initialStatus, pathname, router]);

  return (
    <form
      action="/suppliers"
      method="GET"
      className="hexa-list-search-toolbar hexa-supplier-search-form"
      onSubmit={(event) => event.preventDefault()}
    >
      <label className="hexa-list-filter-control">
        <span>Jenis Supplier</span>
        <select value={type} onChange={(event) => setType(event.target.value)}>
          <option value="">Semua Jenis</option>
          <option value="company">Perusahaan</option>
          <option value="individual">Perorangan</option>
        </select>
      </label>
      <label className="hexa-list-filter-control">
        <span>Status</span>
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Semua Status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </select>
      </label>
      <div className="hexa-search-control">
        <label htmlFor="supplier-search-input">Kolom pencarian</label>
        <div className="hexa-search-input-wrap">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
          <input
            id="supplier-search-input"
            type="search"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            maxLength={100}
            autoComplete="off"
            placeholder="Kode, nama, telepon, atau email..."
            className="hexa-search-input"
          />
        </div>
      </div>
    </form>
  );
}
