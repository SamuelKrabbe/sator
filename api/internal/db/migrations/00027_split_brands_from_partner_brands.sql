-- +goose Up
-- +goose StatementBegin
-- The product leaves partner_brands, which keeps only who sells which brand and the
-- code that proves it; that row stays the brand session's subject.
CREATE TABLE brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    logo_image_id UUID NOT NULL REFERENCES images(id),
    logo_plate TEXT NOT NULL DEFAULT 'light' CHECK (logo_plate IN ('light', 'dark')),
    can_sell_brs BOOLEAN NOT NULL DEFAULT false,
    is_default_brs_brand BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT brands_default_brs_must_sell_brs CHECK (NOT is_default_brs_brand OR can_sell_brs)
);

-- Every row was its own product, so the product keeps the row's id and every
-- brand_standards value and session subject stays valid unchanged.
INSERT INTO brands (id, partner_id, name, logo_image_id, logo_plate, can_sell_brs, is_default_brs_brand, created_at, updated_at)
SELECT id, partner_id, name, logo_image_id, logo_plate, can_sell_brs, is_default_brs_brand, created_at, updated_at
FROM partner_brands;

CREATE INDEX idx_brands_partner_id ON brands(partner_id);
CREATE INDEX idx_brands_logo_image_id ON brands(logo_image_id);
CREATE UNIQUE INDEX brands_one_default_brs ON brands (is_default_brs_brand) WHERE is_default_brs_brand;

ALTER TABLE partner_brands ADD COLUMN brand_id UUID;
UPDATE partner_brands SET brand_id = id;
-- NO ACTION, checked at the end of the statement: deleting an owner cascades its own
-- codes first, and only another partner's code still selling the brand refuses it.
ALTER TABLE partner_brands
    ALTER COLUMN brand_id SET NOT NULL,
    ADD CONSTRAINT partner_brands_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id),
    ADD CONSTRAINT partner_brands_partner_brand_unique UNIQUE (partner_id, brand_id);
CREATE INDEX idx_partner_brands_brand_id ON partner_brands(brand_id);

ALTER TABLE brand_standards DROP CONSTRAINT brand_standards_partner_brand_id_fkey;
ALTER TABLE brand_standards RENAME COLUMN partner_brand_id TO brand_id;
ALTER TABLE brand_standards RENAME CONSTRAINT brand_standards_partner_brand_id_name_key TO brand_standards_brand_id_name_key;
ALTER INDEX idx_brand_standards_partner_brand_id RENAME TO idx_brand_standards_brand_id;
ALTER TABLE brand_standards
    ADD CONSTRAINT brand_standards_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE;

DROP INDEX one_default_brs_brand;
DROP INDEX idx_partner_brands_logo_image_id;
ALTER TABLE partner_brands
    DROP CONSTRAINT default_brs_brand_must_sell_brs,
    DROP COLUMN name,
    DROP COLUMN logo_image_id,
    DROP COLUMN logo_plate,
    DROP COLUMN can_sell_brs,
    DROP COLUMN is_default_brs_brand;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
-- Lossless only while codes and brands pair one to one under shared ids; past that
-- there is no right answer to which copy keeps the standards.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM partner_brands WHERE brand_id <> id)
       OR EXISTS (SELECT 1 FROM brands b WHERE NOT EXISTS (SELECT 1 FROM partner_brands pb WHERE pb.id = b.id))
       OR EXISTS (SELECT 1 FROM brands b JOIN partner_brands pb ON pb.id = b.id WHERE b.partner_id <> pb.partner_id) THEN
        RAISE EXCEPTION 'cannot fold brands back into partner_brands: a code sells another row''s brand, a brand has no same-id code, or a brand changed owner';
    END IF;
END $$;

ALTER TABLE partner_brands
    ADD COLUMN name TEXT,
    ADD COLUMN logo_image_id UUID REFERENCES images(id),
    ADD COLUMN logo_plate TEXT NOT NULL DEFAULT 'light' CHECK (logo_plate IN ('light', 'dark')),
    ADD COLUMN can_sell_brs BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN is_default_brs_brand BOOLEAN NOT NULL DEFAULT false;

UPDATE partner_brands pb
SET name = b.name,
    logo_image_id = b.logo_image_id,
    logo_plate = b.logo_plate,
    can_sell_brs = b.can_sell_brs,
    is_default_brs_brand = b.is_default_brs_brand
FROM brands b
WHERE b.id = pb.brand_id;

ALTER TABLE partner_brands
    ALTER COLUMN name SET NOT NULL,
    ALTER COLUMN logo_image_id SET NOT NULL,
    ADD CONSTRAINT default_brs_brand_must_sell_brs CHECK (NOT is_default_brs_brand OR can_sell_brs);
CREATE UNIQUE INDEX one_default_brs_brand ON partner_brands (is_default_brs_brand) WHERE is_default_brs_brand;
CREATE INDEX idx_partner_brands_logo_image_id ON partner_brands(logo_image_id);

ALTER TABLE brand_standards DROP CONSTRAINT brand_standards_brand_id_fkey;
ALTER INDEX idx_brand_standards_brand_id RENAME TO idx_brand_standards_partner_brand_id;
ALTER TABLE brand_standards RENAME CONSTRAINT brand_standards_brand_id_name_key TO brand_standards_partner_brand_id_name_key;
ALTER TABLE brand_standards RENAME COLUMN brand_id TO partner_brand_id;
ALTER TABLE brand_standards
    ADD CONSTRAINT brand_standards_partner_brand_id_fkey FOREIGN KEY (partner_brand_id) REFERENCES partner_brands(id) ON DELETE CASCADE;

DROP INDEX idx_partner_brands_brand_id;
ALTER TABLE partner_brands
    DROP CONSTRAINT partner_brands_partner_brand_unique,
    DROP COLUMN brand_id;
DROP TABLE brands;
-- +goose StatementEnd
