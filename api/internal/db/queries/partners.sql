-- name: GetPartnerByID :one
SELECT 
    p.id, 
    p.name, 
    p.slug, 
    p.logo_image_id, 
    p.website_url, 
    p.description, 
    p.is_active, 
    p.created_at, 
    p.updated_at,
    (COALESCE(p.metadata, '{}'::jsonb) || jsonb_build_object('brandsCount', (
        SELECT COUNT(*)::int FROM partner_brands pb WHERE pb.partner_id = p.id
    )))::jsonb AS metadata
FROM partners p
WHERE p.id = $1;

-- name: GetPartnerBySlug :one
SELECT 
    p.id, 
    p.name, 
    p.slug, 
    p.logo_image_id, 
    p.website_url, 
    p.description, 
    p.is_active, 
    p.created_at, 
    p.updated_at,
    (COALESCE(p.metadata, '{}'::jsonb) || jsonb_build_object('brandsCount', (
        SELECT COUNT(*)::int FROM partner_brands pb WHERE pb.partner_id = p.id
    )))::jsonb AS metadata
FROM partners p
WHERE p.slug = $1;

-- name: ListPartners :many
SELECT 
    p.id, 
    p.name, 
    p.slug, 
    p.logo_image_id, 
    p.website_url, 
    p.description, 
    p.is_active, 
    p.created_at, 
    p.updated_at,
    (COALESCE(p.metadata, '{}'::jsonb) || jsonb_build_object('brandsCount', (
        SELECT COUNT(*)::int FROM partner_brands pb WHERE pb.partner_id = p.id
    )))::jsonb AS metadata
FROM partners p
WHERE (sqlc.narg('is_active')::boolean IS NULL OR p.is_active = sqlc.narg('is_active')::boolean)
ORDER BY p.created_at DESC;

-- name: CountPartners :one
SELECT COUNT(*)
FROM partners
WHERE (sqlc.narg('is_active')::boolean IS NULL OR is_active = sqlc.narg('is_active')::boolean);

-- name: CreatePartner :one
INSERT INTO partners (
    name,
    slug,
    logo_image_id,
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
logo_image_id    = COALESCE($4, logo_image_id),
website_url = COALESCE($5, website_url),
description = COALESCE($6, description),
is_active   = COALESCE($7, is_active),
metadata    = COALESCE($8, metadata),
updated_at  = NOW()
WHERE id = $1
RETURNING *;

-- name: DeletePartner :exec
DELETE FROM partners
WHERE id = $1;

