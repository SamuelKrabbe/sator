-- +goose Up
CREATE TABLE partners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    logo_url TEXT NOT NULL,
    website_url TEXT,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    metadata JSONB,
    CHECK (slug ~ '^[a-z0-9-]+$')
);
-- Unique constraint for slug
CREATE UNIQUE INDEX partners_slug_unique
  ON partners(slug);
-- Lookup index for fast queries by slug
CREATE INDEX idx_partners_slug
  ON partners(slug);
-- Partial index for soft deletes
CREATE INDEX idx_partners_not_deleted
  ON partners(deleted_at)
  WHERE deleted_at IS NULL;

-- +goose Down
DROP TABLE partners;
