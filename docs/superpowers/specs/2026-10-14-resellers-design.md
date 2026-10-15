# Resellers: one brand, many sellers

Date: 2026-10-14
Status: approved for planning

## Problem

The commercial manager wants stores to sell brands they do not own. Ponto Alto
and Nova Safra belong to Basso, but Vetmais and other stores should sell them,
each with its own code, each showing its own logo, and each seeing nothing of the
other stores. His answers to the reseller form are in
`docs/superpowers/Sator_lojas_e_marcas_Responses.csv`; the questions are in
`2026-10-14-licensing-form.gs`.

Today `partner_brands` is three things at once: the product (name, logo, BRS
licence, standards), the credential (the four-digit code) and the session
subject. One code per product means a second seller needs a second product, so
reselling is done by copying brands. Production already has two copies: Sempre's
two "Sempre Ag Tech" brands carry the Nova Safra logo (code `1010`, the busiest in
the system) and the Ponto Alto logo (code `9999`). Each copy has its own
standards, which drift from the original unless someone retypes every PMS change,
and none carries the BRS licence, so Sempre's sellers cannot issue a BRS report
under their own code. Every new store would be another copy.

## What the answers decide

| Question | Answer | Consequence |
|---|---|---|
| Other stores work like Sempre? | Yes | The reseller model below. |
| One code per brand, or one code and pick inside the app? | One per brand | A session sells exactly one brand. No in-app brand picker. |
| Same treatments and PMS table as the brand? | Always the brand's | Standards belong to the product; a reseller's code sees the owner's standards. |
| Who decides which store sells what? | Basso asks, admin grants | Codes are created in `admin/` only. |
| Logos on a store's PDF | Store + brand | Watermark: seller partner + brand. |
| Logos when Basso sells | Basso + brand | Same rule: Basso is then the seller. |
| Logos the seller sees in the app | Store, brand, Basso | Footer shows the store; the brand stays the account avatar. |
| Logo fails to load | Basso in its place | Bundled Basso replaces the failed logo. |
| A store sells another store's own brand? | No | Admin policy; nothing in the data separates Albor from Ponto Alto. |
| What is compared | Ponto Alto/Nova Safra vs competitor; own brand vs non-PA/NS competitor | Never two of our brands in one document: the comparison PDF keeps one brand. |
| BRS licence holder | Ponto Alto and Nova Safra | The licence stays on the brand and every code selling it inherits it. |
| Store reselling Nova Safra computes a BRS | PDF as Nova Safra | Follows from inheritance. |
| A store's own brand on a BRS PDF | Never | Own brands stay unlicensed and fall back to the default BRS brand, as today. |
| Code cut | Immediately when admin removes it | Deleting a code revokes its sessions and pushes `session_revoked`. |
| Offline after the cut | Until the signal returns | Unchanged. |
| Grant expiry | None | No expiry column. |
| A store sees another store's things | Never | Close the partner-list leak (below). |
| Code format | Leave as is; do not change codes | No format change; every existing code keeps its value. |
| Priority | Stores selling Ponto Alto and Nova Safra with their own logo | This spec, model first. |

Two answers need recording rather than building. "Never see another store" next
to "leave the codes as they are" is a contradiction: the codes are repeated digits
(`1111`, `2222`, …), and logging in as another store is exactly how one store
would see another's. That was his call and this spec does not change it. And the
question about a store that sells neither Ponto Alto nor Nova Safra calculating a
BRS was answered for a store that sells both; such a store keeps today's
behaviour (default BRS brand).

The history answers (Basso distributes, MHM produces both brands and the stores'
own labels, the stores buy from Basso) confirm that Ponto Alto and Nova Safra
belong under Basso in the app. MHM stays in both footers as the producer's credit.

## Model

`partner_brands` keeps its name and its meaning sharpens to what the name always
said: *a partner selling a brand*. The product moves out into a new `brands`
table.

**`brands`** — the product.
`id`, `partner_id` (owner, `ON DELETE CASCADE`), `name`, `logo_image_id`,
`logo_plate`, `can_sell_brs`, `is_default_brs_brand`, `created_at`,
`updated_at`. It takes over the `default_brs_brand_must_sell_brs` check and the
one-default partial unique index.

