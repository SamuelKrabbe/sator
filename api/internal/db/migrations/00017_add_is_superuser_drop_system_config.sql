-- +goose Up
ALTER TABLE users
ADD COLUMN is_superuser BOOLEAN NOT NULL DEFAULT false,
DROP COLUMN IF EXISTS role;

UPDATE users u
SET is_superuser = true
FROM system_config sc
WHERE sc.owner_id = u.id;

DROP TABLE IF EXISTS system_config;

-- +goose Down
CREATE TABLE system_config (
    owner_id UUID NOT NULL REFERENCES users(id),
    owner_notified_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX only_one_system_config ON system_config ((true));

INSERT INTO system_config (owner_id)
SELECT id FROM users WHERE is_superuser ORDER BY created_at ASC LIMIT 1;

ALTER TABLE users
DROP COLUMN IF EXISTS is_superuser,
ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user';
