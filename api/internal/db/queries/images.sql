-- name: CreateImage :one
INSERT INTO images (
    storage_key,
    mime_type,
    width,
    height,
    hash
)
VALUES (
    $1,
    $2,
    $3,
    $4,
    $5
)
RETURNING *;

-- name: GetImageByID :one
SELECT *
FROM images
WHERE id = $1
LIMIT 1;

-- name: GetImageByHash :one
SELECT *
FROM images
WHERE hash = $1
LIMIT 1;

-- name: ListImages :many
SELECT * FROM images;

-- name: DeleteImage :exec
DELETE FROM images
WHERE id = $1;

-- name: IsImageVisibleToBrand :one
-- A brand session (brand_id is its partner_brands id) may resolve its seller's logo
-- and its brand's, plus the default BRS brand's logo and its owner's, plus every
-- footer entry's logo: the footer shows the same footer entries to every session.
SELECT EXISTS (
    SELECT 1
    FROM partner_brands pb
    JOIN partners p ON p.id = pb.partner_id
    JOIN brands b ON b.id = pb.brand_id
    WHERE pb.id = sqlc.arg(brand_id)
      AND sqlc.arg(image_id) IN (b.logo_image_id, p.logo_image_id)

    UNION ALL

    SELECT 1
    FROM brands b
    JOIN partners p ON p.id = b.partner_id
    WHERE b.is_default_brs_brand
      AND sqlc.arg(image_id) IN (b.logo_image_id, p.logo_image_id)

    UNION ALL

    SELECT 1
    FROM footer_entries c
    LEFT JOIN partners p ON p.id = c.partner_id
    WHERE sqlc.arg(image_id) IN (c.logo_image_id, p.logo_image_id)
) AS visible;

-- name: CheckImageIsReferenced :one
SELECT EXISTS (
    SELECT 1
    FROM partners p
    WHERE p.logo_image_id = sqlc.arg(image_id)

    UNION ALL

    SELECT 1
    FROM brands b
    WHERE b.logo_image_id = sqlc.arg(image_id)

    UNION ALL

    SELECT 1
    FROM users u
    WHERE u.avatar_image_id = sqlc.arg(image_id)

    UNION ALL

    SELECT 1
    FROM footer_entries c
    WHERE c.logo_image_id = sqlc.arg(image_id)
) AS is_referenced;
