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
-- The admin always sends the whole record, so the range, rainfall, indicator and
-- growth_cycle columns are replaced as sent: NULL clears them. The six i18n text
-- columns keep COALESCE: a NULL parameter leaves them unchanged and a non-nil empty
-- string clears them (COALESCE('', col) writes ''), because an unchanged growth_form
-- or usage is not resent, to spare a DeepL round-trip.
--
-- The parameters are named rather than positional so the two source_lang
-- columns can be sqlc.narg: they are NOT NULL in the table, so positional
-- inference typed them as a plain string, and there is no string value that
-- means "leave unchanged" (the CHECK constraint rejects ''). Named and
-- positional parameters cannot be mixed in one query, so all of them are
-- named.
UPDATE cultivar_details
SET
    growth_form_pt = COALESCE(sqlc.narg('growth_form_pt'), growth_form_pt),
    growth_form_en = COALESCE(sqlc.narg('growth_form_en'), growth_form_en),
    growth_form_es = COALESCE(sqlc.narg('growth_form_es'), growth_form_es),
    growth_form_source_lang = COALESCE(sqlc.narg('growth_form_source_lang'), growth_form_source_lang),
    height_cm = sqlc.narg('height_cm'),
    usage_pt = COALESCE(sqlc.narg('usage_pt'), usage_pt),
    usage_en = COALESCE(sqlc.narg('usage_en'), usage_en),
    usage_es = COALESCE(sqlc.narg('usage_es'), usage_es),
    usage_source_lang = COALESCE(sqlc.narg('usage_source_lang'), usage_source_lang),
    rainfall_min_mm = sqlc.narg('rainfall_min_mm'),
    dry_matter_protein_percent = sqlc.narg('dry_matter_protein_percent'),
    sowing_depth_cm = sqlc.narg('sowing_depth_cm'),
    growth_cycle = sqlc.narg('growth_cycle'),
    forage_production_ton_ms_ha_year = sqlc.narg('forage_production_ton_ms_ha_year'),
    ind_soil_fertility = sqlc.narg('ind_soil_fertility'),
    ind_digestibility = sqlc.narg('ind_digestibility'),
    ind_palatability = sqlc.narg('ind_palatability'),
    ind_drought_tolerance = sqlc.narg('ind_drought_tolerance'),
    ind_cold_tolerance = sqlc.narg('ind_cold_tolerance'),
    ind_spittlebug_tolerance = sqlc.narg('ind_spittlebug_tolerance'),
    updated_by = COALESCE(sqlc.narg('updated_by'), updated_by),
    updated_at = now()
WHERE cultivar_id = sqlc.arg('cultivar_id')
RETURNING *;

-- name: DeleteCultivarDetails :exec
DELETE FROM cultivar_details WHERE cultivar_id = $1;

-- name: ListCultivarDetailsNeedingTranslationBackfill :many
-- Rows created before migration 00021 only ever had *_pt text (the
-- pre-i18n columns, renamed in place). A row needs backfill on a field when
-- that field's pt source is non-empty and either translated target is still
-- null. A failed backfill leaves the targets null, so re-running this query
-- retries exactly the rows that failed (or were never attempted) last time
-- — this filter is what makes the backfill command idempotent.
SELECT * FROM cultivar_details
WHERE
    (growth_form_pt IS NOT NULL AND growth_form_pt != '' AND (growth_form_en IS NULL OR growth_form_es IS NULL))
    OR
    (usage_pt IS NOT NULL AND usage_pt != '' AND (usage_en IS NULL OR usage_es IS NULL));

-- name: BackfillCultivarDetailsTranslations :exec
-- Translations-only write used by the backfill subcommand, one call per row.
-- COALESCE on every column (named parameters throughout, matching
-- UpdateCultivarDetails) means a row that only needs growth_form backfilled
-- can pass NULL for every usage_* argument and leave those columns alone,
-- and vice versa.
UPDATE cultivar_details
SET
    growth_form_pt = COALESCE(sqlc.narg('growth_form_pt'), growth_form_pt),
    growth_form_en = COALESCE(sqlc.narg('growth_form_en'), growth_form_en),
    growth_form_es = COALESCE(sqlc.narg('growth_form_es'), growth_form_es),
    growth_form_source_lang = COALESCE(sqlc.narg('growth_form_source_lang'), growth_form_source_lang),
    usage_pt = COALESCE(sqlc.narg('usage_pt'), usage_pt),
    usage_en = COALESCE(sqlc.narg('usage_en'), usage_en),
    usage_es = COALESCE(sqlc.narg('usage_es'), usage_es),
    usage_source_lang = COALESCE(sqlc.narg('usage_source_lang'), usage_source_lang)
WHERE id = sqlc.arg('id');