**`partner_brands`** — who sells which brand, and the code that proves it.
`id`, `partner_id` (seller, `ON DELETE CASCADE`), `brand_id` (`NO ACTION`),
`code` (unique, four digits, as today), `sessions_revoked_at`, `created_at`,
`updated_at`, and `UNIQUE (partner_id, brand_id)`: one code per store per brand.

**`brand_standards.partner_brand_id`** becomes `brand_id`, referencing `brands`
with `ON DELETE CASCADE`.

`brand_id` is `NO ACTION`, checked at the end of the statement, on purpose.
Deleting a partner cascades both its own codes and the brands it owns; if another
partner still sells one of those brands, the check fails and the delete is
refused. Without it, deleting Basso would silently end every store's Ponto Alto
code.

An owner is a partner with brands; a seller is a partner with codes. A partner
can be both (a store with its own label), and Basso is both today (its codes
`1111` and `2222` are used by its reps). No owner/reseller flag exists or is
needed.

## Session

Nothing about the session's identity changes. `subject_type` stays
`partner_brand` and `subject_id` stays a `partner_brands.id`, so refresh tokens,
login analytics and legal acceptances, which all key on `subject_id`, keep
resolving.

- **Login** looks the code up in `partner_brands`, joins the brand and the
  *seller* partner, refuses an inactive seller, and issues the tokens as today.
- **The guard** (`GetBrandSessionGuardByID`) reads the seller partner's
  `is_active` and the code's `sessions_revoked_at`. Deactivating Basso, the owner,
  does not end a store's Ponto Alto code; deactivating the store does.
- **`AuthBrandResponse` keeps its shape**: `id` is the code's id, `partner_id`
  the seller, `code` the code, and `name`, `logo_image_id`, `logo_image`,
  `logo_plate`, `can_sell_brs` the brand's. It gains `brand_id`. An installed app
  built before this change reads the same fields with the right values, which is
  what lets the API ship as a minor version (see Versioning).
- **Standards** for a session resolve code → brand → `brand_standards`. Two codes
  selling one brand see the same standards, which is what the answers ask for.
- **BRS** resolution is unchanged in rule, re-pointed in data: the code's brand
  when it holds the licence, else the default BRS brand, else an error. The BRS
  response's `id` becomes the product's id (the app uses it only as a cache
  record), and the response gains `brand_logo_plate`, which the PDF footer needs.
- **Image visibility** (`IsImageVisibleToBrand`) admits the seller partner's
  logo, the session brand's logo, and the default BRS brand's logo and its owner's
  logo.

## Isolation

`GET /partners` is open to brand sessions today, and the app's footer uses it to
find MHM's and Basso's website links, so every device caches every partner's name,
description and website. That breaks "a store never sees another store".

- `GET /partners` becomes staff-only, and answers a brand session 403. A 401 would
  make an installed app rotate its refresh token on every footer load.
- `GET /partners/{id}` answers a brand session only for its own seller partner,
  and 404s otherwise (indistinguishable from a missing partner).
- The app's footer takes MHM's and Basso's links from constants and stops
  fetching the partner list. `usePartners`, which only the footer and the unused
  `PartnerBanner` call, is deleted with `PartnerBanner`.
- Devices already hold the list: the app clears the `partners` store and writes
  back only its own partner, in one transaction.
- An installed app built before this change still asks for the list. The 403
  lands in `usePartners`, which keeps the error to itself, so that footer shows
  its logos without links until the app updates at its next launch.

The `partners` SSE entity stays brand-visible; the app re-syncs its own partner
on it. Neither `brands` nor `partner_brands` becomes brand-visible: changes reach
a session through `session_refresh`, as licence changes do today.

## Revocation and refresh

- **Deleting a code** deletes its refresh tokens in the transaction, and after the
  commit pushes `session_revoked` to its sessions. The guard already fails closed
  on the next request because the row is gone; the push makes an open app leave
  at once ("cancela imediatamente").
