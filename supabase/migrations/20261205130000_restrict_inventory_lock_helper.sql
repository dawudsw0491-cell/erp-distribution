-- Restrict direct access to the advisory-lock helper.
-- SECURITY DEFINER posting functions call this helper as their owner.
REVOKE ALL ON FUNCTION public.lock_inventory_warehouse(uuid)
  FROM PUBLIC, anon, authenticated;
