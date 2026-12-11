-- Enforce valid supplier catalog purchase terms even outside the UI.
ALTER TABLE public.product_suppliers
  ADD CONSTRAINT product_suppliers_minimum_order_quantity_positive
  CHECK (minimum_order_quantity IS NOT NULL AND minimum_order_quantity > 0);

ALTER TABLE public.product_suppliers
  ADD CONSTRAINT product_suppliers_purchase_price_nonnegative
  CHECK (purchase_price IS NULL OR purchase_price >= 0);
