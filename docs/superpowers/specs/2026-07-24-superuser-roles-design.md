# Replace singleton owner with multiple superusers

Date: 2026-07-24
Status: approved, pending implementation plan

## Problem

The system currently has exactly one "owner" (`system_config.owner_id`,
singleton row), computed into `is_owner` on every auth response. Owner-gated
actions are narrow: invite a user, edit another user's profile, delete a
user, and transfer ownership itself — nothing in `cultivar`/`partner`/
`partner_brands` distinguishes owner from a plain user.

This has two problems: a single owner is a bus-factor risk (if that person
is unavailable, nobody else can invite/remove staff or manage the system),
and the binary owner/user split gives no meaningful granularity — every
non-owner user has identical rights regardless of trust level.

This spec replaces the singleton with a plural `is_superuser` flag. It does
**not** introduce a general permission system (per-action grants, custom
roles) — that was considered and explicitly rejected in favor of the
simpler binary model, since the actual pain point is "only one person can
ever do owner things," not "we need fine-grained permission tiers."

A dead `users.role varchar(20) default 'user'` column exists from an earlier,
abandoned roles attempt (migration `00008` added it back after a brief
removal; no Go code has read or written it since). This spec drops it rather
than reviving it — a boolean is the right shape for a binary flag.

Supersedes a line in `2026-07-24-password-recovery-email-i18n-design.md`
that describes "the owner manually resetting a user's password via
`PATCH /users/{id}`" as a kept fallback — that fallback is removed by this
spec (see Authorization below). Password recovery for anyone but yourself
goes exclusively through the forgot-password email flow now.

## Terminology rename

Renamed throughout, Go and TypeScript, backend and `admin/`:

| Old | New |
|---|---|
| `IsOwner` / `is_owner` | `IsSuperuser` / `is_superuser` |
| `userIsOwner` (admin `AuthContext`) | `userIsSuperuser` |
| `sidebar.ownerBadge`, `users.ownerLabel` (i18n) | superuser equivalents |
| `OWNER_EMAIL` / `OWNER_PASSWORD` (env) | `SUPERUSER_EMAIL` / `SUPERUSER_PASSWORD` |
| `config.OwnerEmail` / `OwnerPassword` (Go) | `SuperuserEmail` / `SuperuserPassword` |

`example.env` and `.env` both get the env var rename. `.env` holds a live
secret value and the user's standing global rule is "never modify `.env`" —
flagged for explicit confirmation at implementation time rather than done
silently.

