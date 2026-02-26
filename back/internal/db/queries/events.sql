-- name: CreateEvent :one
INSERT INTO events (type, entity, entity_id, payload, created_by)
VALUES ($1, $2, $3, $4, $5)
RETURNING id, type, entity, entity_id, payload, created_by, created_at;

-- name: GetLatestEvents :many
SELECT id, type, entity, entity_id, payload, created_by, created_at
FROM events
ORDER BY id DESC
LIMIT $1;

-- name: GetEventsSinceID :many
SELECT id, type, entity, entity_id, payload, created_by, created_at
FROM events
WHERE id > $1
ORDER BY id ASC;

-- name: GetLatestEventsByEntity :many
SELECT id, type, entity, entity_id, payload, created_by, created_at
FROM events
WHERE entity = $1 AND entity_id = $2
ORDER BY id DESC
LIMIT $3;

-- name: GetEventsByEntitySinceID :many
SELECT id, type, entity, entity_id, payload, created_by, created_at
FROM events
WHERE entity = $1 AND entity_id = $2 AND id > $3
ORDER BY id ASC;
