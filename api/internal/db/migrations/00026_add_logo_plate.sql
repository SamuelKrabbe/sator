-- +goose Up
-- +goose StatementBegin
-- Em que placa o logo é pintado, por entidade e não por tema: a arte enviada tem tinta fixa, e
-- um logotipo claro some na placa branca de antes. NOT NULL com default para nenhuma leitura tratar nulo.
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
