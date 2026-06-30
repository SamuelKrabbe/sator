-- name: CreateEvent :one
INSERT INTO events (type, entity, created_by)
VALUES ($1, $2, $3)
RETURNING id, type, entity, created_by, created_at;

-- name: GetLatestEvents :many
SELECT id, type, entity, created_by, created_at
FROM events
ORDER BY id DESC
LIMIT $1;

-- name: GetEventsSinceID :many
SELECT id, type, entity, created_by, created_at
FROM events
WHERE id > $1
ORDER BY id ASC;

-- name: GetLatestEventsByEntity :many
SELECT id, type, entity, created_by, created_at
FROM events
WHERE entity = $1
ORDER BY id DESC
LIMIT $2;

-- name: GetEventsByEntitySinceID :many
SELECT id, type, entity, created_by, created_at
FROM events
WHERE entity = $1 AND id > $2
ORDER BY id ASC;
