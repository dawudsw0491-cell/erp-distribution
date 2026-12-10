# RBAC and Warehouse Access Implementation

**Evidence date:** 2026-11-21  
**Development project:** `erp-distribution-dev` (`vwxzlvsigxeopibnfuhp`)  
**Status:** Migration 60 applied to development; policy and trigger definitions verified; authenticated workflow tests pending  
**Source migration:** `database/60_rbac_warehouse_scope_alignment.sql`  
**Related backlog:** INT-002, SEC-003, GOV-001

## 1. Implementation status

The source branch now uses one canonical permission namespace for Purchase Order and Goods Receipt: `purchasing.*`.

Migration 60 has been applied to `erp-distribution-dev` and adds warehouse-scope enforcement at both layers:
- 22 RLS policy updates for parent and child operational records.
- A SECURITY INVOKER trigger function, `private.enforce_warehouse_scope()`, attached to 13 warehouse-related tables. It resolves child-record scope through the parent document and checks `public.has_warehouse_access()` for the existing and proposed row versions.
- Transfer movement rows are checked independently, so the outbound and inbound warehouse IDs are each validated.
- Dashboard activity feed reuses the same `purchasing.view` authorization context for Purchase Order and Goods Receipt.

**Development verification:** Migration ledger now records `20261121050458 rbac_warehouse_scope_alignment`. Read-only checks verified all 22 policy updates, 13 installed triggers, `SECURITY INVOKER` on the trigger function, and its schema/function grants (`authenticated` allowed; `anon` and `PUBLIC` denied). No production project was changed.

## 2. Live RBAC snapshot before source implementation

Read-only inspection returned the following state:

| Role | Active | Assigned users | Permission count |
|---|---:|---:|---:|
| auditor | No | 0 | 11 |
| finance | Yes | 0 | 10 |
| manager | Yes | 0 | 20 |
| owner | Yes | 1 | 34 |
| purchasing | Yes | 0 | 11 |
| sales | No | 0 | 7 |
| warehouse | No | 0 | 7 |

Only Owner had an assigned user. No user or role assignment was changed during implementation. Cross-role end-to-end validation therefore remains pending.

## 3. Canonical Purchase Order and Goods Receipt permissions

The live implementation inspection found:
- Purchase Order pages, actions and RPCs use `purchasing.*`.
- Goods Receipt create/post actions and RPCs use `purchasing.create` and `purchasing.approve`.
- Before migration 60, Goods Receipt RLS and Dashboard activity feed still used `goods_receipt.*`.
- The live permission dictionary contains `goods_receipt.view/create/update/post`, but no role mapping used those keys.

Migration 60 updates Goods Receipt base and child RLS policies to the Purchasing namespace. The Dashboard source now calls `getAuthorizationContext("purchasing.view")` once and reuses that result for both PO and GR activity.

Unused `goods_receipt.*` dictionary entries are retained. The implementation does not grant or delete those permission records.

## 4. Warehouse access contract retained

The source migration does not change `public.has_warehouse_access(uuid)` semantics observed in the live database:

- Null warehouse IDs are denied by the helper.
- The warehouse must be active.
- The user's profile must be active.
- Owner, Manager, Finance and Purchasing retain access to all active warehouses.
- Warehouse role access remains dependent on an active `user_warehouse_access` assignment.
- Inactive warehouses remain inaccessible through this helper, including for Owner.

No roles were activated and no warehouse assignments were created.

## 5. Scope enforcement added in source

### 5.1 RLS coverage

The migration updates policies for:
- Purchase Orders and Purchase Order Items.
- Goods Receipts, Goods Receipt Items, Goods Receipt Units and Goods Receipt Unit Identifiers.
- Inventory Movements, Product Units and Product Unit Identifiers.
- Stock Opname Sessions, Items and Unit Counts.

The existing `inventory_balances` policy already required `inventory.view` and `has_warehouse_access(warehouse_id)`; migration 60 leaves it unchanged.

Child-table policies inherit the warehouse scope of their parent record. Product Units and Product Unit Identifiers with a null warehouse remain readable under the existing inventory permission rule as unassigned/historical records; the trigger also retains that null-warehouse behavior.

### 5.2 SECURITY DEFINER write boundary

The live catalog scan identified 31 SECURITY DEFINER functions touching the audited PO, GR, Inventory, Transfer and Stock Opname paths. Their bodies did not directly invoke `has_warehouse_access()`. SECURITY DEFINER functions can perform writes outside ordinary caller RLS evaluation, so a table-policy-only change would not be sufficient.

