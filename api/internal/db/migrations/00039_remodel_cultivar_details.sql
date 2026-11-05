-- +goose Up
-- +goose StatementBegin

-- Os valores antigos não têm origem publicada, então ficam inteiros aqui e nunca são
-- convertidos para a escala nova; o staff os redigita a partir do Pasto Certo.
CREATE TABLE cultivar_details_archive (
    id uuid PRIMARY KEY,
    cultivar_id uuid NOT NULL,
    record jsonb NOT NULL,
    archived_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO cultivar_details_archive (id, cultivar_id, record)
SELECT d.id, d.cultivar_id, to_jsonb(d) FROM cultivar_details d;

-- As colunas antigas ficam até uma versão futura apagá-las: a API migra no boot, então
-- um rollback para uma imagem anterior leria colunas apagadas.
ALTER TABLE cultivar_details
    ADD COLUMN uses text[] NOT NULL DEFAULT '{}',
    ADD COLUMN propagation text,
    ADD COLUMN fertility_requirement smallint,
    ADD COLUMN drought_tolerance smallint,
    ADD COLUMN waterlogging_tolerance smallint,
    ADD COLUMN cold_tolerance smallint,
    ADD COLUMN spittlebug_resistance smallint,
    ADD COLUMN dm_yield_t_ha_year numrange,
    ADD COLUMN crude_protein_pct numrange,
    ADD COLUMN stocking_rate_ua_ha numrange,
    ADD COLUMN daily_gain_g numrange,
    ADD COLUMN ground_cover_speed smallint,
    ADD COLUMN desiccation_ease smallint,
    ADD COLUMN shade_tolerance smallint,
    ADD COLUMN intercropping_ease smallint,
    ADD COLUMN seeding_rate_kg_spv_ha numrange,
    ADD COLUMN target_plants_m2 numrange,
    ADD COLUMN source text,
    ADD COLUMN source_title text,
    ADD COLUMN source_url text,
    ADD COLUMN source_checked_on date,
    ADD CONSTRAINT uses_valid
        CHECK (uses <@ ARRAY['pastejo', 'cobertura_solo', 'integracao', 'feno', 'silagem']),
    ADD CONSTRAINT propagation_valid CHECK (propagation IN ('seed', 'seedlings')),
    ADD CONSTRAINT source_valid CHECK (source IN ('embrapa', 'unipasto', 'other')),
    ADD CONSTRAINT fertility_requirement_o5 CHECK (fertility_requirement BETWEEN 1 AND 5),
    ADD CONSTRAINT drought_tolerance_o5 CHECK (drought_tolerance BETWEEN 1 AND 5),
    ADD CONSTRAINT waterlogging_tolerance_o5 CHECK (waterlogging_tolerance BETWEEN 1 AND 5),
    ADD CONSTRAINT cold_tolerance_o5 CHECK (cold_tolerance BETWEEN 1 AND 5),
    ADD CONSTRAINT spittlebug_resistance_o5 CHECK (spittlebug_resistance BETWEEN 1 AND 5),
    ADD CONSTRAINT ground_cover_speed_o5 CHECK (ground_cover_speed BETWEEN 1 AND 5),
    ADD CONSTRAINT desiccation_ease_o5 CHECK (desiccation_ease BETWEEN 1 AND 5),
    ADD CONSTRAINT shade_tolerance_o5 CHECK (shade_tolerance BETWEEN 1 AND 5),
    ADD CONSTRAINT intercropping_ease_o5 CHECK (intercropping_ease BETWEEN 1 AND 5);

-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin

ALTER TABLE cultivar_details
    DROP COLUMN uses,
    DROP COLUMN propagation,
    DROP COLUMN fertility_requirement,
    DROP COLUMN drought_tolerance,
    DROP COLUMN waterlogging_tolerance,
    DROP COLUMN cold_tolerance,
    DROP COLUMN spittlebug_resistance,
    DROP COLUMN dm_yield_t_ha_year,
    DROP COLUMN crude_protein_pct,
    DROP COLUMN stocking_rate_ua_ha,
    DROP COLUMN daily_gain_g,
    DROP COLUMN ground_cover_speed,
    DROP COLUMN desiccation_ease,
    DROP COLUMN shade_tolerance,
    DROP COLUMN intercropping_ease,
    DROP COLUMN seeding_rate_kg_spv_ha,
    DROP COLUMN target_plants_m2,
    DROP COLUMN source,
    DROP COLUMN source_title,
    DROP COLUMN source_url,
    DROP COLUMN source_checked_on;

DROP TABLE cultivar_details_archive;

-- +goose StatementEnd
