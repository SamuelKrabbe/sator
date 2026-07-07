-- name: CreateRefreshToken :exec
INSERT INTO refresh_tokens (subject_id, subject_type, token_hash, expires_at)
VALUES ($1, $2, $3, $4);

-- name: GetRefreshToken :one
SELECT * FROM refresh_tokens 
WHERE token_hash = $1 AND expires_at > now();

-- name: DeleteRefreshToken :exec
DELETE FROM refresh_tokens 
WHERE token_hash = $1;

-- name: DeleteSubjectRefreshTokens :exec
DELETE FROM refresh_tokens 
WHERE subject_id = $1 AND subject_type = $2;