Migration 60 adds a SECURITY INVOKER trigger guard on the actual table write boundary. It validates the authenticated request's effective warehouse access for both old and new row versions on updates. Child rows resolve their warehouse from the parent PO, GR, Product Unit or Stock Opname session.

Inventory Transfer is stored as paired outbound/inbound Inventory Movement rows using `movement_group_id`. Each row's warehouse is validated separately, covering both endpoints. The source migration does not alter business posting calculations, stock valuation, quantities or workflow statuses.

This is an implementation design in source; its behavior has not yet been demonstrated by transaction tests.

## 6. Required development validation

Before any live deployment, apply the migration only to an isolated development database and verify:

1. Authenticated user with access to Warehouse A can read and write eligible records in A.
2. Same user cannot read or write records in Warehouse B.
3. A user without the relevant module permission is denied even when warehouse access exists.
4. PO and GR create, edit, post, and child-row writes use the canonical Purchasing permissions.
5. Transfer from A to B validates both source and destination; denied destination access rolls back the whole transaction.
6. Inventory Movement, Product Unit, Product Unit Identifier and Stock Opname paths reject out-of-scope writes.
7. Updates that move a record from an allowed warehouse to a forbidden warehouse are rejected.
8. Existing null-warehouse Product Unit behavior remains consistent.
9. Transaction rollback leaves no partial balances, movement rows, receipt rows or opname postings.
10. Supabase security and performance advisors show no new unresolved issue attributable to the migration.

Cross-role tests require dedicated development identities and two test warehouses. Production assignments must not be modified to manufacture test coverage.

## 7. Live deployment status

No live database migration has been applied. The live migration ledger remains at seven entries through `20261120081908 canonical_variant_sku_and_unit_label` at the last read-only check. Migration 60 is not in that ledger.

The source remains pending development-database execution, transaction tests, advisor review and final verification.

## 8. Warehouse master-data status permission remediation — 2026-12-10

Migration `20261210004907_warehouse_status_permission_scope_fix` is applied to the development project.

- The `warehouses` UPDATE policy now permits either `master.update` or `master.manage_status`.
- `guard_master_data_status_change()` now rejects changes to non-status warehouse fields when the caller has status-management permission but lacks the normal update permission.
- The warehouse status trigger now fires for every INSERT and UPDATE, not only updates that explicitly name `is_active`.
- Admin 1 status toggle was tested as the authenticated role inside a transaction and rolled back successfully.
- Admin 1 editing a non-status field was rejected by the trigger with SQLSTATE `42501`.
- Admin editing a non-status field was accepted in a rolled-back transaction.
- Admin changing `is_active` was rejected with SQLSTATE `42501`.
- Status of the real warehouse records was not changed by these tests.

## 9. Warehouse application changes — source branch

Branch: `fix/warehouse-audit-remediation-20261210`

- Shared `StatusSwitch` now displays the server action error message and restores the previous switch value after a rejected action.
- Warehouse pagination now redirects page numbers above the actual final page to the last valid page.
- Warehouse page heading uses uppercase title text.
- Warehouse table uses a scoped steel-blue header, white body rows, centered cell alignment, and a restrained steel-blue hover state.

## 10. Remaining decisions and validation

The following items remain open and were not guessed:

1. Historical access policy is implemented: SELECT policies use `has_warehouse_history_access()`; operational checks continue to use active-only `has_warehouse_access()`.
2. Core-role scope is implemented: Super Admin, Admin 1, Admin and Finance retain global access to active warehouses; Warehouse role remains assignment-scoped through `user_warehouse_access`.
3. Warehouse master writes are restricted to Super Admin and Admin 1. Admin is read-only for Warehouse master data.
4. Cross-warehouse transaction/rollback validation and inactive-warehouse end-to-end workflow tests remain pending. No isolated transaction fixtures or second test warehouse were created.
5. Warehouse source UI authorization was aligned with `can_manage_warehouse_master()` so active Admin 1 and Super Admin can create/edit while Admin remains read-only.
6. UI source changes have not been runtime-verified. Build/dev execution was intentionally not run.


## 11. Warehouse global scope and historical read implementation — 2026-12-10

Source migration: `20261210010107_warehouse_global_scope_and_history_access.sql`  
Applied to development project `vwxzlvsigxeopibnfuhp`.

- Added `public.can_manage_warehouse_master()`: Super Admin and active Admin 1 only.
- Added `public.has_warehouse_history_access(uuid)`: permits read-only historical visibility for Admin 1, Admin, Finance and assigned Warehouse users, including when the warehouse is inactive.
- Kept `public.has_warehouse_access(uuid)` active-only for operational/write scope.
- Rewrote 24 SELECT RLS policies from the active-only helper to the historical-read helper.
- Warehouse INSERT, UPDATE and DELETE policies now require `can_manage_warehouse_master()`.
- The shared status guard now treats Admin 1/Super Admin as full Warehouse master managers without broadening permissions on other master-data tables.
- Warehouse list, create action, detail edit control, edit route and update action now use the database helper `can_manage_warehouse_master()` so the application UI matches the database rule.