- **Changing a code's value** works as today: the revoke box, ticked by default,
  deletes refresh tokens and stamps `sessions_revoked_at`.
- **Moving a code to another brand** (editing `brand_id`) keeps the sessions and
  pushes `session_refresh` to that code, so an open app refetches its brand. It
  also broadcasts a `brand_standards` event, because that is the only signal on
  which the app reloads standards; every brand session resyncs, which is cheap
  for a rare admin action. This is how Sempre's copies are merged without
  logging anyone out.
- **Editing a brand** (name, logo, plate, licence) pushes `session_refresh` to
  every code selling it; today only the one brand's sessions are told. Moving the
  default BRS holder still refreshes every brand session.
- **Deactivating a partner** ends its codes, as today.

## Admin

Two pages replace the one brand page.

**Marcas** (`/brands`) lists products: logo, name, owner partner, BRS badges, how
many codes sell it, and actions for standards, edit and delete. The form has
owner (a select, editable, so a brand can change hands), name, logo, plate and the
two BRS toggles. It has no code. Deleting a brand also deletes its owner's own
codes in the same transaction and revokes their sessions as a code delete does.
It is refused with `brand_resold` while another partner sells it; the
confirmation names how many codes go with it. Deleting a partner is refused the
same way, and the partner dialog shows that message.

**Códigos** (`/codes`) is new: one row per code, showing the seller's logo and
name, the brand, the code and active sessions, with actions for login analytics,
edit and delete. Creating one picks a partner, a brand and a code (with the
existing suggest button). Editing changes the code (with the revoke box) or the
brand, never the seller: a code given to the wrong store is deleted and created
again, so its sessions cannot move between stores. Deleting warns that every
device on it leaves immediately. It filters by
partner and by brand, like the brands page filters by partner today. Active
sessions and login analytics move here from the brand rows, because they belong to
the subject, which is the code.

The partner card shows owned brands and codes held, each linking to its page
filtered to that partner. The standards page is unchanged in behaviour: it was
always per product.

Routes, all staff-only:

- `GET /brands`, `GET /brands/{id}`, `PATCH /brands/{id}`, `DELETE /brands/{id}`,
  `GET /brands/default-brs-brand`; creation stays `POST /partners/{id}/brands`
  (owner from the path), and `GET /partners/{id}/brands` lists what a partner
  owns.
- `GET /brands/{id}/standards`, `POST /brands/{id}/standards`,
  `GET /brands/standards`, replacing the `/partner-brands/...` standards routes.
- `GET /partner-brands`, `POST /partner-brands`, `GET /partner-brands/code/suggest`,
  `PATCH /partner-brands/{id}`, `DELETE /partner-brands/{id}`,
  `GET /partner-brands/{id}/login-analytics`, replacing `/partnerbrands`.

SSE entities: product writes broadcast `brands`, code writes `partner_brands`.
`admin/`'s `SSE_ENTITIES` gains `brands`; `app/`'s list is unchanged.

New domain errors, added to the `HTTPStatus` switch: `brand_resold` (409) and
`partner_brand_exists` (409, the same partner and brand twice). Existing ones
(`brand_code_unavailable`, the default-needs-licence check) move with their
columns.

## Logos

**App footer:** MHM | store | Basso, on the existing plate. The store is the
session's seller partner; a store logo on a dark plate gets its own dark patch
inside the strip. The store slot is omitted when the seller is MHM or Basso,
matched by name as the footer already matches them for links, so Basso's reps do
not see Basso twice. The brand stays the account avatar.

**PDF watermark:** seller partner + brand (the licensed brand on a BRS report).
This already holds once the session's partner is the seller.

**PDF footer:** MHM | seller | brand, replacing the hardcoded MHM | Basso. The
footer reuses the images the watermark already fetched; each logo is 10mm high,
its width from its aspect ratio and capped, and a dark-plate logo is painted on a
dark patch. `WatermarkData` carries both plates.

**Fallback:** a partner or brand logo that fails to load becomes the bundled
Basso logo, in the watermark and the footer, and two failures stamp one Basso.
The licensed brand's logo on a BRS report still has no fallback: the report is
refused, because Basso does not hold the licence.

