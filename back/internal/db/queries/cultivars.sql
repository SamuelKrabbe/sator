-- name: CreateCultivar :one
INSERT INTO cultivars (name, pms_golden, pms_podium, created_by, updated_by)
VALUES ($1, $2, $3, $4, $5)
RETURNING id, name, pms_golden, pms_podium, created_by, updated_by, created_at, updated_at;

-- name: GetAllCultivars :many
SELECT id, name, pms_golden, pms_podium, created_by, updated_by, created_at, updated_at
FROM cultivars
ORDER BY name ASC;

-- name: GetCultivarByID :one
SELECT id, name, pms_golden, pms_podium, created_by, updated_by, created_at, updated_at
FROM cultivars
WHERE id = $1;

-- name: GetCultivarByName :one
SELECT id, name, pms_golden, pms_podium, created_by, updated_by, created_at, updated_at
FROM cultivars
WHERE name = $1;

-- name: UpdateCultivar :one
UPDATE cultivars
SET
    name       = COALESCE($2, name),
    pms_golden = COALESCE($3, pms_golden),
    pms_podium = COALESCE($4, pms_podium),
    updated_by = COALESCE($5, updated_by),
    updated_at = NOW()
WHERE id = $1
RETURNING id, name, pms_golden, pms_podium, created_by, updated_by, created_at, updated_at;

-- name: DeleteCultivar :exec
DELETE FROM cultivars
WHERE id = $1;

-- name: CountCultivars :one
SELECT COUNT(*) FROM cultivars;

-- name: ListCultivarsPaginated :many
SELECT id, name, pms_golden, pms_podium, created_by, updated_by, created_at, updated_at
FROM cultivars
ORDER BY name ASC
LIMIT $1 OFFSET $2;

-- name: SearchCultivarsByName :many
SELECT id, name, pms_golden, pms_podium, created_by, updated_by, created_at, updated_at
FROM cultivars
WHERE name ILIKE '%' || $1 || '%'
ORDER BY name ASC;
