# Credits

The footer, in the app and in the PDF, credits the distributor and the producer:
Basso then MHM today. Staff configure that list in `admin/` instead of it being
hard-coded in `app/src/constants/credits.ts`, `Footer.tsx` and `lib/pdf/logoRow.ts`.

## Model

One `credits` table, two kinds of row:

- **Partner credit** — `partner_id` only. Name, logo, plate and website are read
  live from the partner, so editing Basso's partner page updates the credit and
  nothing is stored twice.
- **Own credit** — `name`, `logo_image_id`, `logo_plate`, optional `website_url`,
  for a credit that is not a partner (MHM).

A `CHECK` makes exactly one shape present. `position` is unique and deferrable, so
a reorder rewrites every position in one transaction. `partner_id` is unique and
`ON DELETE RESTRICT`. At most **4** credits (the 360px footer), enforced by the
API under a transaction-scoped advisory lock so two concurrent adds cannot pass
the count together.

An **empty table means the bundled Basso and MHM**, in `app/` and in the PDF. The
migration seeds nothing (it cannot upload a logo), so deploy changes nothing until
staff add credits, and removing every credit restores the default rather than
leaving the footer blank.

## API

| Route | Who | Body |
|---|---|---|
| `GET /credits` | staff and brand sessions | — |
| `POST /credits` | staff | multipart: `partner_id`, or `name`, `website_url`, `logo_plate`, `logo` |
| `PATCH /credits/{id}` | staff | multipart, own credits only: any of `name`, `website_url`, `logo_plate`, `logo` |
| `DELETE /credits/{id}` | staff | — |
| `PUT /credits/order` | staff | JSON `{ "ids": [...] }`, every credit exactly once |

`GET` returns the list in position order, each item resolved:
`{ id, position, partner_id | null, name, logo_image_id, logo_plate, website_url | null }`.

Errors (409 unless noted): `credits_full`, `partner_already_credited`,
`partner_is_credited` (deleting a credited partner), `credit_not_found` (404),
`credit_is_partner` (PATCH on a partner credit), `credits_order_mismatch` (400).

Every write emits a `credits` event. A partner update also emits one when that
partner is credited, so the app sees a new Basso logo. Brand sessions may resolve
every credit logo through `GET /images/{id}/url`; an own credit's logo counts as
referenced for image cleanup, and a replaced or deleted own logo is cleaned up the
way a partner's is.

## admin/

A `/credits` page: the ordered list with logo, name and site, move up/down,
remove, and add (pick a partner, or an own entry with name, site, logo and plate).
Own entries can be edited. The empty state says the app shows Basso and MHM.

## app/

Credits cached in IndexedDB (global, not brand-scoped), synced on `credits`
events. The footer and the PDF footer draw them in order, logos through the
report logo cache, with the bundled Basso and MHM when the list is empty or was
never fetched. The store's logo stays in the account panel.
