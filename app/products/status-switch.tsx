import type { ReactNode } from "react";

type StatusSwitchProps = {
  isActive: boolean;
  label: string;
  disabled?: boolean;
  action?: (formData: FormData) => void | Promise<void>;
  fields?: Record<string, string>;
};

export default function StatusSwitch({
  isActive,
  label,
  disabled = false,
  action,
  fields = {},
}: StatusSwitchProps) {
  const control = (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden="true"
        className={`relative inline-flex h-7 w-14 shrink-0 items-center rounded-full transition-colors duration-200 ${isActive ? "bg-teal-400" : "bg-slate-300"} ${disabled ? "opacity-50" : ""}`}
      >
        <span
          className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow-md transition-transform duration-200 ${isActive ? "translate-x-7" : "translate-x-0"}`}
        />
      </span>
      <span className={`text-xs font-semibold uppercase tracking-wide ${isActive ? "text-teal-700" : "text-slate-500"}`}>
        {isActive ? "ON" : "OFF"}
      </span>
    </span>
  );

  if (!action) {
    return <span role="img" aria-label={`${label}: ${isActive ? "Aktif" : "Nonaktif"}`}>{control}</span>;
  }

  return (
    <form action={action} className="inline-flex">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        type="submit"
        role="switch"
        aria-checked={isActive}
        aria-label={`${label}: ${isActive ? "Nonaktifkan" : "Aktifkan"}`}
        title={`${label}: ${isActive ? "Nonaktifkan" : "Aktifkan"}`}
        disabled={disabled}
        className="inline-flex rounded-full outline-none transition-transform hover:scale-[1.03] active:scale-95 focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed"
      >
        {control}
      </button>
    </form>
  );
}
