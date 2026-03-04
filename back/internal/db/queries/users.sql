-- name: CreateUser :one
INSERT INTO users (name, email, password_hash, avatar_url, invite_token, invite_token_expires_at)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: RestoreInvitedUser :one
UPDATE users
SET
    deleted_at              = NULL,
    password_hash           = $2,
    invite_token            = $3,
    invite_token_expires_at = $4,
    updated_at              = NOW()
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
WHERE id = $1
  AND deleted_at IS NULL;

-- name: GetUserByEmail :one
SELECT *
FROM users
WHERE email = $1
  AND deleted_at IS NULL;

-- name: GetUserByEmailForAuth :one
SELECT id, password_hash
FROM users
WHERE email = $1
  AND deleted_at IS NULL;

-- name: GetUserByEmailIncludeDeleted :one
SELECT *
FROM users
WHERE email = $1;

-- name: UpdateUser :one
UPDATE users
SET
    name          = COALESCE($2, name),
    email         = COALESCE($3, email),
    password_hash = COALESCE($4, password_hash),
    avatar_url    = COALESCE($5, avatar_url),
    updated_at    = NOW()
WHERE id = $1
  AND deleted_at IS NULL
RETURNING *;

-- name: CountUsers :one
SELECT COUNT(*)
FROM users
WHERE deleted_at IS NULL;

-- name: AcceptInvite :one
UPDATE users
SET
    password_hash           = $2,
    invite_token            = NULL,
    invite_token_expires_at = NULL,
    updated_at              = NOW()
WHERE id = $1
  AND deleted_at IS NULL
RETURNING id;

-- name: SoftDeleteUser :exec
UPDATE users
SET
    name                    = @fake_name,
    email                   = 'usuario_deletado+' || @id::text || '@email.com',
    password_hash           = @fake_password_hash,
    avatar_url              = 'https://placehold.co/200x200.png?text=Usuário+Deletado',
    invite_token            = NULL,
    invite_token_expires_at = NULL,
    updated_at              = NOW(),
    deleted_at              = NOW()
WHERE id = @id
  AND deleted_at IS NULL;
