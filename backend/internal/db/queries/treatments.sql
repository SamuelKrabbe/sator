-- name: ListTreatments :many
SELECT * FROM treatments ORDER BY name;

-- name: CreateTreatment :exec
INSERT INTO treatments (id, name, weight_factor)
VALUES ($1, $2, $3);
