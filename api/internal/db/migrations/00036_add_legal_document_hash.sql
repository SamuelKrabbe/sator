-- +goose Up
-- +goose StatementBegin
-- A versão nomeia o texto; o hash prova qual texto era, então uma edição sem bump de versão
-- ainda aparece. Linhas anteriores a esta coluna não têm prova além da versão.
ALTER TABLE legal_acceptances ADD COLUMN document_hash TEXT
    CONSTRAINT legal_acceptances_document_hash_check CHECK (document_hash ~ '^[0-9a-f]{64}$');
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE legal_acceptances DROP COLUMN document_hash;
-- +goose StatementEnd
