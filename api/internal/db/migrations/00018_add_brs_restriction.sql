-- +goose Up
-- +goose StatementBegin
ALTER TABLE cultivars
    ADD COLUMN is_brs BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE partner_brands
    ADD COLUMN can_sell_brs BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN is_default_brs_brand BOOLEAN NOT NULL DEFAULT false,
    ADD CONSTRAINT default_brs_brand_must_sell_brs
        CHECK (NOT is_default_brs_brand OR can_sell_brs);

CREATE UNIQUE INDEX one_default_brs_brand
    ON partner_brands (is_default_brs_brand) WHERE is_default_brs_brand;
-- +goose StatementEnd

-- +goose StatementBegin
UPDATE cultivars SET is_brs = true WHERE name ILIKE 'BRS%';

UPDATE partner_brands SET can_sell_brs = true
WHERE name IN ('Ponto Alto', 'Nova Safra');

UPDATE partner_brands SET is_default_brs_brand = true
WHERE name = 'Ponto Alto'
  AND can_sell_brs
  AND NOT EXISTS (SELECT 1 FROM partner_brands WHERE is_default_brs_brand);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS one_default_brs_brand;

ALTER TABLE partner_brands
    DROP CONSTRAINT IF EXISTS default_brs_brand_must_sell_brs,
    DROP COLUMN can_sell_brs,
    DROP COLUMN is_default_brs_brand;

ALTER TABLE cultivars DROP COLUMN is_brs;
-- +goose StatementEnd
