-- +goose Up
-- +goose StatementBegin
-- Which plate a logo is painted on, per entity rather than per theme: uploaded
-- artwork is fixed ink, and a light wordmark disappears on the white plate every
-- surface used before. NOT NULL with a default so no read site handles a null.
ALTER TABLE partners
    ADD COLUMN logo_plate TEXT NOT NULL DEFAULT 'light'
        CHECK (logo_plate IN ('light', 'dark'));

ALTER TABLE partner_brands
    ADD COLUMN logo_plate TEXT NOT NULL DEFAULT 'light'
        CHECK (logo_plate IN ('light', 'dark'));
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE partners
    DROP COLUMN IF EXISTS logo_plate;

ALTER TABLE partner_brands
    DROP COLUMN IF EXISTS logo_plate;
-- +goose StatementEnd
