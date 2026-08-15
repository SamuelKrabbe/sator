-- +goose Up
-- +goose StatementBegin
ALTER TABLE cultivar_details
    RENAME COLUMN growth_form TO growth_form_pt;

ALTER TABLE cultivar_details
    RENAME COLUMN usage TO usage_pt;

ALTER TABLE cultivar_details
    ADD COLUMN growth_form_en text,
    ADD COLUMN growth_form_es text,
    ADD COLUMN growth_form_source_lang text NOT NULL DEFAULT 'pt',
    ADD COLUMN usage_en text,
    ADD COLUMN usage_es text,
    ADD COLUMN usage_source_lang text NOT NULL DEFAULT 'pt',
    ADD CONSTRAINT growth_form_source_lang_valid
        CHECK (growth_form_source_lang IN ('pt', 'en', 'es')),
    ADD CONSTRAINT usage_source_lang_valid
        CHECK (usage_source_lang IN ('pt', 'en', 'es'));
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE cultivar_details
    DROP CONSTRAINT growth_form_source_lang_valid,
    DROP CONSTRAINT usage_source_lang_valid,
    DROP COLUMN growth_form_en,
    DROP COLUMN growth_form_es,
    DROP COLUMN growth_form_source_lang,
    DROP COLUMN usage_en,
    DROP COLUMN usage_es,
    DROP COLUMN usage_source_lang;

ALTER TABLE cultivar_details
    RENAME COLUMN growth_form_pt TO growth_form;

ALTER TABLE cultivar_details
    RENAME COLUMN usage_pt TO usage;
-- +goose StatementEnd
