-- name: LockCredits :exec
-- One transaction-scoped lock for every credits write, so two adds cannot both pass the
-- cap check and a reorder cannot interleave with a delete's renumbering.
SELECT pg_advisory_xact_lock(7283501);

-- name: ListCredits :many
-- A partner credit reads name, logo, plate and site live from its partner.
SELECT
    c.id,
    c.position,
    c.partner_id,
    COALESCE(p.name, c.name)::text AS name,
    COALESCE(p.logo_image_id, c.logo_image_id)::uuid AS logo_image_id,
    COALESCE(p.logo_plate, c.logo_plate)::text AS logo_plate,
    COALESCE(p.website_url, c.website_url) AS website_url
FROM credits c
LEFT JOIN partners p ON p.id = c.partner_id
ORDER BY c.position;

-- name: GetResolvedCreditByID :one
SELECT
    c.id,
    c.position,
    c.partner_id,
    COALESCE(p.name, c.name)::text AS name,
    COALESCE(p.logo_image_id, c.logo_image_id)::uuid AS logo_image_id,
    COALESCE(p.logo_plate, c.logo_plate)::text AS logo_plate,
    COALESCE(p.website_url, c.website_url) AS website_url
FROM credits c
LEFT JOIN partners p ON p.id = c.partner_id
WHERE c.id = $1;

-- name: GetCreditByID :one
SELECT * FROM credits WHERE id = $1;

-- name: ListCreditIDs :many
SELECT id FROM credits ORDER BY position;

-- name: CountCredits :one
SELECT COUNT(*)::int FROM credits;

-- name: MaxCreditPosition :one
SELECT COALESCE(MAX(position), -1)::int FROM credits;

-- name: InsertCredit :one
INSERT INTO credits (position, partner_id, name, logo_image_id, logo_plate, website_url)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: UpdateOwnCredit :one
-- NULL leaves a column alone; an empty website_url clears it. Own credits only.
UPDATE credits
SET
    name          = COALESCE(sqlc.narg('name'), name),
    logo_image_id = COALESCE(sqlc.narg('logo_image_id'), logo_image_id),
    logo_plate    = COALESCE(sqlc.narg('logo_plate'), logo_plate),
    website_url   = NULLIF(COALESCE(sqlc.narg('website_url'), website_url), ''),
    updated_at    = NOW()
WHERE id = sqlc.arg('id') AND partner_id IS NULL
RETURNING *;

-- name: DeleteCredit :exec
DELETE FROM credits WHERE id = $1;

-- name: SetCreditPosition :exec
UPDATE credits SET position = $2, updated_at = NOW() WHERE id = $1;

-- name: RenumberCredits :exec
-- Closes the gap a delete leaves; the position key is deferred, so the shift is safe.
UPDATE credits c
SET position = r.rn
FROM (
    SELECT id, (ROW_NUMBER() OVER (ORDER BY position) - 1)::int AS rn
    FROM credits
) r
WHERE c.id = r.id AND c.position <> r.rn;

-- name: IsPartnerCredited :one
SELECT EXISTS (SELECT 1 FROM credits WHERE partner_id = $1) AS credited;
