-- +goose Up
-- +goose StatementBegin
-- Truncated to the second on write: a JWT's iat is second-precision, so a
-- sub-second stamp would kill a token minted right after the revoke.
ALTER TABLE partner_brands
    ADD COLUMN sessions_revoked_at TIMESTAMPTZ;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE partner_brands
    DROP COLUMN IF EXISTS sessions_revoked_at;
-- +goose StatementEnd
