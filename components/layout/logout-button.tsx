
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LogoutButton() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleLogout() {
    setIsLoading(true);
    setErrorMessage("");

    try {
      const supabase = createClient();

      const { error } = await supabase.auth.signOut();

      if (error) {
        setErrorMessage("Logout gagal. Silakan coba kembali.");
        setIsLoading(false);
        return;
      }

      router.replace("/login");
      router.refresh();
    } catch {
      setErrorMessage("Terjadi kesalahan saat logout.");
      setIsLoading(false);
    }
  }

  return (
    <div className="pt-2">
      {errorMessage && (
        <p
          role="alert"
          className="mb-3 rounded-xl border border-red-200/80 bg-red-50/95 px-3 py-2 text-xs font-semibold text-red-800 shadow-[0_4px_14px_rgba(220,38,38,0.08)]"
        >
          {errorMessage}
        </p>
      )}

      <button
        type="button"
        onClick={handleLogout}
        disabled={isLoading}
        className="group flex w-full items-center gap-3 rounded-lg border border-[#991B1B] bg-[#C62828] px-4 py-3 text-left text-sm font-bold !text-white shadow-sm transition duration-150 hover:bg-[#B91C1C] active:translate-y-px active:scale-[.99] active:shadow-inner disabled:cursor-not-allowed disabled:opacity-50"
      >
        <LogOut size={17} strokeWidth={2.5} className="!text-white transition-transform group-hover:translate-x-0.5" />

        {isLoading ? "Sedang Logout..." : "Logout"}
      </button>
    </div>
  );
}
