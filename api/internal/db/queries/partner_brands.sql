-- name: CreatePartnerBrand :one
INSERT INTO partner_brands (partner_id, brand_id, code, is_test)
VALUES ($1, $2, $3, $4)
RETURNING *;

-- name: ListPartnerBrands :many
SELECT
    pb.*,
    COALESCE(rt.active_sessions, 0)::int AS active_sessions
FROM partner_brands pb
LEFT JOIN (
    SELECT subject_id, COUNT(*) AS active_sessions
    FROM refresh_tokens
    WHERE subject_type = 'partner_brand' AND expires_at > now()
    GROUP BY subject_id
) rt ON rt.subject_id = pb.id
ORDER BY pb.created_at DESC;

-- name: GetPartnerBrandByID :one
SELECT
    pb.*,
    COALESCE(rt.active_sessions, 0)::int AS active_sessions
FROM partner_brands pb
LEFT JOIN (
    SELECT subject_id, COUNT(*) AS active_sessions
    FROM refresh_tokens
    WHERE subject_type = 'partner_brand' AND expires_at > now()
    GROUP BY subject_id
) rt ON rt.subject_id = pb.id
WHERE pb.id = $1;

-- Unmarking drops an open unlock, so marking again later never inherits one.
-- name: UpdatePartnerBrand :one
UPDATE partner_brands
SET brand_id = $2, code = $3, is_test = $4,
    login_unlocked_until = CASE WHEN $4 THEN login_unlocked_until END,
    updated_at = NOW()
WHERE id = $1
RETURNING *;

-- Ten minutes is enough to type the code on the phone, short enough to never be left open.
-- name: UnlockTestCodeLogin :one
UPDATE partner_brands
SET login_unlocked_until = NOW() + interval '10 minutes'
WHERE id = $1 AND is_test
RETURNING login_unlocked_until;

-- One login per unlock; the row lock makes two racing logins take it once.
-- name: ConsumeTestCodeUnlock :one
UPDATE partner_brands
SET login_unlocked_until = NULL
WHERE id = $1 AND is_test AND login_unlocked_until > NOW()
RETURNING id;

-- name: DeletePartnerBrand :exec
DELETE FROM partner_brands WHERE id = $1;

-- name: CheckPartnerBrandCodeExists :one
SELECT EXISTS (
    SELECT 1 FROM partner_brands WHERE code = $1
);

-- The session's view: the code, the brand it sells and the seller's state.
-- name: GetBrandSessionByCode :one
SELECT
    pb.id, pb.partner_id, pb.brand_id, pb.code, pb.is_test, pb.created_at, pb.updated_at,
    b.name, b.logo_image_id, b.logo_plate, b.can_sell_brs,
    p.is_active AS partner_is_active,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash
FROM partner_brands pb
JOIN brands b ON b.id = pb.brand_id
JOIN partners p ON p.id = pb.partner_id
LEFT JOIN images i ON i.id = b.logo_image_id
WHERE pb.code = $1;

-- name: GetBrandSessionByID :one
SELECT
    pb.id, pb.partner_id, pb.brand_id, pb.code, pb.created_at, pb.updated_at,
    b.name, b.logo_image_id, b.logo_plate, b.can_sell_brs,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash
FROM partner_brands pb
JOIN brands b ON b.id = pb.brand_id
LEFT JOIN images i ON i.id = b.logo_image_id
WHERE pb.id = $1;

-- name: GetSessionBrandID :one
SELECT brand_id FROM partner_brands WHERE id = $1;

-- The seller's state, not the owner's: deactivating Basso must not end a store's code.
-- name: GetSellerActiveByPartnerBrandID :one
SELECT p.is_active
FROM partner_brands pb
JOIN partners p ON p.id = pb.partner_id
WHERE pb.id = $1;

-- name: GetPartnerBrandSellerID :one
SELECT partner_id FROM partner_brands WHERE id = $1;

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

-- name: ListPartnerBrandIDsByBrandID :many
SELECT id FROM partner_brands WHERE brand_id = $1;

-- name: ListPartnerBrandIDsByPartnerID :many
SELECT id FROM partner_brands WHERE partner_id = $1;
