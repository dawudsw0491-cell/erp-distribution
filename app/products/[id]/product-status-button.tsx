
"use client";

import { toggleProductStatus } from "../actions";

type ProductStatusButtonProps = {
  productId: string;
  isActive: boolean;
};

export default function ProductStatusButton({
  productId,
  isActive,
}: ProductStatusButtonProps) {
  const actionLabel = isActive ? "menonaktifkan" : "mengaktifkan";

  return (
    <form
      action={toggleProductStatus}
      onSubmit={(event) => {
        const confirmed = window.confirm(
          `Apakah Anda yakin ingin ${actionLabel} produk ini?`
        );

        if (!confirmed) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={productId} />

      <button
        type="submit"
        className={`hexa-status-action rounded-lg px-4 py-2.5 text-sm font-bold text-white ${
          isActive
            ? "border border-red-700 bg-red-600 text-white hover:bg-red-700"
            : "border border-green-700 bg-green-600 text-white hover:bg-green-700"
        }`}
      >
        {isActive ? "Nonaktifkan Produk" : "Aktifkan Produk"}
      </button>
    </form>
  );
}
