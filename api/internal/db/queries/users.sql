-- name: CreateUser :one
INSERT INTO users (name, email, password_hash, avatar_image_id, invite_token, invite_token_expires_at)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: RestoreInvitedUser :one
UPDATE users
SET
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
  AND invite_token_expires_at > NOW();

-- name: GetAllUsers :many
SELECT *
FROM users
ORDER BY created_at ASC;

-- name: GetUserByID :one
SELECT *
FROM users
WHERE id = $1;

-- name: GetUserByEmail :one
SELECT *
FROM users
WHERE email = $1;

-- name: GetUserByEmailForAuth :one
SELECT id, password_hash
FROM users
WHERE email = $1;

-- name: UpdateUser :one
UPDATE users
SET
    name          = COALESCE($2, name),
    email         = COALESCE($3, email),
    password_hash = COALESCE($4, password_hash),
    avatar_image_id    = COALESCE($5, avatar_image_id),
    updated_at    = NOW()
WHERE id = $1
RETURNING *;

-- name: CountUsers :one
SELECT COUNT(*)
FROM users;

-- name: AcceptInvite :one
UPDATE users
SET
    password_hash           = $2,
    invite_token            = NULL,
    invite_token_expires_at = NULL,
    updated_at              = NOW()
WHERE id = $1
RETURNING id;

-- name: DeleteUser :exec
DELETE FROM users
WHERE id = $1;
