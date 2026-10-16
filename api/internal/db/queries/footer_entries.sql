-- name: LockFooterEntries :exec
-- One transaction-scoped lock for every footer entries write, so two adds cannot both pass the
-- cap check and a reorder cannot interleave with a delete's renumbering.
SELECT pg_advisory_xact_lock(7283501);

-- name: ListFooterEntries :many
-- A partner entry reads name, logo, plate and site live from its partner.
SELECT
    c.id,
    c.position,
    c.partner_id,
    COALESCE(p.name, c.name)::text AS name,
    COALESCE(p.logo_image_id, c.logo_image_id)::uuid AS logo_image_id,
    COALESCE(p.logo_plate, c.logo_plate)::text AS logo_plate,
    COALESCE(p.website_url, c.website_url) AS website_url
FROM footer_entries c
LEFT JOIN partners p ON p.id = c.partner_id
ORDER BY c.position;

-- name: GetResolvedFooterEntryByID :one
SELECT
    c.id,
    c.position,
    c.partner_id,
    COALESCE(p.name, c.name)::text AS name,
    COALESCE(p.logo_image_id, c.logo_image_id)::uuid AS logo_image_id,
    COALESCE(p.logo_plate, c.logo_plate)::text AS logo_plate,
    COALESCE(p.website_url, c.website_url) AS website_url
FROM footer_entries c
LEFT JOIN partners p ON p.id = c.partner_id
WHERE c.id = $1;

-- name: GetFooterEntryByID :one
SELECT * FROM footer_entries WHERE id = $1;

-- name: ListFooterEntryIDs :many
SELECT id FROM footer_entries ORDER BY position;

-- name: CountFooterEntries :one
SELECT COUNT(*)::int FROM footer_entries;

-- name: MaxFooterEntryPosition :one
SELECT COALESCE(MAX(position), -1)::int FROM footer_entries;

-- name: InsertFooterEntry :one
INSERT INTO footer_entries (position, partner_id, name, logo_image_id, logo_plate, website_url)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: UpdateOwnFooterEntry :one
-- NULL leaves a column alone; an empty website_url clears it. Own entries only.
UPDATE footer_entries
SET
    name          = COALESCE(sqlc.narg('name'), name),
    logo_image_id = COALESCE(sqlc.narg('logo_image_id'), logo_image_id),
    logo_plate    = COALESCE(sqlc.narg('logo_plate'), logo_plate),
    website_url   = NULLIF(COALESCE(sqlc.narg('website_url'), website_url), ''),
    updated_at    = NOW()
WHERE id = sqlc.arg('id') AND partner_id IS NULL
RETURNING *;

-- name: DeleteFooterEntry :exec
DELETE FROM footer_entries WHERE id = $1;

-- name: SetFooterEntryPosition :exec
UPDATE footer_entries SET position = $2, updated_at = NOW() WHERE id = $1;

-- name: RenumberFooterEntries :exec
-- Closes the gap a delete leaves; the position key is deferred, so the shift is safe.
UPDATE footer_entries c
SET position = r.rn
FROM (
    SELECT id, (ROW_NUMBER() OVER (ORDER BY position) - 1)::int AS rn
    FROM footer_entries
) r
WHERE c.id = r.id AND c.position <> r.rn;

-- name: IsPartnerInFooter :one
SELECT EXISTS (SELECT 1 FROM footer_entries WHERE partner_id = $1) AS in_footer;
