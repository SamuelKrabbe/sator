-- name: CreateCultivarDetails :one
INSERT INTO cultivar_details (
    cultivar_id,
    growth_form,
    height_cm,
    usage,
    rainfall_min_mm,
    dry_matter_protein_percent,
    sowing_depth_cm,
    growth_cycle,
    forage_production_ton_ms_ha_year,
    ind_soil_fertility,
    ind_digestibility,
    ind_palatability,
    ind_drought_tolerance,
    ind_cold_tolerance,
    ind_spittlebug_tolerance,
    created_by,
    updated_by
)
VALUES (
    $1,$2,$3,$4,$5,$6,$7,$8,$9,
    $10,$11,$12,$13,$14,$15,$16,$17
)
RETURNING *;

-- name: GetCultivarDetailsByCultivarID :one
SELECT *
FROM cultivar_details
WHERE cultivar_id = $1;

-- name: GetCultivarWithDetails :one
SELECT
c.id,
c.name,
c.pms_golden,
c.pms_podium,
c.created_by,
c.updated_by,
c.created_at,
c.updated_at,

d.growth_form,
d.height_cm,
d.usage,
d.rainfall_min_mm,
d.dry_matter_protein_percent,
d.sowing_depth_cm,
d.growth_cycle,
d.forage_production_ton_ms_ha_year,
d.ind_soil_fertility,
d.ind_digestibility,
d.ind_palatability,
d.ind_drought_tolerance,
d.ind_cold_tolerance,
d.ind_spittlebug_tolerance,
d.created_by,
d.updated_by,
d.created_at,
d.updated_at

FROM cultivars c
LEFT JOIN cultivar_details d
ON d.cultivar_id = c.id
WHERE c.id = $1;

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
DELETE FROM cultivar_details
WHERE cultivar_id = $1;
