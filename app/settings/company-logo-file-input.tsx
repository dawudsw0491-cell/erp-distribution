"use client";

import { useState } from "react";

export default function CompanyLogoFileInput() {
  const [fileName, setFileName] = useState("");

  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <span className="relative inline-flex cursor-pointer items-center overflow-hidden rounded-md bg-[#071D36] px-3 py-1.5 text-xs font-semibold !text-white shadow-sm transition hover:bg-[#102b4b] active:scale-[0.97] active:bg-[#17395f] focus-within:outline-none focus-within:ring-2 focus-within:ring-blue-400 focus-within:ring-offset-2">
        Choose File
        <input
          name="logo_file"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => setFileName(event.currentTarget.files?.[0]?.name ?? "")}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          aria-label="Pilih logo usaha"
        />
      </span>
      {fileName && (
        <span className="max-w-[220px] truncate text-xs font-normal text-slate-500" title={fileName}>
          {fileName}
        </span>
      )}
    </span>
  );
}
