-- name: CreateCultivar :one
INSERT INTO cultivars (name, pms_golden, pms_podium, created_by, updated_by, is_brs)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING id, name, pms_golden, pms_podium, created_by, updated_by, created_at, updated_at, is_brs;

-- name: ListCultivars :many
SELECT id, name, pms_golden, pms_podium, created_by, updated_by, created_at, updated_at, is_brs
FROM cultivars
ORDER BY name ASC;

-- name: GetCultivarWithDetailsByID :one
SELECT
    c.id, c.name, c.pms_golden, c.pms_podium, c.created_by, c.updated_by, c.created_at, c.updated_at, c.is_brs,
    d.id AS details_id, d.growth_form, d.height_cm, d.usage, d.rainfall_min_mm, d.dry_matter_protein_percent, d.sowing_depth_cm, d.growth_cycle, d.forage_production_ton_ms_ha_year, d.ind_soil_fertility, d.ind_digestibility, d.ind_palatability, d.ind_drought_tolerance, d.ind_cold_tolerance, d.ind_spittlebug_tolerance, d.created_by AS details_created_by, d.updated_by AS details_updated_by, d.created_at AS details_created_at, d.updated_at AS details_updated_at
FROM cultivars c
LEFT JOIN cultivar_details d ON d.cultivar_id = c.id
WHERE c.id = $1;

-- name: ListCultivarsWithDetails :many
SELECT
    c.id, c.name, c.pms_golden, c.pms_podium, c.created_by, c.updated_by, c.created_at, c.updated_at, c.is_brs,
    d.id AS details_id, d.growth_form, d.height_cm, d.usage, d.rainfall_min_mm, d.dry_matter_protein_percent, d.sowing_depth_cm, d.growth_cycle, d.forage_production_ton_ms_ha_year, d.ind_soil_fertility, d.ind_digestibility, d.ind_palatability, d.ind_drought_tolerance, d.ind_cold_tolerance, d.ind_spittlebug_tolerance, d.created_by AS details_created_by, d.updated_by AS details_updated_by, d.created_at AS details_created_at, d.updated_at AS details_updated_at
FROM cultivars c
LEFT JOIN cultivar_details d ON d.cultivar_id = c.id
ORDER BY c.name ASC;

-- name: GetCultivarByID :one
SELECT id, name, pms_golden, pms_podium, created_by, updated_by, created_at, updated_at, is_brs
FROM cultivars
WHERE id = $1;

-- name: GetCultivarByName :one
SELECT id, name, pms_golden, pms_podium, created_by, updated_by, created_at, updated_at, is_brs
FROM cultivars
WHERE name = $1;

-- name: UpdateCultivar :one
UPDATE cultivars
SET
    name       = COALESCE($2, name),
    pms_golden = COALESCE($3, pms_golden),
    pms_podium = COALESCE($4, pms_podium),
    updated_by = COALESCE($5, updated_by),
    is_brs     = COALESCE($6, is_brs),
    updated_at = NOW()
WHERE id = $1
RETURNING id, name, pms_golden, pms_podium, created_by, updated_by, created_at, updated_at, is_brs;

-- name: DeleteCultivar :exec
DELETE FROM cultivars WHERE id = $1;

-- name: SearchCultivarsByName :many
SELECT id, name, pms_golden, pms_podium, created_by, updated_by, created_at, updated_at, is_brs
FROM cultivars
WHERE name ILIKE '%' || $1 || '%'
ORDER BY name ASC;
