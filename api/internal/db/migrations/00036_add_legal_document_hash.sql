-- +goose Up
-- +goose StatementBegin
-- The version names the text; the hash proves which text it was, so an edit that forgot the
-- version bump still shows. Rows from before this column have no proof beyond the version.
ALTER TABLE legal_acceptances ADD COLUMN document_hash TEXT
    CONSTRAINT legal_acceptances_document_hash_check CHECK (document_hash ~ '^[0-9a-f]{64}$');
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE legal_acceptances DROP COLUMN document_hash;
-- +goose StatementEnd