## Migration

One goose migration, structure only, with no production-specific SQL:

1. Create `brands`, copying every `partner_brands` row's product columns with
   **the same `id`**. Every existing row is its own product today, so ids carry
   over one to one.
2. Add `partner_brands.brand_id`, set it to the row's own `id`, make it
   `NOT NULL` with its foreign key, and add `UNIQUE (partner_id, brand_id)`.
3. Rename `brand_standards.partner_brand_id` to `brand_id` and point its foreign
   key at `brands`. The values are already right because the ids carried over.
4. Move the BRS check, the default partial index and the logo index to `brands`,
   then drop the product columns from `partner_brands`.

Down is lossless only while codes and brands still pair one to one under shared
ids. Once a code sells another row's brand, or a brand exists without its
same-id code, it raises an exception instead of guessing which copy keeps the
standards.

**Merging Sempre's copies is an admin task after deploy**, not SQL. On Códigos,
move `1010` to Nova Safra and `9999` to Ponto Alto; sessions survive because the
code ids do not change. Then on Marcas, delete the two "Sempre Ag Tech" brands,
which now have no codes; their standards go with them. **Before that, compare
those standards with Nova Safra's and Ponto Alto's**: anything that exists only
on Sempre's copies is lost.

## Versioning

Minor: 5.4.0. The brand-session contract stays compatible, so an installed app
built before this change keeps working against the new API. A major bump would
change the route prefix, and every installed app would get 404s until its next
launch, which can be days for a seller who keeps it open. The changed routes are
all staff-only, and `admin/` is their only client; it deploys from the same push.
Admin is broken for the minutes between the API deploy and the Vercel build, which
is acceptable for one staff user.

## Out of scope

- Code format and rotation (his answer). The contradiction is recorded above.
- BRS Piatã: untick `is_brs` in admin. It is data, not code.
- Enforcing "no store sells another store's own label": admin policy.
- Per-code standards, cross-brand comparisons, grant expiry, partner-level login.

## Testing

- **Go, unit:** the extracted pure functions. BRS resolution keeps its table
  test, the code-rotation and default-move predicates keep theirs, and the
  mapping from a failed constraint to a domain error gets one.
- **Go, integration** (`integration` tag, `internal/testutil`; not run by CI, so
  run locally before landing): the migration in its own scratch database,
  migrated to `00026`, seeded with the production shape (Basso's two brands,
  Sempre's copy, an own label, standards, a live refresh token), migrated up and
  back down, asserting that standards survive and refresh tokens still resolve,
  and that down refuses once a code has moved; login through a reseller's code
  returns the seller partner, the brand and the brand's standards; deleting a
  resold brand or its owner is refused; deleting a code removes its tokens;
  moving a code keeps them. Which sessions a code delete, a code move or a brand
  edit tells is asserted against a recording stand-in for the SSE service. A
  brand session cannot list partners, read another one, or presign the owner's
  logo.
- **admin/:** the Códigos page (create, edit, delete, filters, error codes) and
  the brand form without a code.
- **app/:** the footer (store slot, plate, Basso/MHM omission), the PDF logo
  loading, fallback and footer layout as pure functions (the drawing needs
  canvas, which jsdom lacks), and the partners-store purge.
  Then Chromium for the footer and a generated PDF, because jsdom proves
  nothing about paint order.

## Rollout

1. Compare Sempre's copies' standards with Nova Safra's and Ponto Alto's.
2. Land on `development`; check `dev-sator-api`, the admin pages and a login
   through a reseller code there.
3. Land on `main`. Railway's pre-deploy runs the migration; both frontends
   rebuild.
4. In admin: merge Sempre's copies, create Vetmais's Ponto Alto code, untick
   `is_brs` on Piatã.
5. Update `docs/HANDOFF.md` (§1, §2.3, the auth section, the runbook's logo
   entry), `docs/STATUS.md`, the API and admin READMEs, and `CLAUDE.md`'s lines on
   brand codes and the `partner_brands/auth` mapper, in the same change.
