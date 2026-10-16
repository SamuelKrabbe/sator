-- +goose Up
-- +goose StatementBegin
-- The footer's credits. A partner credit stores only partner_id and reads the rest live
-- from the partner; an own credit stores its own name, logo and plate. Nothing is seeded:
-- a migration cannot upload a logo, and an empty table means the bundled defaults.
CREATE TABLE credits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    position INTEGER NOT NULL,
    partner_id UUID,
    name TEXT,
    logo_image_id UUID,
    logo_plate TEXT,
    website_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT credits_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE RESTRICT,
    CONSTRAINT credits_logo_image_id_fkey FOREIGN KEY (logo_image_id) REFERENCES images(id),
    CONSTRAINT credits_logo_plate_check CHECK (logo_plate IN ('light', 'dark')),
    CONSTRAINT credits_partner_id_key UNIQUE (partner_id),
    -- Deferred so a reorder can rewrite every position inside one transaction.
    CONSTRAINT credits_position_key UNIQUE (position) DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT credits_shape_check CHECK (
        (partner_id IS NOT NULL
            AND name IS NULL AND logo_image_id IS NULL AND logo_plate IS NULL AND website_url IS NULL)
        OR
        (partner_id IS NULL
            AND name IS NOT NULL AND logo_image_id IS NOT NULL AND logo_plate IS NOT NULL)
    )
);

CREATE INDEX idx_credits_logo_image_id ON credits(logo_image_id);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS idx_credits_logo_image_id;
DROP TABLE IF EXISTS credits;
-- +goose StatementEnd
