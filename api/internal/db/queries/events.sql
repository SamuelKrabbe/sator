-- name: CreateEvent :one
INSERT INTO events (type, entity, created_by)
VALUES ($1, $2, $3)
RETURNING id, type, entity, created_by, created_at;

-- name: ListLatestEvents :many
SELECT id, type, entity, created_by, created_at
FROM events
ORDER BY id DESC
LIMIT $1;

-- name: ListLatestEventPerEntitySinceID :many
SELECT DISTINCT ON (entity) id, type, entity, created_by, created_at
FROM events
WHERE id > $1
ORDER BY entity, id DESC;

-- name: ListLatestEventsByEntity :many
SELECT id, type, entity, created_by, created_at
FROM events
WHERE entity = $1
ORDER BY id DESC
LIMIT $2;

-- name: ListEventsByEntitySinceID :many
SELECT id, type, entity, created_by, created_at
FROM events
WHERE entity = $1 AND id > $2
ORDER BY id ASC;
