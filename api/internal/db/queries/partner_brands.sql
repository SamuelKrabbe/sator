-- name: CreatePartnerBrand :one
INSERT INTO partner_brands (partner_id, name, logo_image_id, code, can_sell_brs, is_default_brs_brand, logo_plate)
VALUES ($1, $2, $3, $4, $5, $6, $7)
RETURNING *;

-- name: ListPartnerBrands :many
SELECT
    pb.id, pb.partner_id, pb.name, pb.logo_image_id, pb.code, pb.created_at, pb.updated_at, pb.can_sell_brs, pb.is_default_brs_brand, pb.logo_plate,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash,
    COALESCE(rt.active_sessions, 0)::int AS active_sessions
FROM partner_brands pb
LEFT JOIN images i ON pb.logo_image_id = i.id
LEFT JOIN (
    SELECT subject_id, COUNT(*) AS active_sessions
    FROM refresh_tokens
    WHERE subject_type = 'partner_brand' AND expires_at > now()
    GROUP BY subject_id
) rt ON rt.subject_id = pb.id
ORDER BY pb.name ASC;

-- name: GetPartnerBrandByID :one
SELECT 
    pb.*,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash
FROM partner_brands pb
LEFT JOIN images i ON pb.logo_image_id = i.id
WHERE pb.id = $1;

-- name: GetPartnerBrandByCode :one
SELECT
    pb.*,
    p.is_active AS partner_is_active,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash
FROM partner_brands pb
JOIN partners p ON pb.partner_id = p.id
LEFT JOIN images i ON pb.logo_image_id = i.id
WHERE pb.code = $1;

-- name: CheckPartnerBrandCodeExists :one
SELECT EXISTS (
    SELECT 1 FROM partner_brands WHERE code = $1
);

-- name: ListPartnerBrandsByPartnerID :many
SELECT 
    pb.*,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash,
    COALESCE(rt.active_sessions, 0)::int AS active_sessions
FROM partner_brands pb
LEFT JOIN images i ON pb.logo_image_id = i.id
LEFT JOIN (
    SELECT subject_id, COUNT(*) AS active_sessions
    FROM refresh_tokens
    WHERE subject_type = 'partner_brand' AND expires_at > now()
    GROUP BY subject_id
) rt ON rt.subject_id = pb.id
WHERE pb.partner_id = $1
ORDER BY pb.created_at DESC;

-- name: UpdatePartnerBrand :one
UPDATE partner_brands
SET
    name                  = COALESCE($2, name),
    logo_image_id         = COALESCE($3, logo_image_id),
    code                  = COALESCE($4, code),
    can_sell_brs          = COALESCE($5, can_sell_brs),
    is_default_brs_brand  = COALESCE($6, is_default_brs_brand),
    logo_plate            = COALESCE($7, logo_plate),
    updated_at            = NOW()
WHERE id = $1
RETURNING *;

-- name: DeletePartnerBrand :exec
DELETE FROM partner_brands WHERE id = $1;

-- name: GetDefaultBrsBrand :one
SELECT pb.id, pb.name, pb.logo_image_id, p.logo_image_id AS partner_logo_image_id
FROM partner_brands pb
JOIN partners p ON p.id = pb.partner_id
WHERE pb.is_default_brs_brand;

-- name: GetBrsBrandByID :one
SELECT pb.id, pb.name, pb.can_sell_brs, pb.logo_image_id, p.logo_image_id AS partner_logo_image_id
FROM partner_brands pb
JOIN partners p ON p.id = pb.partner_id
WHERE pb.id = $1;

-- name: ClearDefaultBrsBrand :exec
UPDATE partner_brands SET is_default_brs_brand = false, updated_at = NOW()
WHERE is_default_brs_brand;

-- name: GetPartnerActiveByBrandID :one
SELECT p.is_active
FROM partner_brands pb
JOIN partners p ON p.id = pb.partner_id
WHERE pb.id = $1;

-- name: GetBrandSessionGuardByID :one
SELECT p.is_active, pb.sessions_revoked_at
FROM partner_brands pb
JOIN partners p ON p.id = pb.partner_id
WHERE pb.id = $1;

-- Second precision on purpose: compared against a JWT iat, which has no finer.
-- name: RevokeBrandSessions :exec
UPDATE partner_brands
SET sessions_revoked_at = date_trunc('second', NOW()), updated_at = NOW()
WHERE id = $1;
