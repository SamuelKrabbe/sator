-- name: GetPartnerBrandByID :one
SELECT *
FROM partner_brands
WHERE id = $1;

-- name: GetPartnerBrandByCode :one
SELECT *
FROM partner_brands
WHERE code = $1;

-- name: PartnerBrandCodeExists :one
SELECT EXISTS (
    SELECT 1
    FROM partner_brands
    WHERE code = $1
);

-- name: ListPartnerBrandsByPartnerID :many
SELECT *
FROM partner_brands
WHERE partner_id = $1
ORDER BY created_at DESC;

-- name: CountPartnerBrandsByPartnerID :one
SELECT COUNT(*)
FROM partner_brands
WHERE partner_id = $1;

-- name: CreatePartnerBrand :one
INSERT INTO partner_brands (
    partner_id,
    name,
    logo_image_id,
    code
)
VALUES (
    $1,
    $2,
    $3,
    $4
)
RETURNING *;

-- name: UpdatePartnerBrand :one
UPDATE partner_brands
SET
    name       = COALESCE($2, name),
    logo_image_id   = COALESCE($3, logo_image_id),
    code       = COALESCE($4, code),
    updated_at = NOW()
WHERE id = $1
RETURNING *;

-- name: DeletePartnerBrand :exec
DELETE FROM partner_brands
WHERE id = $1;
