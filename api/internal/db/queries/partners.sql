-- name: CreatePartner :one
INSERT INTO partners (name, slug, logo_image_id, website_url, description, is_active, metadata, logo_plate)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
RETURNING *;

-- name: GetPartnerByID :one
WITH brand_counts AS (
    SELECT partner_id, COUNT(*)::int AS brands_count
    FROM partner_brands
    GROUP BY partner_id
)
SELECT
    p.id, p.name, p.slug, p.logo_image_id, p.website_url, p.description, 
    p.is_active, p.logo_plate, p.created_at, p.updated_at,
    (
      COALESCE(p.metadata, '{}'::jsonb) || 
      jsonb_build_object('brandsCount', COALESCE(bc.brands_count, 0))
    )::jsonb AS metadata,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash
FROM partners p
LEFT JOIN images i ON p.logo_image_id = i.id
LEFT JOIN brand_counts bc ON bc.partner_id = p.id
WHERE p.id = $1;

-- name: GetPartnerBySlug :one
WITH brand_counts AS (
    SELECT partner_id, COUNT(*)::int AS brands_count
    FROM partner_brands
    GROUP BY partner_id
)
SELECT
    p.id, p.name, p.slug, p.logo_image_id, p.website_url, p.description, 
    p.is_active, p.logo_plate, p.created_at, p.updated_at,
    (
      COALESCE(p.metadata, '{}'::jsonb) || 
      jsonb_build_object('brandsCount', COALESCE(bc.brands_count, 0))
    )::jsonb AS metadata,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash
FROM partners p
LEFT JOIN images i ON p.logo_image_id = i.id
LEFT JOIN brand_counts bc ON bc.partner_id = p.id
WHERE p.slug = $1;

-- name: ListPartners :many
WITH brand_counts AS (
    SELECT partner_id, COUNT(*)::int AS brands_count
    FROM partner_brands
    GROUP BY partner_id
)
SELECT
    p.id, p.name, p.slug, p.logo_image_id, p.website_url, p.description, 
    p.is_active, p.logo_plate, p.created_at, p.updated_at,
    (
      COALESCE(p.metadata, '{}'::jsonb) || 
      jsonb_build_object('brandsCount', COALESCE(bc.brands_count, 0))
    )::jsonb AS metadata,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash
FROM partners p
LEFT JOIN images i ON p.logo_image_id = i.id
LEFT JOIN brand_counts bc ON bc.partner_id = p.id
WHERE (sqlc.narg('is_active')::boolean IS NULL OR p.is_active = sqlc.narg('is_active')::boolean)
ORDER BY p.created_at DESC;

-- name: ListPartnersWithBrands :many
WITH brand_counts AS (
    SELECT partner_id, COUNT(*)::int AS brands_count
    FROM partner_brands
    GROUP BY partner_id
)
SELECT
    p.id, p.name, p.slug, p.logo_image_id, p.website_url, p.description, 
    p.is_active, p.logo_plate, p.created_at, p.updated_at,
    (
      COALESCE(p.metadata, '{}'::jsonb) || 
      jsonb_build_object('brandsCount', COALESCE(bc.brands_count, 0))
    )::jsonb AS metadata,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash,
    pb.id AS brand_id,
    pb.name AS brand_name,
    pb.code AS brand_code,
    pb.logo_image_id AS brand_logo_image_id,
    pb.created_at AS brand_created_at,
    pb.updated_at AS brand_updated_at
FROM partners p
LEFT JOIN images i ON p.logo_image_id = i.id
LEFT JOIN brand_counts bc ON bc.partner_id = p.id
LEFT JOIN partner_brands pb ON pb.partner_id = p.id
WHERE (sqlc.narg('is_active')::boolean IS NULL OR p.is_active = sqlc.narg('is_active')::boolean)
ORDER BY p.name ASC, pb.name ASC;

-- name: UpdatePartner :one
UPDATE partners
SET
    name          = COALESCE($2, name),
    slug          = COALESCE($3, slug),
    logo_image_id = COALESCE($4, logo_image_id),
    website_url   = COALESCE($5, website_url),
    description   = COALESCE($6, description),
    is_active     = COALESCE($7, is_active),
    metadata      = COALESCE($8, metadata),
    logo_plate    = COALESCE($9, logo_plate),
    updated_at    = NOW()
WHERE id = $1
RETURNING *;

-- name: DeletePartner :exec
DELETE FROM partners WHERE id = $1;
