-- name: CreateCultivar :one
INSERT INTO cultivars (name, created_by, updated_by, is_brs, species)
VALUES ($1, $2, $3, $4, $5)
RETURNING id, name, created_by, updated_by, created_at, updated_at, is_brs, species;

-- name: ListCultivars :many
SELECT id, name, created_by, updated_by, created_at, updated_at, is_brs, species
FROM cultivars
ORDER BY name ASC;

-- name: GetCultivarWithDetailsByID :one
SELECT
    c.id, c.name, c.created_by, c.updated_by, c.created_at, c.updated_at, c.is_brs, c.species,
    d.id AS details_id, d.growth_form_pt, d.growth_form_en, d.growth_form_es, d.growth_form_source_lang, d.height_cm, d.usage_pt, d.usage_en, d.usage_es, d.usage_source_lang, d.rainfall_min_mm, d.dry_matter_protein_percent, d.sowing_depth_cm, d.growth_cycle, d.forage_production_ton_ms_ha_year, d.ind_soil_fertility, d.ind_digestibility, d.ind_palatability, d.ind_drought_tolerance, d.ind_cold_tolerance, d.ind_spittlebug_tolerance, d.created_by AS details_created_by, d.updated_by AS details_updated_by, d.created_at AS details_created_at, d.updated_at AS details_updated_at
FROM cultivars c
LEFT JOIN cultivar_details d ON d.cultivar_id = c.id
WHERE c.id = $1;

-- name: ListCultivarsWithDetails :many
SELECT
    c.id, c.name, c.created_by, c.updated_by, c.created_at, c.updated_at, c.is_brs, c.species,
    d.id AS details_id, d.growth_form_pt, d.growth_form_en, d.growth_form_es, d.growth_form_source_lang, d.height_cm, d.usage_pt, d.usage_en, d.usage_es, d.usage_source_lang, d.rainfall_min_mm, d.dry_matter_protein_percent, d.sowing_depth_cm, d.growth_cycle, d.forage_production_ton_ms_ha_year, d.ind_soil_fertility, d.ind_digestibility, d.ind_palatability, d.ind_drought_tolerance, d.ind_cold_tolerance, d.ind_spittlebug_tolerance, d.created_by AS details_created_by, d.updated_by AS details_updated_by, d.created_at AS details_created_at, d.updated_at AS details_updated_at
FROM cultivars c
LEFT JOIN cultivar_details d ON d.cultivar_id = c.id
ORDER BY c.name ASC;

-- name: GetCultivarByID :one
SELECT id, name, created_by, updated_by, created_at, updated_at, is_brs, species
FROM cultivars
WHERE id = $1;

-- name: GetCultivarByName :one
SELECT id, name, created_by, updated_by, created_at, updated_at, is_brs, species
FROM cultivars
WHERE name = $1;

-- name: UpdateCultivar :one
UPDATE cultivars
SET
    name       = COALESCE($2, name),
    updated_by = COALESCE($3, updated_by),
    is_brs     = COALESCE($4, is_brs),
    species    = NULLIF(COALESCE($5, species), ''),
    updated_at = NOW()
WHERE id = $1
RETURNING id, name, created_by, updated_by, created_at, updated_at, is_brs, species;

-- name: DeleteCultivar :exec
DELETE FROM cultivars WHERE id = $1;

-- name: SearchCultivarsByName :many
SELECT id, name, created_by, updated_by, created_at, updated_at, is_brs, species
FROM cultivars
WHERE name ILIKE '%' || $1 || '%'
ORDER BY name ASC;