"Superuser" was chosen over "admin" (collides with the `admin/` app name
itself — confusing to call a person "admin" inside the admin app) and over
"owner" (implies singularity, which is exactly what's being removed).

## Data model

New migration (next sequential number after `00016`):

```sql
-- +goose Up
ALTER TABLE users
ADD COLUMN is_superuser BOOLEAN NOT NULL DEFAULT false,
DROP COLUMN IF EXISTS role;

DROP TABLE IF EXISTS system_config;

-- +goose Down
ALTER TABLE users
DROP COLUMN IF EXISTS is_superuser,
ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user';

CREATE TABLE system_config (
    owner_id UUID NOT NULL REFERENCES users(id),
    owner_notified_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX only_one_system_config ON system_config ((true));
```

Removed entirely: `system_config` table, `owner_notified_at`,
`TransferSystemOwnership`, `GetSystemOwnerID`, `AcknowledgeOwnership`,
`GetOwnerNotifiedAt`, `CreateSystemConfig` queries and their generated sqlc
code. The `internal/system` package's `TransferOwnership`/
`AcknowledgeOwnership` service methods and HTTP handlers are deleted;
`InitializeSystem` (bootstrap) stays, reworked to set `is_superuser = true`
directly on the created user instead of inserting a `system_config` row.

`PATCH /system/transfer-ownership` and `POST /system/acknowledge-ownership`
routes are removed. `internal/system` shrinks to just `InitializeSystem`
(bootstrap) — its `TransferOwnership`/`AcknowledgeOwnership` service methods
and both handler functions are deleted. New routes, added to
`internal/user`:

- `PATCH /users/{id}/promote`
- `PATCH /users/{id}/demote`

- `PromoteUser(actorID, targetID)` — actor must be superuser, target must
  not already be superuser.
- `DemoteUser(actorID, targetID)` — actor must equal target (self only).

Both follow the existing `UserService` write pattern: pgx transaction →
sqlc tx-scoped update → insert an `events` row (`type: "user_promoted"` /
`"user_demoted"`, `entity: "users"`, same tx) → commit → `s.e.Broadcast`.
This is what lets `PromotionNotifier` (below) piggyback on the `users` SSE
entity that `UsersProvider` already listens to, with no new entity type.

## Authorization

| Action | Actor requirement | Target constraint |
|---|---|---|
| Invite user | superuser | — |
| Edit a user's profile (name/email/password/avatar) | **self only** | actor must equal target, no exceptions |
| Promote (plain → superuser) | superuser | target must not already be superuser |
| Demote (superuser → plain) | **self only** | actor must equal target — peers can't demote each other |
| Delete a plain user | superuser | target not superuser |
| Delete a superuser | **self only** | actor must equal target |
| Self-demote or self-delete | self | blocked with a new `myerrors.ErrLastSuperuser` if actor is the only remaining superuser |

Net effect: any superuser can promote a plain user; nobody — not even
another superuser — can strip another superuser's status or delete their
account except themselves, and not if they're the last one. Profile editing
is fully self-service; there is no admin override for someone else's
password/email/avatar (that gap is intentional — it's what the
forgot-password flow is for).

`UserService.isOwner` helper is renamed `isSuperuser` and reused as-is for
the invite/promote/delete-plain-user checks. `UpdateUser`'s existing
`actorID != id → must be owner` branch is deleted outright (replaced by an
unconditional `actorID != id → ErrForbidden`).

The admin UI already never exposed an "edit another user" action (`UserDialog`'s
edit mode is only ever opened with `editingUser: null`, i.e., invite mode) —
so tightening this backend rule has no UI impact to reconcile.

## Frontend

**Removed:** `TransferOwnershipDialog.tsx`, `features/system`'s
`transferOwnership`/`acknowledgeOwnership` API functions and `useSystem`
hook, `OwnershipTransferNotifier.tsx`, the "Transfer ownership" section in
`ProfilePage.tsx`, `sidebar.ownerBadge` crown badge on the Sidebar avatar
(superseded by the Header chip below — no longer duplicated).

**Added:**

- `TopBar.tsx` renamed to `Header.tsx` (component, barrel export in
  `components/layout/index.ts`, `App.tsx` import). It's the one layout
  element rendered at every screen size, unlike `Sidebar` (`display: none`
  below `lg`) — the right place for a global self-indicator.
- `Header` renders a small crown chip (`LuCrown`, matching the icon already
  used in `UsersTable`) when `userIsSuperuser`, using the existing
  `components/ui/tooltip.tsx` wrapper to show an explanation on hover/click
  (e.g. "You're a superuser — you can manage other users").
- `MobileNav`'s profile tab (`nav.profile`, currently a static
  `MdOutlineAccountCircle`) resolves the current user's `avatar_image_id`
  via the existing `useImageURL` hook and renders the real avatar image
  when one exists, falling back to the icon otherwise — same pattern as
  `Sidebar`/`UsersTable`. This is a general UX fix, unrelated to superuser
  status — no badge/crown on this icon.
- `UsersTable`: per-row promote action, visible to a superuser viewer on
  non-superuser rows. Existing delete button gains the peer-protection
  constraint (hidden/disabled when `user.is_superuser`, unless the row is
  the viewer's own — which the table already excludes from the delete
  button entirely today).
- `ProfilePage`: new "step down as superuser" self-only action, replacing
  the old transfer-ownership section. Disabled with an explanatory message
  if the viewer is the last superuser.
- New `PromotionNotifier` (replaces `OwnershipTransferNotifier`): listens
  for the existing `users` SSE entity (already broadcast on every
  user-management event) and fires a live toast if the logged-in user's own
  `is_superuser` flips false→true while connected. No persisted
  ack-pending state this time — promotion is additive (nobody loses access
  when someone else is promoted), so unlike the old transfer it's fine for
  an offline promotion to simply surface as "the badge/unlocked controls
  are just there" next time they load the page, with no catch-up toast.

## Out of scope

- Per-action/per-feature permission grants (`manage_cultivars`,
  `manage_partners`, etc.) — explicitly rejected in favor of the binary
  model.
- Any restriction beyond "self only" on profile edits — there's no
  superuser-can-edit-others carve-out to design around, since it's removed
  entirely.
- Migrating/backfilling the dropped `role` column's data — it was never
  written to by application code, so there's nothing meaningful to
  preserve.