Initial role helper checks returned:
- Super Admin: `can_manage_master=true`, active scope=true, history scope=true.
- Admin 1: `can_manage_master=true`, active scope=true, history scope=true.
- Admin: `can_manage_master=false`, active scope=true, history scope=true.

The helper checks above were run against an active warehouse. The inactive warehouse read-vs-write distinction and actual cross-warehouse posting/rollback still require isolated transaction tests. No warehouse records were intentionally changed. No build, dev server, or deployment was run.


## 12. Extended Warehouse, Inventory and Goods Receipt audit — 2026-12-10

**Development project:** `erp-distribution-dev` (`vwxzlvsigxeopibnfuhp`)  
**Branch:** `fix/warehouse-audit-remediation-20261210`

### 12.1 Changes applied

The following development migrations are applied and their source files are maintained in this branch:

- `20261210015119_harden_warehouse_master_and_stock_opname_internal_rpc`
  - Warehouse master authorization now requires an active user profile for both Super Admin and Admin 1.
  - Direct authenticated execution of `reconcile_stock_opname(uuid)` is revoked. The helper remains callable by the trusted service role and is invoked internally by the review workflow.
- `20261210015248_prevent_imei_aggregate_transfer_from_consuming_tracked_units`
  - Draft creation and transfer posting both compare the selected inventory bucket against registered IMEI units.
  - Aggregate IMEI transfer can consume only untagged aggregate quantity.
- `20261210015349_link_serialized_goods_receipt_units_to_inventory_movements`
  - Normal Goods Receipt posting now records the generated movement ID on each serialized Goods Receipt unit.
  - Deterministic existing one-to-one links are backfilled.
- `20261210015453_prevent_imei_aggregate_outbound_from_consuming_tracked_units`
  - Generic negative IMEI movements without a unit ID cannot consume stock represented by registered IMEI units.
- `20261210015524_include_admin_in_warehouse_historical_read_scope`
  - Historical read scope now includes active Admin as specified by the Warehouse governance contract; operational access remains active-warehouse-only.
- `20261210015618_block_stock_opname_review_with_unresolved_missing_units`
  - Review submission is blocked when a required serialized unit is recorded as physically missing. The current unit lifecycle has no explicit missing/lost state, and posting previously skipped serial-unit variances; blocking prevents a false completed reconciliation.
- `20261210015721_backfill_receipt_unit_links_by_serialized_identifier` and `20261210015729_backfill_sold_receipt_unit_movement_links`
  - Remaining Goods Receipt unit links are backfilled using the serialized identifier and exact posted movement relationship, including units that are now terminal/sold and therefore have no current warehouse assignment.

### 12.2 Application changes

- `lib/auth/warehouse-authorization.ts` centralizes the database's `can_manage_warehouse_master()` check. Warehouse list, detail, edit route and all server actions use this helper instead of treating `master.manage_status` as the final write authorization.
- `app/warehouses/actions.ts` verifies that the helper returns true before create, edit or status changes.
- Warehouse edit action now verifies that an UPDATE returned a row; it no longer reports success when RLS silently updates zero rows.
- Stock Transfer form and server action now expose the `quarantine` status, matching the statuses accepted by the database transfer RPC. The label is no longer presented as historical-only.
- Sales Delivery Order creation now rejects fractional IMEI quantities before creating a draft.

### 12.3 Development verification completed

- All 15 audited tables (Warehouse, PO, GR, Inventory, Product Unit, Stock Opname and valuation logs) have RLS enabled.
- The 13 warehouse-scoped operational tables have the `private.enforce_warehouse_scope()` trigger installed. Warehouse master data has its dedicated status/write guard.
- Simulated inactive-warehouse transaction test was rolled back:
  - `has_warehouse_access()` returned false for the inactive warehouse.
  - `has_warehouse_history_access()` remained true for Super Admin.
  - Transfer to the inactive warehouse was rejected.
  - The actual warehouse status was verified unchanged after rollback.
