"use client";

export default function CompanyLogoFileInput() {
  return (
    <span className="relative mt-1.5 inline-flex cursor-pointer items-center overflow-hidden rounded-lg bg-[#071D36] px-4 py-2.5 text-sm font-semibold !text-white shadow-sm transition hover:bg-[#102b4b]">
      Choose File
      <input
        name="logo_file"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        aria-label="Pilih logo usaha"
      />
    </span>
  );
}
