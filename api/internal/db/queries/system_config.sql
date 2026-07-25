-- name: CreateSystemConfig :exec
INSERT INTO system_config (owner_id)
VALUES ($1);

-- name: GetSystemOwnerID :one
SELECT owner_id
FROM system_config
LIMIT 1;

-- name: TransferSystemOwnership :one
UPDATE system_config
SET owner_id = $1, owner_notified_at = NULL
WHERE EXISTS (
    SELECT 1 FROM users WHERE id = $1
)
RETURNING owner_id;

-- name: GetOwnerNotifiedAt :one
SELECT owner_notified_at
FROM system_config
LIMIT 1;

-- name: AcknowledgeOwnership :exec
UPDATE system_config
SET owner_notified_at = now()
WHERE owner_id = $1;
