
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
        className="hexa-account-logout group flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-sm font-bold text-white transition duration-150 active:translate-y-px active:scale-[.99] disabled:cursor-not-allowed disabled:opacity-50" style={{ color: "#FFFFFF", backgroundImage: "linear-gradient(135deg, rgba(239,68,68,.88) 0%, rgba(185,28,28,.90) 100%)", backgroundColor: "rgba(185,28,28,.90)", border: "1px solid rgba(254,202,202,.72)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.28), 0 5px 14px rgba(127,29,29,.22)", backdropFilter: "blur(12px) saturate(135%)", WebkitBackdropFilter: "blur(12px) saturate(135%)" }}
      >
        <LogOut size={17} strokeWidth={2.5} className="!text-white transition-transform group-hover:translate-x-0.5" />

        {isLoading ? "Sedang Logout..." : "Logout"}
      </button>
    </div>
  );
}
