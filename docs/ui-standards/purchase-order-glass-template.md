# HEXA CORE — Purchase Order UI Template

Status: Approved reference for the Purchasing module  
Scope: Purchase Order and Goods Receipt screens  
Source of truth: `app/globals.css`, `app/products/product-back-button.tsx`, and the scoped `hexa-purchases-theme` wrapper.

## Layout and color rules

- Sidebar remains dark navy; do not recolor it as part of the page theme.
- Workspace background stays light navy-blue (`#EAF2FA`) with a restrained ambient gradient.
- Content surfaces use translucent white glass, a subtle blue-grey border, soft shadow, and blur.
- Summary metric cards use the same navy gradient as the primary action: `#174B79` to `#286B9F`.
- Summary card text is solid white; labels remain readable and secondary to the metric.
- Primary action uses the same navy gradient and white bold text. Avoid strong glow.
- Back control is arrow-only, 34 × 34 px, rounded-square (9 px), navy glass gradient, white icon, subtle border/shadow.
- Tables remain light: pale blue header, dark navy text, restrained row separators and hover.
- Inputs remain white/translucent with muted blue borders and a clear focus ring.
- Typography follows the global Roboto system; page and table headings are bold.

## Status badge standard

Use compact, non-pill-heavy rectangular badges with bold text.

| Meaning | Background | Border | Text |
|---|---|---|---|
| Completed / received | `#E8F7F0` | `#A8DCC5` | `#17643A` |
| All other statuses | `#EAF0F4` | `#B8C7D2` | `#33495B` |

- Keep only two badge color families: mint for completed receipt, neutral grey for all other statuses.
- Do not use red, amber, saturated blue, or dark solid fills for ordinary status badges.
- Keep labels bold and use the same compact dimensions across list, detail, and history views.

## Implementation constraints

- Keep the theme scoped to `main.hexa-purchases-theme`; do not leak it to other modules.
- Keep the existing dark sidebar unchanged.
- Preserve business logic, permissions, database operations, and status semantics when making visual changes.
- Do not deploy to Vercel for local-only styling updates. Pull the feature branch and verify on localhost.
- Reuse this template as the visual baseline for subsequent module audits only after checking each module's layout and semantics.

## Covered Purchasing screens

- Purchase Order list
- Create Purchase Order
- Purchase Order detail
- Create Goods Receipt
- Goods Receipt detail
