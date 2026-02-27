-- +goose Up
-- +goose StatementBegin
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_events_entity       ON events (entity, entity_id);
CREATE INDEX idx_details_cultivar_id ON cultivar_details (cultivar_id);
CREATE INDEX idx_cultivars_name_trgm ON cultivars USING GIN (name gin_trgm_ops);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS idx_cultivars_name_trgm;
DROP INDEX IF EXISTS idx_details_cultivar_id;
DROP INDEX IF EXISTS idx_events_entity;
-- +goose StatementEnd
