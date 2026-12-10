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
5. Warehouse source UI authorization was aligned with `master.manage_status` so Admin 1 and Super Admin can create/edit while Admin cannot.
6. UI source changes have not been runtime-verified. Build/dev execution was intentionally not run.


## 11. Warehouse global scope and historical read implementation — 2026-12-10

Source migration: `20261210021000_warehouse_global_scope_and_history_access.sql`  
Applied to development project `vwxzlvsigxeopibnfuhp`.

- Added `public.can_manage_warehouse_master()`: Super Admin and active Admin 1 only.
- Added `public.has_warehouse_history_access(uuid)`: permits read-only historical visibility for Admin 1, Admin, Finance and assigned Warehouse users, including when the warehouse is inactive.
- Kept `public.has_warehouse_access(uuid)` active-only for operational/write scope.
- Rewrote 24 SELECT RLS policies from the active-only helper to the historical-read helper.
- Warehouse INSERT, UPDATE and DELETE policies now require `can_manage_warehouse_master()`.
- The shared status guard now treats Admin 1/Super Admin as full Warehouse master managers without broadening permissions on other master-data tables.
- Warehouse list, create action, detail edit control, edit route and update action now use `master.manage_status` authorization so the application UI matches the database rule.

Initial role helper checks returned:
- Super Admin: `can_manage_master=true`, active scope=true, history scope=true.
- Admin 1: `can_manage_master=true`, active scope=true, history scope=true.
- Admin: `can_manage_master=false`, active scope=true, history scope=true.

The helper checks above were run against an active warehouse. The inactive warehouse read-vs-write distinction and actual cross-warehouse posting/rollback still require isolated transaction tests. No warehouse records were intentionally changed. No build, dev server, or deployment was run.
