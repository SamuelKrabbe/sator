-- +goose Up
ALTER TABLE users
ADD COLUMN reset_token UUID,
ADD COLUMN reset_token_expires_at TIMESTAMPTZ;

-- +goose Down
ALTER TABLE users
DROP COLUMN IF EXISTS reset_token,
DROP COLUMN IF EXISTS reset_token_expires_at;
