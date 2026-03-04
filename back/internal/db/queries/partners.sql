-- name: GetPartnerByID :one
SELECT *
FROM partners
WHERE id = $1
  AND deleted_at IS NULL;

-- name: GetPartnerBySlug :one
SELECT *
FROM partners
WHERE slug = $1
  AND deleted_at IS NULL;

-- name: ListPartners :many
SELECT *
FROM partners
WHERE deleted_at IS NULL
  AND (sqlc.narg('is_active')::boolean IS NULL OR is_active = sqlc.narg('is_active')::boolean)
  AND (@search::text = '' OR name ILIKE '%' || @search || '%')
ORDER BY created_at DESC
LIMIT @limit_val OFFSET @offset_val;

-- name: CountPartners :one
SELECT COUNT(*)
FROM partners
WHERE deleted_at IS NULL
  AND (sqlc.narg('is_active')::boolean IS NULL OR is_active = sqlc.narg('is_active')::boolean)
  AND (@search::text = '' OR name ILIKE '%' || @search || '%');

-- name: CreatePartner :one
INSERT INTO partners (
  name,
  slug,
  logo_url,
  website_url,
  description,
  is_active,
  metadata
)
VALUES (
  $1,
  $2,
  $3,
  $4,
  $5,
  $6,
  $7
)
RETURNING *;

-- name: UpdatePartner :one
UPDATE partners
SET
  name        = COALESCE($2, name),
  slug        = COALESCE($3, slug),
  logo_url    = COALESCE($4, logo_url),
  website_url = COALESCE($5, website_url),
  description = COALESCE($6, description),
  is_active   = COALESCE($7, is_active),
  metadata    = COALESCE($8, metadata),
  updated_at  = NOW()
WHERE id = $1
  AND deleted_at IS NULL
RETURNING *;

-- name: SoftDeletePartner :exec
UPDATE partners
SET
  name        = @fake_name,
  slug        = 'parceiro_deletado+' || @id::text,
  logo_url    = 'https://placehold.co/200x200.png?text=Parceiro+Deletado',
  website_url = NULL,
  description = NULL,
  is_active   = FALSE,
  metadata    = NULL,
  deleted_at  = NOW(),
  updated_at  = NOW()
WHERE id = @id
  AND deleted_at IS NULL;

-- name: RestorePartner :one
UPDATE partners
SET
  deleted_at = NULL,
  updated_at = NOW()
WHERE id = $1
  AND deleted_at IS NOT NULL
RETURNING *;

-- name: SlugExists :one
SELECT EXISTS (
  SELECT 1
  FROM partners
  WHERE slug = @slug
    AND deleted_at IS NULL
    AND (sqlc.narg('id')::uuid IS NULL OR id != sqlc.narg('id')::uuid)
);
