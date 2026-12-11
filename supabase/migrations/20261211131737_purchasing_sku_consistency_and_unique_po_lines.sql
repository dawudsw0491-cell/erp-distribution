-- Enforce one SKU line per Purchase Order and keep supplier SKU/parent IDs consistent.
CREATE UNIQUE INDEX IF NOT EXISTS product_variants_id_product_id_key
  ON public.product_variants (id, product_id);

ALTER TABLE public.product_suppliers
  ADD CONSTRAINT product_suppliers_variant_product_consistency_fkey
  FOREIGN KEY (product_variant_id, product_id)
  REFERENCES public.product_variants (id, product_id)
  ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS purchase_order_items_one_variant_per_order_key
  ON public.purchase_order_items (purchase_order_id, product_variant_id)
  WHERE product_variant_id IS NOT NULL;
