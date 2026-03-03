-- name: CreateUser :one
INSERT INTO users ( name, email, password_hash, avatar_url, invite_token, invite_token_expires_at)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: RestoreInvitedUser :one
UPDATE users
SET
    deleted_at               = NULL,
    password_hash            = $2,
    invite_token             = $3,
    invite_token_expires_at  = $4,
    updated_at               = NOW()
WHERE email = $1
RETURNING *;

-- name: GetUserByInviteToken :one
SELECT *
FROM users
WHERE invite_token = $1
  AND invite_token_expires_at > NOW()
  AND deleted_at IS NULL;

-- name: GetAllUsers :many
SELECT *
FROM users
WHERE deleted_at IS NULL
ORDER BY created_at ASC;

-- name: GetAllUsersIncludeDeleted :many
SELECT *
FROM users
ORDER BY created_at ASC;

-- name: GetUserByID :one
SELECT *
FROM users
WHERE id = $1 AND deleted_at IS NULL;

-- name: GetUserByEmail :one
SELECT *
FROM users
WHERE email = $1 AND deleted_at IS NULL;

-- name: GetUserByEmailForAuth :one
SELECT id, password_hash
FROM users
WHERE email = $1 AND deleted_at IS NULL;

-- name: GetUserByEmailIncludeDeleted :one
SELECT *
FROM users
WHERE email = $1;

-- name: UpdateUser :one
UPDATE users
SET
    name          = COALESCE(@name, name),
    email         = COALESCE(@email, email),
    password_hash = COALESCE(@password_hash, password_hash),
    avatar_url    = COALESCE(@avatar_url, avatar_url),
    updated_at    = NOW()
WHERE id = @id
  AND deleted_at IS NULL
RETURNING *;

-- name: CountUsers :one
SELECT COUNT(*) FROM users WHERE deleted_at IS NULL;

-- name: AcceptInvite :exec
UPDATE users
SET
    password_hash           = $2,
    invite_token            = NULL,
    invite_token_expires_at = NULL,
    updated_at              = NOW()
WHERE id = $1
  AND deleted_at IS NULL;

-- name: SoftDeleteUser :exec
UPDATE users
SET
    name = $2,
    email = $3,
    password_hash = $4,
    avatar_url = NULL,
    invite_token = NULL,
    invite_token_expires_at = NULL,
    updated_at = NOW(),
    deleted_at = NOW()
WHERE id = $1;

-- name: HardDeleteUser :exec
DELETE FROM users
WHERE id = $1;
