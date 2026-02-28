-- name: RegisterUser :one
INSERT INTO users (name, email, password_hash, role)
VALUES ($1, $2, $3, $4)
RETURNING id, name, email, role, created_at, updated_at;

-- name: CreateUser :one
INSERT INTO users (name, email, password_hash, role, invite_token, invite_token_expires_at)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING id, name, email, role, created_at, updated_at;

-- name: GetUserByInviteToken :one
SELECT id, name, email, role
FROM users
WHERE invite_token = $1
  AND invite_token_expires_at > NOW();

-- name: AcceptInvite :exec
UPDATE users
SET
    password_hash            = $2,
    invite_token             = NULL,
    invite_token_expires_at  = NULL,
    updated_at               = NOW()
WHERE id = $1;

-- name: GetUserByEmailForAuth :one
SELECT id, password_hash, name, email, role, created_at, updated_at
FROM users
WHERE email = $1 AND deleted_at IS NULL;

-- name: SoftDeleteUser :exec
UPDATE users SET deleted_at = NOW() WHERE id = $1;

-- name: GetAllUsers :many
SELECT id, name, email, role, created_at, updated_at
FROM users
WHERE deleted_at IS NULL
ORDER BY created_at ASC;

-- name: GetUserByID :one
SELECT id, name, email, role, created_at, updated_at
FROM users
WHERE id = $1 AND deleted_at IS NULL;

-- name: GetUserByEmail :one
SELECT id, name, email, password_hash, role, created_at, updated_at
FROM users
WHERE email = $1 AND deleted_at IS NULL;

-- name: GetUsersByRole :many
SELECT id, name, email, role, created_at, updated_at
FROM users
WHERE role = $1 AND deleted_at IS NULL
ORDER BY created_at ASC;

-- name: UpdateUser :one
UPDATE users
SET
    name          = CASE WHEN @name::text IS NOT NULL AND @name::text != '' THEN @name::text ELSE name END,
    email         = CASE WHEN @email::text IS NOT NULL AND @email::text != '' THEN @email::text ELSE email END,
    password_hash = CASE WHEN @password_hash::text IS NOT NULL AND @password_hash::text != '' THEN @password_hash::text ELSE password_hash END,
    updated_at    = NOW()
WHERE id = @id::uuid
RETURNING id, name, email, role, created_at, updated_at;

-- name: UpdateUserRole :one
UPDATE users
SET role = $2, updated_at = NOW()
WHERE id = $1
RETURNING id, name, email, role, created_at, updated_at;

-- name: HardDeleteUser :exec
DELETE FROM users
WHERE id = $1;
