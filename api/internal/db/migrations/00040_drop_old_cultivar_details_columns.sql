-- +goose Up
-- +goose StatementBegin

-- 00039 kept these so a rollback to an older image still read them. Their values
-- live whole in cultivar_details_archive, which stays. The GiST indexes and the
-- column CHECKs go with the columns.
ALTER TABLE cultivar_details
    DROP COLUMN growth_form_pt,
    DROP COLUMN growth_form_en,
    DROP COLUMN growth_form_es,
    DROP COLUMN growth_form_source_lang,
    DROP COLUMN usage_pt,
    DROP COLUMN usage_en,
    DROP COLUMN usage_es,
    DROP COLUMN usage_source_lang,
    DROP COLUMN height_cm,
    DROP COLUMN rainfall_min_mm,
    DROP COLUMN dry_matter_protein_percent,
    DROP COLUMN forage_production_ton_ms_ha_year,
    DROP COLUMN ind_soil_fertility,
    DROP COLUMN ind_digestibility,
    DROP COLUMN ind_palatability,
    DROP COLUMN ind_drought_tolerance,
    DROP COLUMN ind_cold_tolerance,
    DROP COLUMN ind_spittlebug_tolerance;

-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin

-- Structure only: the old values are in cultivar_details_archive, not restored. The
-- source_lang pair keeps NOT NULL DEFAULT 'pt' because the older image scans it
-- into a plain string.
ALTER TABLE cultivar_details
    ADD COLUMN growth_form_pt text,
    ADD COLUMN growth_form_en text,
    ADD COLUMN growth_form_es text,
    ADD COLUMN growth_form_source_lang text NOT NULL DEFAULT 'pt',
    ADD COLUMN usage_pt text,
    ADD COLUMN usage_en text,
    ADD COLUMN usage_es text,
    ADD COLUMN usage_source_lang text NOT NULL DEFAULT 'pt',
    ADD COLUMN height_cm numrange,
    ADD COLUMN rainfall_min_mm integer,
    ADD COLUMN dry_matter_protein_percent numrange,
    ADD COLUMN forage_production_ton_ms_ha_year numrange,
    ADD COLUMN ind_soil_fertility integer,
    ADD COLUMN ind_digestibility integer,
    ADD COLUMN ind_palatability integer,
    ADD COLUMN ind_drought_tolerance integer,
    ADD COLUMN ind_cold_tolerance integer,
    ADD COLUMN ind_spittlebug_tolerance integer,
    ADD CONSTRAINT growth_form_source_lang_valid
        CHECK (growth_form_source_lang IN ('pt', 'en', 'es')),
    ADD CONSTRAINT usage_source_lang_valid
        CHECK (usage_source_lang IN ('pt', 'en', 'es')),
    ADD CONSTRAINT cultivar_details_ind_soil_fertility_check CHECK (ind_soil_fertility BETWEEN 0 AND 20),
    ADD CONSTRAINT cultivar_details_ind_digestibility_check CHECK (ind_digestibility BETWEEN 0 AND 20),
    ADD CONSTRAINT cultivar_details_ind_palatability_check CHECK (ind_palatability BETWEEN 0 AND 20),
    ADD CONSTRAINT cultivar_details_ind_drought_tolerance_check CHECK (ind_drought_tolerance BETWEEN 0 AND 20),
    ADD CONSTRAINT cultivar_details_ind_cold_tolerance_check CHECK (ind_cold_tolerance BETWEEN 0 AND 20),
    ADD CONSTRAINT cultivar_details_ind_spittlebug_tolerance_check CHECK (ind_spittlebug_tolerance BETWEEN 0 AND 20);

CREATE INDEX idx_details_height
ON cultivar_details USING GIST (height_cm);

CREATE INDEX idx_details_protein
ON cultivar_details USING GIST (dry_matter_protein_percent);

CREATE INDEX idx_details_forage_prod
ON cultivar_details USING GIST (forage_production_ton_ms_ha_year);

-- +goose StatementEnd
