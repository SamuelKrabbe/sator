-- name: CreateSystemConfig :exec
INSERT INTO system_config (owner_id)
VALUES ($1);

-- name: GetOwnerID :one
SELECT owner_id
FROM system_config
LIMIT 1;

-- name: TransferOwnership :one
UPDATE system_config
SET owner_id = $1
WHERE EXISTS (
    SELECT 1 FROM users WHERE id = $1 AND deleted_at IS NULL
)
RETURNING owner_id;
