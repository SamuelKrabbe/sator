-- +goose Up
ALTER TABLE users
ADD COLUMN is_superuser BOOLEAN NOT NULL DEFAULT false,
DROP COLUMN IF EXISTS role;

DROP TABLE IF EXISTS system_config;

-- +goose Down
ALTER TABLE users
DROP COLUMN IF EXISTS is_superuser,
ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user';

CREATE TABLE system_config (
    owner_id UUID NOT NULL REFERENCES users(id),
    owner_notified_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX only_one_system_config ON system_config ((true));
