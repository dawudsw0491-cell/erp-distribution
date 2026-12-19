-- HEXA CORE Inventory: finalize Available-only operational model.
-- Keep legacy balance columns for backward-compatible reads, but make them permanently zero.
-- No new dependency or parallel workflow is introduced.

ALTER TABLE public.inventory_balances
  DROP CONSTRAINT IF EXISTS chk_inventory_status_total,
  DROP CONSTRAINT IF EXISTS chk_inventory_quantities;

ALTER TABLE public.inventory_balances
  ADD CONSTRAINT chk_inventory_quantities
    CHECK (
      available_quantity >= 0
      AND reserved_quantity = 0
      AND quarantine_quantity = 0
      AND damaged_quantity = 0
      AND repair_quantity = 0
      AND on_hand_quantity >= 0
    ),
  ADD CONSTRAINT chk_inventory_status_total
    CHECK (on_hand_quantity = available_quantity);

ALTER TABLE public.inventory_movements
  DROP CONSTRAINT IF EXISTS chk_inventory_movement_direction,
  DROP CONSTRAINT IF EXISTS chk_inventory_movement_quantity,
  DROP CONSTRAINT IF EXISTS chk_inventory_movement_stock_status,
  DROP CONSTRAINT IF EXISTS chk_inventory_movement_type;

ALTER TABLE public.inventory_movements
  ADD CONSTRAINT chk_inventory_movement_direction
    CHECK (
      (
        movement_type = 'adjustment'
        AND quantity_delta <> 0
      )
      OR (
        movement_type IN ('purchase','transfer_in','customer_return','opening_balance')
        AND quantity_delta > 0
        AND reversal_of_id IS NULL
      )
      OR (
        movement_type IN ('sale','transfer_out','supplier_return')
        AND quantity_delta < 0
        AND reversal_of_id IS NULL
      )
      OR (
        movement_type IN ('purchase','sale','transfer_in','transfer_out','adjustment','customer_return','supplier_return','opening_balance')
        AND quantity_delta <> 0
        AND reversal_of_id IS NOT NULL
      )
    ),
  ADD CONSTRAINT chk_inventory_movement_quantity
    CHECK (quantity_delta <> 0),
  ADD CONSTRAINT chk_inventory_movement_stock_status
    CHECK (
      inventory_status = 'available'
      AND status_from IS NULL
      AND status_to IS NULL
    ),
  ADD CONSTRAINT chk_inventory_movement_type
    CHECK (
      movement_type IN (
        'purchase','sale','transfer_in','transfer_out','adjustment',
        'customer_return','supplier_return','opening_balance'
      )
    );

ALTER TABLE public.product_units
  DROP CONSTRAINT IF EXISTS chk_product_unit_status;

ALTER TABLE public.product_units
  ADD CONSTRAINT chk_product_unit_status
    CHECK (
      unit_status IN ('available','sold','in_transit','returned_to_supplier')
    );

ALTER TABLE public.stock_opname_items
  DROP CONSTRAINT IF EXISTS chk_stock_opname_item_inventory_status;

ALTER TABLE public.stock_opname_items
  ADD CONSTRAINT chk_stock_opname_item_inventory_status
    CHECK (inventory_status = 'available');

-- Prevent direct database writes from creating a non-Available balance bucket.
-- Legacy columns remain present solely for compatibility and historical schema stability.
