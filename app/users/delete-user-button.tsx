
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteUser } from "./actions";

type DeleteUserButtonProps = {
  userId: string;
  userCode: string;
  isCurrentUser: boolean;
};

export default function DeleteUserButton({
  userId,
  userCode,
  isCurrentUser,
}: DeleteUserButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  function handleDelete() {
    if (isCurrentUser) {
      setMessage("Anda tidak dapat menghapus akun sendiri.");
      return;
    }

    const confirmed = window.confirm(
      `PERINGATAN!\n\nApakah Anda yakin ingin menghapus akun ${userCode} secara permanen?\n\nTindakan ini tidak dapat dibatalkan.`
    );

    if (!confirmed) return;

    setMessage("");

    startTransition(async () => {
      const result = await deleteUser(userId);

      setMessage(result.message);

      if (result.success) {
        router.refresh();
      }
    });
  }

  if (isCurrentUser) return null;

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={handleDelete}
        disabled={isPending}
        className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-bold transition active:scale-[0.97] active:brightness-90 disabled:cursor-not-allowed"
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "30px",
          padding: "6px 12px",
          border: "1px solid rgba(160, 205, 235, 0.9)",
          borderRadius: "8px",
          background: "linear-gradient(135deg, rgba(79, 139, 180, 0.94) 0%, rgba(49, 95, 131, 0.92) 55%, rgba(35, 75, 108, 0.96) 100%)",
          backgroundColor: "#315F83",
          color: "#FFFFFF",
          WebkitTextFillColor: "#FFFFFF",
          fontSize: "12px",
          fontWeight: 700,
          lineHeight: 1.25,
          textShadow: "none",
          opacity: 1,
          boxShadow: "0 5px 14px rgba(35, 75, 108, 0.22), inset 0 1px 0 rgba(255,255,255,0.28)",
          backdropFilter: "blur(12px) saturate(130%)",
          WebkitBackdropFilter: "blur(12px) saturate(130%)",
        }}
      >
        {isPending ? "Menghapus..." : "Hapus"}
      </button>

      {message && (
        <p role="status" className="max-w-48 text-xs text-gray-600">
          {message}
        </p>
      )}
    </div>
  );
}
