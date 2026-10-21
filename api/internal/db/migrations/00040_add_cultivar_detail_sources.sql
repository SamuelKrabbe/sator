-- +goose Up
-- +goose StatementBegin

-- One cultivar cites several references in precedence order, so the single source
-- becomes a list of one. The four columns stay for a rollback to an older image,
-- which reads them; a later cleanup migration drops them.
ALTER TABLE cultivar_details
    ADD COLUMN sources jsonb NOT NULL DEFAULT '[]',
    ADD CONSTRAINT sources_is_array CHECK (jsonb_typeof(sources) = 'array');

UPDATE cultivar_details
SET sources = jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
    'type', COALESCE(source, 'other'),
    'title', source_title,
    'url', source_url,
    'checked_on', to_char(source_checked_on, 'YYYY-MM-DD')
)))
WHERE source IS NOT NULL OR source_title IS NOT NULL
    OR source_url IS NOT NULL OR source_checked_on IS NOT NULL;

-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin

UPDATE cultivar_details
SET source = sources->0->>'type',
    source_title = sources->0->>'title',
    source_url = sources->0->>'url',
    source_checked_on = (sources->0->>'checked_on')::date;

ALTER TABLE cultivar_details DROP COLUMN sources;

-- +goose StatementEnd
