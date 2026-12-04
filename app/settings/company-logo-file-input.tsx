"use client";

import { useState } from "react";

export default function CompanyLogoFileInput() {
  const [fileName, setFileName] = useState("");

  return (
    <label className="relative mt-1.5 flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg border border-slate-300 bg-white px-3 py-2.5">
      <span className="rounded-md bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700">
        Choose File
      </span>
      <span className="min-w-0 truncate text-sm text-slate-600">
        {fileName || "Belum ada file dipilih"}
      </span>
      <input
        name="logo_file"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => setFileName(event.currentTarget.files?.[0]?.name ?? "")}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        aria-label="Pilih logo usaha"
      />
    </label>
  );
}
