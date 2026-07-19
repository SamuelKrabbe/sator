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

-- name: CheckImageIsReferenced :one
SELECT EXISTS (
    SELECT 1
    FROM partners p
    WHERE p.logo_image_id = sqlc.arg(image_id)

    UNION ALL

    SELECT 1
    FROM partner_brands pb
    WHERE pb.logo_image_id = sqlc.arg(image_id)

    UNION ALL

    SELECT 1
    FROM users u
    WHERE u.avatar_image_id = sqlc.arg(image_id)
) AS is_referenced;
