-- name: CreateSystemConfig :exec
INSERT INTO system_config (owner_id)
VALUES ($1);

-- name: GetSystemOwnerID :one
SELECT owner_id
FROM system_config
LIMIT 1;

-- name: TransferSystemOwnership :one
UPDATE system_config
SET owner_id = $1
WHERE EXISTS (
    SELECT 1 FROM users WHERE id = $1
)
RETURNING owner_id;
