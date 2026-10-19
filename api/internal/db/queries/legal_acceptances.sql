-- name: RecordLegalAcceptance :exec
INSERT INTO legal_acceptances (subject_id, subject_type, document_version, document_hash)
VALUES ($1, $2, $3, $4)
ON CONFLICT (subject_id, subject_type, document_version) DO NOTHING;

-- name: GetLegalAcceptance :one
SELECT document_version, document_hash, accepted_at
FROM legal_acceptances
WHERE subject_id = $1 AND subject_type = $2 AND document_version = $3;
