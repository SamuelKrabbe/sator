-- name: CreateCultivarDetails :one
INSERT INTO cultivar_details (
    cultivar_id, uses, growth_cycle, propagation,
    fertility_requirement, drought_tolerance, waterlogging_tolerance, cold_tolerance, spittlebug_resistance,
    dm_yield_t_ha_year, crude_protein_pct, stocking_rate_ua_ha, daily_gain_g,
    ground_cover_speed, desiccation_ease, shade_tolerance, intercropping_ease,
    seeding_rate_kg_spv_ha, target_plants_m2, sowing_depth_cm,
    source, source_title, source_url, source_checked_on,
    created_by, updated_by
)
VALUES (
    $1, $2, $3, $4,
    $5, $6, $7, $8, $9,
    $10, $11, $12, $13,
    $14, $15, $16, $17,
    $18, $19, $20,
    $21, $22, $23, $24,
    $25, $26
)
RETURNING *;

-- name: ListCultivarDetails :many
SELECT * FROM cultivar_details;

-- name: GetCultivarDetailsByCultivarID :one
SELECT * FROM cultivar_details
WHERE cultivar_id = $1;

-- name: UpdateCultivarDetails :one
-- The admin always sends the whole record, so every column is replaced as sent:
-- NULL clears it.
UPDATE cultivar_details
SET
    uses = $2,
    growth_cycle = $3,
    propagation = $4,
    fertility_requirement = $5,
    drought_tolerance = $6,
    waterlogging_tolerance = $7,
    cold_tolerance = $8,
    spittlebug_resistance = $9,
    dm_yield_t_ha_year = $10,
    crude_protein_pct = $11,
    stocking_rate_ua_ha = $12,
    daily_gain_g = $13,
    ground_cover_speed = $14,
    desiccation_ease = $15,
    shade_tolerance = $16,
    intercropping_ease = $17,
    seeding_rate_kg_spv_ha = $18,
    target_plants_m2 = $19,
    sowing_depth_cm = $20,
    source = $21,
    source_title = $22,
    source_url = $23,
    source_checked_on = $24,
    updated_by = $25,
    updated_at = now()
WHERE cultivar_id = $1
RETURNING *;

-- name: DeleteCultivarDetails :exec
DELETE FROM cultivar_details WHERE cultivar_id = $1;
