-- name: CreatePmsSet :one
INSERT INTO pms_sets (created_by, updated_by)
VALUES ($1, $1)
RETURNING *;

-- name: CopyPmsSetValues :exec
INSERT INTO pms_set_values (pms_set_id, cultivar_id, pms)
SELECT $1, v.cultivar_id, v.pms FROM pms_set_values v WHERE v.pms_set_id = $2;

-- name: CountStandardsByPmsSet :one
SELECT COUNT(*) FROM brand_standards WHERE pms_set_id = $1;

-- name: DeletePmsSet :exec
DELETE FROM pms_sets WHERE id = $1;

-- name: CreateBrandStandard :one
INSERT INTO brand_standards (partner_brand_id, pms_set_id, name, created_by, updated_by)
VALUES ($1, $2, $3, $4, $4)
RETURNING *;

-- name: GetBrandStandardByID :one
SELECT * FROM brand_standards WHERE id = $1;

-- name: ListBrandStandardsByBrand :many
SELECT * FROM brand_standards WHERE partner_brand_id = $1 ORDER BY name ASC;

-- name: ListSharingBrands :many
SELECT pb.id, pb.name
FROM brand_standards bs
JOIN partner_brands pb ON pb.id = bs.partner_brand_id
WHERE bs.pms_set_id = $1 AND bs.id <> $2
ORDER BY pb.name ASC;

-- name: UpdateBrandStandardName :one
UPDATE brand_standards
SET name = $2, updated_by = $3, updated_at = NOW()
WHERE id = $1
RETURNING *;

-- name: UpdateBrandStandardPmsSet :one
UPDATE brand_standards
SET pms_set_id = $2, updated_by = $3, updated_at = NOW()
WHERE id = $1
RETURNING *;

-- name: DeleteBrandStandard :exec
DELETE FROM brand_standards WHERE id = $1;

-- name: ListPmsValuesByStandard :many
SELECT c.id AS cultivar_id, c.name AS cultivar_name, v.pms
FROM cultivars c
LEFT JOIN pms_set_values v
       ON v.cultivar_id = c.id AND v.pms_set_id = $1
ORDER BY c.name ASC;

-- name: UpsertPmsValue :exec
INSERT INTO pms_set_values (pms_set_id, cultivar_id, pms)
VALUES ($1, $2, $3)
ON CONFLICT (pms_set_id, cultivar_id)
DO UPDATE SET pms = EXCLUDED.pms, updated_at = NOW();

-- name: DeletePmsValue :exec
DELETE FROM pms_set_values WHERE pms_set_id = $1 AND cultivar_id = $2;

-- name: ListStandardsWithPmsByBrand :many
SELECT bs.id AS standard_id, bs.name AS standard_name, v.cultivar_id, v.pms
FROM brand_standards bs
LEFT JOIN pms_set_values v ON v.pms_set_id = bs.pms_set_id
WHERE bs.partner_brand_id = $1
ORDER BY bs.name ASC;

-- name: ListAllBrandStandards :many
SELECT bs.id, bs.name, bs.partner_brand_id, pb.name AS brand_name
FROM brand_standards bs
JOIN partner_brands pb ON pb.id = bs.partner_brand_id
ORDER BY pb.name ASC, bs.name ASC;
