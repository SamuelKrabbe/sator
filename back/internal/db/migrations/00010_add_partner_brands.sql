-- +goose Up
-- +goose StatementBegin
CREATE TABLE partner_brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    logo_url TEXT NOT NULL,
    name TEXT NOT NULL,
    code VARCHAR(4) NOT NULL UNIQUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Ensures the code is exactly 4 digits (0-9)
    CHECK (code ~ '^[0-9]{4}$')
);

-- Index the foreign key for fast lookups when fetching a partner's brands
CREATE INDEX idx_partner_brands_partner_id ON partner_brands(partner_id);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS idx_partner_brands_partner_id;
DROP TABLE IF EXISTS partner_brands;
-- +goose StatementEnd
