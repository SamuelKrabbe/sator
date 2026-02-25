-- +goose Up
-- +goose StatementBegin

CREATE TYPE growth_cycle_enum AS ENUM ('Perene', 'Anual');

CREATE TABLE cultivar_details (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    cultivar_id uuid NOT NULL
    REFERENCES cultivars(id)
    ON DELETE CASCADE,

    growth_form text,
    height_cm numrange,
    usage text,
    rainfall_min_mm integer,

    dry_matter_protein_percent numrange,
    sowing_depth_cm numrange,
    growth_cycle growth_cycle_enum,
    forage_production_ton_ms_ha_year numrange,

    ind_soil_fertility integer CHECK (ind_soil_fertility BETWEEN 0 AND 20),
    ind_digestibility integer CHECK (ind_digestibility BETWEEN 0 AND 20),
    ind_palatability integer CHECK (ind_palatability BETWEEN 0 AND 20),
    ind_drought_tolerance integer CHECK (ind_drought_tolerance BETWEEN 0 AND 20),
    ind_cold_tolerance integer CHECK (ind_cold_tolerance BETWEEN 0 AND 20),
    ind_spittlebug_tolerance integer CHECK (ind_spittlebug_tolerance BETWEEN 0 AND 20),

    created_by uuid NOT NULL REFERENCES users(id),
    updated_by uuid NOT NULL REFERENCES users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    UNIQUE (cultivar_id)
);

CREATE INDEX idx_details_height
ON cultivar_details USING GIST (height_cm);

CREATE INDEX idx_details_protein
ON cultivar_details USING GIST (dry_matter_protein_percent);

CREATE INDEX idx_details_sowing_depth
ON cultivar_details USING GIST (sowing_depth_cm);

CREATE INDEX idx_details_forage_prod
ON cultivar_details USING GIST (forage_production_ton_ms_ha_year);

-- +goose StatementEnd


-- +goose Down
-- +goose StatementBegin

DROP INDEX IF EXISTS idx_details_height;
DROP INDEX IF EXISTS idx_details_protein;
DROP INDEX IF EXISTS idx_details_sowing_depth;
DROP INDEX IF EXISTS idx_details_forage_prod;

DROP TABLE IF EXISTS cultivar_details;

DROP TYPE IF EXISTS growth_cycle_enum;

-- +goose StatementEnd
