"use client";

import Link from "next/link";

type Props = { href: string; label?: string };

export default function ProductBackButton({ href, label = "Kembali" }: Props) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className="hexa-back-solid inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-600 transition-transform duration-100 hover:bg-slate-200/70 active:scale-90 active:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5" />
        <path d="m12 19-7-7 7-7" />
      </svg>
    </Link>
  );
}
