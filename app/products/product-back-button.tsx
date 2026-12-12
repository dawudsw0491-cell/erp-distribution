"use client";

import Link from "next/link";

type Props = { href: string; label?: string; variant?: "default" | "purchase" };

export default function ProductBackButton({
  href,
  label = "Kembali",
  variant = "purchase",
}: Props) {
  const purchaseGlassClass =
    "!inline-flex !h-[34px] !w-[34px] !min-w-[34px] !shrink-0 !items-center !justify-center !rounded-[9px] !border !border-[#85BEEB]/50 !bg-gradient-to-br !from-[#174B79] !to-[#286B9F] !p-0 !text-white !shadow-[0_3px_9px_rgba(15,55,95,0.14),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-md transition-all duration-150 hover:!from-[#1B5688] hover:!to-[#347BAD] active:!scale-95 focus-visible:!outline-none focus-visible:!ring-2 focus-visible:!ring-[#5C91BD]";

  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className={"hexa-back-solid " + purchaseGlassClass}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5" />
        <path d="m12 19-7-7 7-7" />
      </svg>
    </Link>
  );
}
