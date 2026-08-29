-- +goose Up
-- +goose StatementBegin
ALTER TABLE cultivars ADD COLUMN species TEXT;
CREATE INDEX idx_cultivars_species ON cultivars(species);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS idx_cultivars_species;
ALTER TABLE cultivars DROP COLUMN species;
-- +goose StatementEnd
