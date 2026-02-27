-- +goose Up
ALTER TABLE users 
ADD COLUMN invite_token UUID,
ADD COLUMN invite_token_expires_at TIMESTAMPTZ;

-- +goose Down
ALTER TABLE users
DROP COLUMN IF EXISTS invite_token,
DROP COLUMN IF EXISTS invite_token_expires_at;
