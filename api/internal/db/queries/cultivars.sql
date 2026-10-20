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
    d.id AS details_id, d.uses, d.growth_cycle, d.propagation,
    d.fertility_requirement, d.drought_tolerance, d.waterlogging_tolerance, d.cold_tolerance, d.spittlebug_resistance,
    d.dm_yield_t_ha_year, d.crude_protein_pct, d.stocking_rate_ua_ha, d.daily_gain_g,
    d.ground_cover_speed, d.desiccation_ease, d.shade_tolerance, d.intercropping_ease,
    d.seeding_rate_kg_spv_ha, d.target_plants_m2, d.sowing_depth_cm,
    d.source, d.source_title, d.source_url, d.source_checked_on,
    d.created_by AS details_created_by, d.updated_by AS details_updated_by, d.created_at AS details_created_at, d.updated_at AS details_updated_at
FROM cultivars c
LEFT JOIN cultivar_details d ON d.cultivar_id = c.id
WHERE c.id = $1;

-- name: ListCultivarsWithDetails :many
SELECT
    c.id, c.name, c.created_by, c.updated_by, c.created_at, c.updated_at, c.is_brs, c.species,
    d.id AS details_id, d.uses, d.growth_cycle, d.propagation,
    d.fertility_requirement, d.drought_tolerance, d.waterlogging_tolerance, d.cold_tolerance, d.spittlebug_resistance,
    d.dm_yield_t_ha_year, d.crude_protein_pct, d.stocking_rate_ua_ha, d.daily_gain_g,
    d.ground_cover_speed, d.desiccation_ease, d.shade_tolerance, d.intercropping_ease,
    d.seeding_rate_kg_spv_ha, d.target_plants_m2, d.sowing_depth_cm,
    d.source, d.source_title, d.source_url, d.source_checked_on,
    d.created_by AS details_created_by, d.updated_by AS details_updated_by, d.created_at AS details_created_at, d.updated_at AS details_updated_at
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
