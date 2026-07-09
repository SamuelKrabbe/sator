-- +goose Up
-- +goose StatementBegin
ALTER TABLE cultivar_details
DROP CONSTRAINT IF EXISTS cultivar_details_created_by_fkey;

ALTER TABLE cultivar_details
DROP CONSTRAINT IF EXISTS cultivar_details_updated_by_fkey;

ALTER TABLE cultivars
DROP CONSTRAINT IF EXISTS cultivars_created_by_fkey;

ALTER TABLE cultivars
DROP CONSTRAINT IF EXISTS cultivars_updated_by_fkey;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE cultivars
ADD CONSTRAINT cultivars_created_by_fkey
FOREIGN KEY (created_by) REFERENCES users(id);

ALTER TABLE cultivars
ADD CONSTRAINT cultivars_updated_by_fkey
FOREIGN KEY (updated_by) REFERENCES users(id);

ALTER TABLE cultivar_details
ADD CONSTRAINT cultivar_details_created_by_fkey
FOREIGN KEY (created_by) REFERENCES users(id);

ALTER TABLE cultivar_details
ADD CONSTRAINT cultivar_details_updated_by_fkey
FOREIGN KEY (updated_by) REFERENCES users(id);
-- +goose StatementEnd
