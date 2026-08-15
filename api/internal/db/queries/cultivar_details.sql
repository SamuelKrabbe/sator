-- name: CreateCultivarDetails :one
INSERT INTO cultivar_details (
    cultivar_id, growth_form_pt, growth_form_en, growth_form_es, growth_form_source_lang,
    height_cm, usage_pt, usage_en, usage_es, usage_source_lang, rainfall_min_mm,
    dry_matter_protein_percent, sowing_depth_cm, growth_cycle,
    forage_production_ton_ms_ha_year, ind_soil_fertility, ind_digestibility,
    ind_palatability, ind_drought_tolerance, ind_cold_tolerance,
    ind_spittlebug_tolerance, created_by, updated_by
)
VALUES (
    $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
    $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23
)
RETURNING *;

-- name: ListCultivarDetails :many
SELECT * FROM cultivar_details;

-- name: GetCultivarDetailsByCultivarID :one
SELECT * FROM cultivar_details
WHERE cultivar_id = $1;

-- name: UpdateCultivarDetails :one
-- COALESCE is kept on every column, including the six i18n text columns:
-- a NULL parameter means "leave unchanged", a non-nil empty string means
-- "clear" (COALESCE('', col) writes ''). The mapper (Task 3) is responsible
-- for distinguishing an absent request field (-> NULL) from an emptied one
-- (-> ""); this query does not add a separate clearing sentinel.
UPDATE cultivar_details
SET
    growth_form_pt = COALESCE($2, growth_form_pt),
    growth_form_en = COALESCE($3, growth_form_en),
    growth_form_es = COALESCE($4, growth_form_es),
    growth_form_source_lang = COALESCE($5, growth_form_source_lang),
    height_cm = COALESCE($6, height_cm),
    usage_pt = COALESCE($7, usage_pt),
    usage_en = COALESCE($8, usage_en),
    usage_es = COALESCE($9, usage_es),
    usage_source_lang = COALESCE($10, usage_source_lang),
    rainfall_min_mm = COALESCE($11, rainfall_min_mm),
    dry_matter_protein_percent = COALESCE($12, dry_matter_protein_percent),
    sowing_depth_cm = COALESCE($13, sowing_depth_cm),
    growth_cycle = COALESCE($14, growth_cycle),
    forage_production_ton_ms_ha_year = COALESCE($15, forage_production_ton_ms_ha_year),
    ind_soil_fertility = COALESCE($16, ind_soil_fertility),
    ind_digestibility = COALESCE($17, ind_digestibility),
    ind_palatability = COALESCE($18, ind_palatability),
    ind_drought_tolerance = COALESCE($19, ind_drought_tolerance),
    ind_cold_tolerance = COALESCE($20, ind_cold_tolerance),
    ind_spittlebug_tolerance = COALESCE($21, ind_spittlebug_tolerance),
    updated_by = COALESCE($22, updated_by),
    updated_at = now()
WHERE cultivar_id = $1
RETURNING *;

-- name: DeleteCultivarDetails :exec
DELETE FROM cultivar_details WHERE cultivar_id = $1;