- Aggregate IMEI transfer without a unit ID was rejected when the balance was entirely represented by registered IMEI units.
- Generic negative IMEI adjustment without a unit ID was rejected under the same condition.
- Generic movement creation rejected a Purchase movement and an individual IMEI adjustment; the legacy product-ID movement RPC is no longer executable by application roles.
- Both rejection tests ran inside rollback-protected database blocks; no test movement or balance changes were retained.
- Full no-variance Stock Opname lifecycle on WH-JKY passed in a rollback-only test: create, start, bulk count, submit review, owner approval and post. No session or movement from the test was retained.
- A temporary IMEI fixture test confirmed that a missing serialized unit blocks Stock Opname review submission. The fixture, identifier and session were rolled back.
- Stock Opname start on WH-SOC was correctly rejected by the existing registered-unit/bucket guard because of the live three-unit discrepancy described below.
- Authenticated execution of `reconcile_stock_opname(uuid)` now returns false at the privilege check.
- Goods Receipt unit-to-movement references: 7 of 7 rows are linked; no broken foreign-key references remain. Two recovered receipt units intentionally point to aggregate purchase movements under the earlier recovery design, which avoids mutating posted movement history.
- Role-permission inspection found Admin 1 has `purchasing.approve` but not `inventory.update`; the Goods Receipt purchase-posting path now uses the approval permission it actually requires.
- Recomputed posted-movement quantity/status buckets match all current `inventory_balances` rows. No aggregate ledger-vs-balance mismatch was found.

### 12.4 Data integrity issue requiring physical reconciliation

One existing IMEI variant remains inconsistent at unit-location level:

- Warehouse `WH-SOC-002`, variant `HXA-000032-01`: inventory balance is zero while three registered IMEI units remain marked available in that warehouse.
- Posted history shows aggregate transfers out of that variant without individual `product_unit_id` references. Two later sales were also posted as aggregate movements at the destination warehouse.
- The quantity ledger and inventory balance agree; the serialized-unit location/status history does not.
- The exact physical IMEI identities for the two legacy sales cannot be determined from the recorded movement references. No unit records were moved or marked sold automatically because doing so would invent an identity-to-sale mapping.

**Required before data cleanup:** physically verify the three IMEI identities and confirm which units were sold versus which unit remains at the destination. The database logic now prevents this class of aggregate outbound operation from recurring.

### 12.5 Remaining validation and explicit blockers

1. Cross-role RLS tests are still pending. The development project currently has only one Super Admin assignment; Admin and Admin 1 roles exist and are active but have zero assigned users. Warehouse and Finance roles are inactive and have zero assigned users. Do not change real role assignments merely to manufacture test coverage.
2. Stock Opname's missing-unit disposition remains a business-rule gap. Review is now blocked when a serialized unit is missing. A dedicated missing/lost lifecycle state and its accounting/valuation treatment require a separate approved design before enabling automatic posting of missing units.
3. End-to-end positive tests for quantity-tracked and serial-tracked transfer, Goods Receipt posting and rollback under concurrent requests remain pending isolated test fixtures. Current development catalog contains only IMEI-tracked products; no quantity- or serial-tracked goods exist. There is no draft Goods Receipt available for a safe posting test.
4. Frontend runtime/build/lint verification has not been run, following the project instruction not to run build/dev automatically.
5. No production database or Vercel deployment was changed.

### 12.6 Advisor review

The latest Supabase security advisor reports:
- Four RLS-enabled tables without policies are unrelated import/reference or administrative tables, not the audited Warehouse/Inventory tables.
- Two anonymous-executable SECURITY DEFINER findings relate to product barcode/network trigger functions outside this Warehouse remediation.
- Authenticated SECURITY DEFINER warnings include intended public application RPCs and read-only Warehouse helper functions used by RLS. Direct authenticated execution of the internal Stock Opname reconciliation helper has been removed.
- Leaked-password protection is a separate Auth configuration warning and was not changed as part of the Warehouse database audit.

The advisor output is not treated as proof that all business RPCs are unsafe; each exposed RPC still requires its own body/permission review. The remaining cross-role and transaction tests above are not marked passed.


### 12.7 Performance findings

The Inventory Balance SELECT policy duplication was removed. The remaining performance advisor findings are not treated as automatic index-removal or index-creation instructions:

- 54 unindexed foreign-key findings remain across the wider database. Several Warehouse/Inventory composite foreign keys are flagged even though the operational paths already have separate product, variant, warehouse and session indexes. Add composite indexes only after checking the exact join/filter plans and write overhead.
- 37 indexes are currently reported unused in this low-volume development project. No indexes were dropped because low usage in development is not proof that an index is unnecessary in production.
- Four multiple-permissive-policy findings remain, including the owner/own-row SELECT policy pair on `user_warehouse_access`. The `inventory_balances` duplicate SELECT policy finding was removed.
- The Stock Transfer page still fetches a broad set of product units and the latest 2,000 movements. A bounded, server-filtered unit lookup is a future scalability improvement; it has not been changed without a tested interaction design.
