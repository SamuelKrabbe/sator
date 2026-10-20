-- name: CreateUser :one
INSERT INTO users (name, email, password_hash, avatar_image_id, invite_token, invite_token_expires_at)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: RestoreInvitedUser :one
UPDATE users
SET
    password_hash           = sqlc.arg(password_hash),
    invite_token            = sqlc.arg(invite_token),
    invite_token_expires_at = sqlc.arg(invite_token_expires_at),
    updated_at              = NOW()
WHERE lower(email) = lower(sqlc.arg(email))
RETURNING *;

-- name: ReissueUserInvite :one
-- Guarded on a live invite so an accepted account can never get a fresh link.
UPDATE users
SET
    invite_token            = $2,
    invite_token_expires_at = $3,
    updated_at              = NOW()
WHERE id = $1 AND invite_token IS NOT NULL
RETURNING *;

-- name: GetUserByInviteToken :one
SELECT * FROM users
WHERE invite_token = $1 AND invite_token_expires_at > NOW();

-- name: SetUserResetToken :exec
UPDATE users
SET reset_token = $2, reset_token_expires_at = $3, updated_at = NOW()
WHERE id = $1;

-- name: GetUserByResetToken :one
SELECT * FROM users
WHERE reset_token = $1 AND reset_token_expires_at > NOW();

-- name: ListUsers :many
SELECT
    u.id, u.name, u.email, u.password_hash, u.avatar_image_id, u.is_superuser, u.invite_token, u.invite_token_expires_at, u.created_at, u.updated_at,
    i.storage_key AS avatar_storage_key,
    i.mime_type   AS avatar_mime_type,
    i.width       AS avatar_width,
    i.height      AS avatar_height,
    i.hash        AS avatar_hash
FROM users u
LEFT JOIN images i ON u.avatar_image_id = i.id
ORDER BY u.created_at ASC;

-- name: GetUserByID :one
SELECT
    u.id, u.name, u.email, u.password_hash, u.avatar_image_id, u.is_superuser, u.invite_token, u.invite_token_expires_at, u.created_at, u.updated_at,
    i.storage_key AS avatar_storage_key,
    i.mime_type   AS avatar_mime_type,
    i.width       AS avatar_width,
    i.height      AS avatar_height,
    i.hash        AS avatar_hash
FROM users u
LEFT JOIN images i ON u.avatar_image_id = i.id
WHERE u.id = $1;

-- name: GetUserByEmail :one
SELECT
    u.id, u.name, u.email, u.password_hash, u.avatar_image_id, u.is_superuser, u.invite_token, u.invite_token_expires_at, u.created_at, u.updated_at,
    i.storage_key AS avatar_storage_key,
    i.mime_type   AS avatar_mime_type,
    i.width       AS avatar_width,
    i.height      AS avatar_height,
    i.hash        AS avatar_hash
FROM users u
LEFT JOIN images i ON u.avatar_image_id = i.id
WHERE lower(u.email) = lower(sqlc.arg(email));

-- name: GetUserByEmailForAuth :one
SELECT id, password_hash FROM users
WHERE lower(email) = lower(sqlc.arg(email));

-- name: EmailTakenByOtherUser :one
SELECT EXISTS (
    SELECT 1 FROM users
    WHERE lower(email) = lower(sqlc.arg(email)) AND id <> sqlc.arg(id)
);

-- name: UpdateUser :one
UPDATE users
SET
    name            = COALESCE($2, name),
    email           = COALESCE($3, email),
    password_hash   = COALESCE($4, password_hash),
    avatar_image_id = CASE WHEN sqlc.arg(remove_avatar)::boolean THEN NULL ELSE COALESCE($5, avatar_image_id) END,
    updated_at      = NOW()
WHERE id = $1
RETURNING *;

-- name: AcceptUserInvite :one
UPDATE users
SET
    password_hash           = $2,
    invite_token            = NULL,
    invite_token_expires_at = NULL,
    updated_at              = NOW()
WHERE id = $1
RETURNING id;

-- name: ResetUserPassword :one
UPDATE users
SET
    password_hash           = $2,
    reset_token              = NULL,
    reset_token_expires_at   = NULL,
    invite_token             = NULL,
    invite_token_expires_at  = NULL,
    updated_at               = NOW()
WHERE id = $1
RETURNING id;

-- name: DeleteUser :exec
DELETE FROM users WHERE id = $1;

-- name: SetUserSuperuser :one
UPDATE users
SET is_superuser = $2, updated_at = NOW()
WHERE id = $1
RETURNING *;

-- name: CountSuperusers :one
SELECT count(*) FROM users WHERE is_superuser = true;

-- name: ListSuperuserIDsForUpdate :many
SELECT id FROM users WHERE is_superuser = true FOR UPDATE;
