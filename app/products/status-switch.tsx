"use client";

import { useState, useTransition } from "react";

type ToggleResult = {
  success: boolean;
  isActive?: boolean;
  message: string;
};

type StatusSwitchProps = {
  isActive: boolean;
  label: string;
  disabled?: boolean;
  action?: (formData: FormData) => Promise<ToggleResult>;
  fields?: Record<string, string>;
};

export default function StatusSwitch({
  isActive: initialActive,
  label,
  disabled = false,
  action,
  fields = {},
}: StatusSwitchProps) {
  const [isActive, setIsActive] = useState(initialActive);
  const [notice, setNotice] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleToggle() {
    if (!action || disabled || isPending) return;
    const previous = isActive;
    const next = !previous;
    setIsActive(next);
    setNotice("");

    const formData = new FormData();
    Object.entries(fields).forEach(([name, value]) => formData.set(name, value));

    startTransition(async () => {
      try {
        const result = await action(formData);
        if (!result.success) {
          setIsActive(previous);
          setNotice(result.message || "Status gagal diperbarui.");
          return;
        }
        setIsActive(result.isActive ?? next);
        setNotice(result.message);
      } catch {
        setIsActive(previous);
        setNotice("Status gagal diperbarui. Periksa koneksi lalu coba kembali.");
      }
    });
  }

  const control = (
    <span className="inline-flex items-center gap-1.5" aria-live="polite">
      <span
        aria-hidden="true"
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 ${isActive ? "bg-teal-400" : "bg-slate-300"} ${isPending ? "opacity-70" : ""}`}
      >
        <span
          className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150 ${isActive ? "translate-x-4" : "translate-x-0"}`}
        />
      </span>
      <span className={`text-[10px] font-semibold uppercase leading-none ${isActive ? "text-teal-700" : "text-slate-500"}`}>
        {isActive ? "ON" : "OFF"}
      </span>
    </span>
  );

  return (
    <span className="inline-flex flex-col items-start gap-1">
      {action ? (
        <button
          type="button"
          role="switch"
          aria-checked={isActive}
          aria-label={`${label}: ${isActive ? "ON" : "OFF"}`}
          title={`${label}: ${isActive ? "Nonaktifkan" : "Aktifkan"}`}
          disabled={disabled || isPending}
          onClick={handleToggle}
          className="inline-flex rounded-full border-0 bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 disabled:opacity-60"
        >
          {control}
        </button>
      ) : (
        <span role="img" aria-label={`${label}: ${isActive ? "Aktif" : "Nonaktif"}`}>
          {control}
        </span>
      )}
      {notice && (
        <span
          role={notice.toLowerCase().includes("gagal") || notice.toLowerCase().includes("tidak memiliki") ? "alert" : "status"}
          className={`max-w-56 text-[11px] leading-tight ${notice.toLowerCase().includes("gagal") || notice.toLowerCase().includes("tidak memiliki") ? "text-red-600" : "text-emerald-700"}`}
        >
          {notice}
        </span>
      )}
    </span>
  );
}
