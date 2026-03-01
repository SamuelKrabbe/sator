-- +goose Up
-- +goose StatementBegin
ALTER TABLE users DROP COLUMN IF EXISTS role;
ALTER TABLE users ADD COLUMN avatar_url TEXT;
CREATE TABLE system_config (
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX only_one_system_config ON system_config ((true));
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS only_one_system_config;
DROP TABLE IF EXISTS system_config;
ALTER TABLE users DROP COLUMN IF EXISTS avatar_url;
ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user';
-- +goose StatementEnd
