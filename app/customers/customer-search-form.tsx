"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function CustomerSearchForm({
  initialQuery,
  initialStatus,
}: {
  initialQuery: string;
  initialStatus: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState(initialStatus);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (status !== "all") params.set("status", status);
      const search = params.toString();
      const nextUrl = `/customers${search ? `?${search}` : ""}`;
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl !== currentUrl) {
        window.dispatchEvent(new Event("hexa:customer-navigation-start"));
        router.replace(nextUrl, { scroll: false });
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [query, status, router]);

  return (
    <form
      action="/customers"
      method="GET"
      className="hexa-list-search-toolbar hexa-server-search-form hexa-customer-search-form"
      onSubmit={(event) => event.preventDefault()}
    >
      <input
        type="text"
        name="q"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Cari kode atau nama pelanggan..."
        className="hexa-search-input"
        autoComplete="off"
      />
      <select
        name="status"
        value={status}
        onChange={(event) => setStatus(event.target.value)}
        className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
      >
        <option value="all">Semua Status</option>
        <option value="active">Aktif</option>
        <option value="inactive">Nonaktif</option>
      </select>
    </form>
  );
}
