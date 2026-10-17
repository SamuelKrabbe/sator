-- name: CreateRefreshToken :exec
-- Prunes the subject's expired rows on the way: nothing else removes a token
-- whose device never came back.
WITH pruned AS (
    DELETE FROM refresh_tokens
    WHERE subject_id = $1 AND subject_type = $2 AND expires_at <= now()
)
INSERT INTO refresh_tokens (subject_id, subject_type, token_hash, expires_at)
VALUES ($1, $2, $3, $4);

-- name: GetRefreshTokenByHash :one
SELECT * FROM refresh_tokens 
WHERE token_hash = $1 AND expires_at > now();

-- name: DeleteRefreshTokenByHash :exec
DELETE FROM refresh_tokens 
WHERE token_hash = $1;

-- name: DeleteRefreshTokensBySubject :exec
DELETE FROM refresh_tokens
WHERE subject_id = $1 AND subject_type = $2;

-- name: CountActivePartnerBrandSessions :one
SELECT COUNT(*) FROM refresh_tokens
WHERE subject_id = $1 AND subject_type = 'partner_brand' AND expires_at > now();
