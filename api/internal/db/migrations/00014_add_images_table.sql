-- +goose Up
-- +goose StatementBegin
CREATE TABLE images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    storage_key TEXT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,

    width INTEGER NOT NULL CHECK (width > 0),
    height INTEGER NOT NULL CHECK (height > 0),

    hash CHAR(64) NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX images_hash_unique
    ON images(hash);

ALTER TABLE users
    DROP COLUMN avatar_url,
    ADD COLUMN avatar_image_id UUID REFERENCES images(id);

ALTER TABLE partners
    DROP COLUMN logo_url,
    ADD COLUMN logo_image_id UUID NOT NULL REFERENCES images(id);

ALTER TABLE partner_brands
    DROP COLUMN logo_url,
    ADD COLUMN logo_image_id UUID NOT NULL REFERENCES images(id);

CREATE INDEX idx_users_avatar_image_id
    ON users(avatar_image_id);

CREATE INDEX idx_partners_logo_image_id
    ON partners(logo_image_id);

CREATE INDEX idx_partner_brands_logo_image_id
    ON partner_brands(logo_image_id);

-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin

DROP INDEX IF EXISTS idx_partner_brands_logo_image_id;
DROP INDEX IF EXISTS idx_partners_logo_image_id;
DROP INDEX IF EXISTS idx_users_avatar_image_id;

ALTER TABLE partner_brands
    DROP COLUMN logo_image_id,
    ADD COLUMN logo_url TEXT NOT NULL;

ALTER TABLE partners
    DROP COLUMN logo_image_id,
    ADD COLUMN logo_url TEXT NOT NULL;

ALTER TABLE users
    DROP COLUMN avatar_image_id,
    ADD COLUMN avatar_url TEXT;

DROP INDEX IF EXISTS images_hash_unique;
DROP TABLE IF EXISTS images;

-- +goose StatementEnd
