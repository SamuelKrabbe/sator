-- +goose Up
ALTER TABLE system_config
ADD COLUMN owner_notified_at TIMESTAMPTZ;

-- +goose Down
ALTER TABLE system_config
DROP COLUMN IF EXISTS owner_notified_at;
