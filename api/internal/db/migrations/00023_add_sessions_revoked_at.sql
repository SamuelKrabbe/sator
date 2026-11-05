-- +goose Up
-- +goose StatementBegin
-- Truncado ao segundo na escrita: o iat de um JWT tem precisão de segundo, então um
-- carimbo com fração mataria um token emitido logo após o revoke.
ALTER TABLE partner_brands
    ADD COLUMN sessions_revoked_at TIMESTAMPTZ;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE partner_brands
    DROP COLUMN IF EXISTS sessions_revoked_at;
-- +goose StatementEnd
