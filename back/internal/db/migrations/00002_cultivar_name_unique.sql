-- +goose Up
ALTER TABLE cultivars
ADD CONSTRAINT cultivars_name_key UNIQUE (name);

-- +goose Down
ALTER TABLE cultivars
DROP CONSTRAINT IF EXISTS cultivars_name_key;
