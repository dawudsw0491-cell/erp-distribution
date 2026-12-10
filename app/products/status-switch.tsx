"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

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
  const router = useRouter();
  const [isActive, setIsActive] = useState(initialActive);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  function handleToggle() {
    if (!action || disabled || isPending) return;

    const previous = isActive;
    const next = !previous;
    setFeedback(null);
    setIsActive(next);

    const formData = new FormData();
    Object.entries(fields).forEach(([name, value]) => formData.set(name, value));

    startTransition(async () => {
      try {
        const result = await action(formData);
        if (!result.success) {
          setIsActive(previous);
          setFeedback(result.message || "Perubahan status gagal disimpan.");
          return;
        }

        setIsActive(result.isActive ?? next);
        router.refresh();
      } catch {
        setIsActive(previous);
        setFeedback("Terjadi kesalahan saat menyimpan perubahan status.");
      }
    });
  }

  if (!action) {
    return (
      <span
        role="status"
        data-status={initialActive ? "active" : "inactive"}
        aria-label={`${label}: ${initialActive ? "Aktif" : "Tidak aktif"}`}
        className="inline-flex items-center justify-center rounded-md px-2.5 py-1 text-xs font-semibold"
      >
        {initialActive ? "Aktif" : "Tidak Aktif"}
      </span>
    );
  }

  return (
    <span className="inline-flex flex-col items-center gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={isActive}
        aria-busy={isPending}
        aria-label={`${label}: ${isActive ? "ON" : "OFF"}`}
        title={`${label}: ${isActive ? "Nonaktifkan" : "Aktifkan"}`}
        disabled={disabled || isPending}
        onClick={handleToggle}
        className="inline-flex cursor-default rounded-full border-0 bg-transparent p-0 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-default"
      >
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full ${isActive ? "bg-teal-400" : "bg-slate-300"}`}
          >
            <span
              className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-100 ${isActive ? "translate-x-4" : "translate-x-0"}`}
            />
          </span>
          <span className={`w-8 text-center text-[10px] font-semibold uppercase leading-none ${isActive ? "text-teal-700" : "text-slate-500"}`}>
            {isActive ? "ON" : "OFF"}
          </span>
        </span>
      </button>
      {feedback && (
        <span role="alert" aria-live="polite" className="max-w-40 text-center text-[11px] font-medium text-red-700">
          {feedback}
        </span>
      )}
    </span>
  );
}
