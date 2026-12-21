-- Allow users with product-creation permission to read the category choices
-- required by the product creation form. This does not grant category mutation.
DROP POLICY IF EXISTS master_select_product_categories ON public.product_categories;

CREATE POLICY master_select_product_categories
ON public.product_categories
FOR SELECT
TO authenticated
USING (
  has_permission('master.view'::text)
  OR has_permission('master.create'::text)
  OR is_owner()
);
