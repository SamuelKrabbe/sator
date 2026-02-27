-- +goose Up
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'user';

-- +goose Down
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'admin';
