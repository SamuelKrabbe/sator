-- name: CreateBrand :one
INSERT INTO brands (partner_id, name, logo_image_id, can_sell_brs, is_default_brs_brand, logo_plate)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: ListBrands :many
SELECT
    b.*,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash,
    (SELECT COUNT(*) FROM partner_brands pb WHERE pb.brand_id = b.id)::int AS codes_count
FROM brands b
LEFT JOIN images i ON i.id = b.logo_image_id
ORDER BY b.name ASC;

-- name: ListBrandsByPartnerID :many
SELECT
    b.*,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash,
    (SELECT COUNT(*) FROM partner_brands pb WHERE pb.brand_id = b.id)::int AS codes_count
FROM brands b
LEFT JOIN images i ON i.id = b.logo_image_id
WHERE b.partner_id = $1
ORDER BY b.created_at DESC;

-- name: GetBrandByID :one
SELECT
    b.*,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash,
    (SELECT COUNT(*) FROM partner_brands pb WHERE pb.brand_id = b.id)::int AS codes_count
FROM brands b
LEFT JOIN images i ON i.id = b.logo_image_id
WHERE b.id = $1;

-- name: UpdateBrand :one
UPDATE brands
SET
    partner_id           = $2,
    name                 = $3,
    logo_image_id        = $4,
    can_sell_brs         = $5,
    is_default_brs_brand = $6,
    logo_plate           = $7,
    updated_at           = NOW()
WHERE id = $1
RETURNING *;

-- name: DeleteBrand :exec
DELETE FROM brands WHERE id = $1;

-- Os códigos do próprio dono vão junto com a marca; um código de outro parceiro
-- faz o DeleteBrand seguinte falhar em partner_brands_brand_id_fkey.
-- name: DeleteOwnerCodesForBrand :many
DELETE FROM partner_brands pb
USING brands b
WHERE b.id = $1 AND pb.brand_id = b.id AND pb.partner_id = b.partner_id
RETURNING pb.id;

-- name: ClearDefaultBrsBrand :exec
UPDATE brands SET is_default_brs_brand = false, updated_at = NOW()
WHERE is_default_brs_brand;

-- name: GetDefaultBrsBrand :one
SELECT b.id, b.name, b.logo_image_id, b.logo_plate, p.logo_image_id AS partner_logo_image_id
FROM brands b
JOIN partners p ON p.id = b.partner_id
WHERE b.is_default_brs_brand;

-- name: GetBrsBrandForPartnerBrand :one
SELECT b.id, b.name, b.can_sell_brs, b.logo_image_id, b.logo_plate, p.logo_image_id AS partner_logo_image_id
FROM partner_brands pb
JOIN brands b ON b.id = pb.brand_id
JOIN partners p ON p.id = b.partner_id
WHERE pb.id = $1;

-- name: PartnerOwnsDefaultBrsBrand :one
SELECT EXISTS (
    SELECT 1 FROM brands
    WHERE partner_id = $1 AND is_default_brs_brand
);
