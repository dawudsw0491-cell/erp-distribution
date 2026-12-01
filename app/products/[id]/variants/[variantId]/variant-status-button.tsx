"use client";

import StatusSwitch from "@/app/products/status-switch";
import { toggleProductVariantStatus } from "@/app/products/actions";

type Props = {
  productId: string;
  variantId: string;
  isActive: boolean;
};

export default function VariantStatusButton({
  productId,
  variantId,
  isActive,
}: Props) {
  return (
    <StatusSwitch
      isActive={isActive}
      label="Status SKU"
      action={toggleProductVariantStatus}
      fields={{ product_id: productId, variant_id: variantId }}
    />
  );
}
