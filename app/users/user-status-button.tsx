
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setUserActive } from "./actions";

type UserStatusButtonProps = {
  userId: string;
  isActive: boolean;
  isCurrentUser: boolean;
};

export default function UserStatusButton({
  userId,
  isActive,
  isCurrentUser,
}: UserStatusButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  const nextStatus = !isActive;

  async function handleClick() {
    const action = nextStatus ? "mengaktifkan" : "menonaktifkan";

    if (isCurrentUser && !nextStatus) {
      setMessage("Anda tidak dapat menonaktifkan akun sendiri.");
      return;
    }

    const confirmed = window.confirm(
      `Apakah Anda yakin ingin ${action} akun ini?`
    );

    if (!confirmed) return;

    setMessage("");

    startTransition(async () => {
      const result = await setUserActive(userId, nextStatus);

      setMessage(result.message);

      if (result.success) {
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending || (isCurrentUser && isActive)}
        className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-bold transition active:scale-[0.97] active:brightness-90 disabled:cursor-not-allowed"
        style={isActive ? {
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "30px",
          padding: "6px 12px",
          border: "1px solid rgba(255, 150, 150, 0.9)",
          borderRadius: "8px",
          background: "linear-gradient(135deg, rgba(248, 74, 74, 0.94) 0%, rgba(220, 38, 38, 0.92) 55%, rgba(185, 28, 28, 0.96) 100%)",
          backgroundColor: "#DC2626",
          color: "#FFFFFF",
          WebkitTextFillColor: "#FFFFFF",
          fontSize: "12px",
          fontWeight: 700,
          lineHeight: 1.25,
          textShadow: "none",
          opacity: 1,
          boxShadow: "0 5px 14px rgba(185, 28, 28, 0.22), inset 0 1px 0 rgba(255,255,255,0.28)",
          backdropFilter: "blur(12px) saturate(130%)",
          WebkitBackdropFilter: "blur(12px) saturate(130%)",
        } : undefined}
      >
        {isPending
          ? "Memproses..."
          : isActive
            ? "Nonaktifkan"
            : "Aktifkan"}
      </button>

      {message && (
        <p
          role="status"
          className="max-w-48 text-xs text-gray-600"
        >
          {message}
        </p>
      )}
    </div>
  );
}
