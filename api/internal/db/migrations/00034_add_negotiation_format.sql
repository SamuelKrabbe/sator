-- +goose Up
-- +goose StatementBegin
-- A summary is the plain-text quote shared or copied instead of a PDF. Existing rows are all PDFs;
-- the default is dropped so every insert names the format.
ALTER TABLE negotiations ADD COLUMN format TEXT NOT NULL DEFAULT 'pdf';
ALTER TABLE negotiations ALTER COLUMN format DROP DEFAULT;

-- 'copied' only exists for a summary and 'downloaded' only for a PDF, so the pair is checked together.
ALTER TABLE negotiations DROP CONSTRAINT negotiations_delivery_check;
ALTER TABLE negotiations ADD CONSTRAINT negotiations_format_delivery_check CHECK (
    (format = 'pdf' AND delivery IN ('shared', 'downloaded'))
    OR (format = 'summary' AND delivery IN ('shared', 'copied'))
);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
-- The old schema has no summaries, and their 'copied' deliveries would break its check.
DELETE FROM negotiations WHERE format <> 'pdf';
ALTER TABLE negotiations DROP CONSTRAINT negotiations_format_delivery_check;
ALTER TABLE negotiations ADD CONSTRAINT negotiations_delivery_check CHECK (delivery IN ('shared', 'downloaded'));
ALTER TABLE negotiations DROP COLUMN format;
-- +goose StatementEnd
