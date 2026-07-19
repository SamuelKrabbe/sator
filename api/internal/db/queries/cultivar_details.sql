-- name: CreateCultivarDetails :one
INSERT INTO cultivar_details (
    cultivar_id, growth_form, height_cm, usage, rainfall_min_mm,
    dry_matter_protein_percent, sowing_depth_cm, growth_cycle,
    forage_production_ton_ms_ha_year, ind_soil_fertility, ind_digestibility,
    ind_palatability, ind_drought_tolerance, ind_cold_tolerance,
    ind_spittlebug_tolerance, created_by, updated_by
)
VALUES (
    $1, $2, $3, $4, $5, $6, $7, $8, $9,
    $10, $11, $12, $13, $14, $15, $16, $17
)
RETURNING *;

-- name: ListCultivarDetails :many
SELECT * FROM cultivar_details;

-- name: GetCultivarDetailsByCultivarID :one
SELECT * FROM cultivar_details
WHERE cultivar_id = $1;

-- name: UpdateCultivarDetails :one
UPDATE cultivar_details
SET
    growth_form = COALESCE($2, growth_form),
    height_cm = COALESCE($3, height_cm),
    usage = COALESCE($4, usage),
    rainfall_min_mm = COALESCE($5, rainfall_min_mm),
    dry_matter_protein_percent = COALESCE($6, dry_matter_protein_percent),
    sowing_depth_cm = COALESCE($7, sowing_depth_cm),
    growth_cycle = COALESCE($8, growth_cycle),
    forage_production_ton_ms_ha_year = COALESCE($9, forage_production_ton_ms_ha_year),
    ind_soil_fertility = COALESCE($10, ind_soil_fertility),
    ind_digestibility = COALESCE($11, ind_digestibility),
    ind_palatability = COALESCE($12, ind_palatability),
    ind_drought_tolerance = COALESCE($13, ind_drought_tolerance),
    ind_cold_tolerance = COALESCE($14, ind_cold_tolerance),
    ind_spittlebug_tolerance = COALESCE($15, ind_spittlebug_tolerance),
    updated_by = COALESCE($16, updated_by),
    updated_at = now()
WHERE cultivar_id = $1
RETURNING *;

-- name: DeleteCultivarDetails :exec
DELETE FROM cultivar_details WHERE cultivar_id = $1;
