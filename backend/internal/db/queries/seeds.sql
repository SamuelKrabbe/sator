-- name: ListSeeds :many
SELECT * FROM seeds ORDER BY cultivar;

-- name: CreateSeed :exec
INSERT INTO seeds (id, cultivar, base_weight)
VALUES ($1, $2, $3);

