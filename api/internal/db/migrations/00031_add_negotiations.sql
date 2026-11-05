-- +goose Up
-- +goose StatementBegin
-- Uma linha por PDF entregue. O vendedor é gravado por nome para um código ou marca apagado
-- depois ainda aparecer com o nome antigo; as FKs só mantêm os filtros enquanto ele existe.
CREATE TABLE negotiations (
    id UUID PRIMARY KEY,
    partner_brand_id UUID REFERENCES partner_brands(id) ON DELETE SET NULL,
    partner_id UUID REFERENCES partners(id) ON DELETE SET NULL,
    brand_id UUID REFERENCES brands(id) ON DELETE SET NULL,
    code TEXT NOT NULL,
    partner_name TEXT NOT NULL,
    brand_name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('calculation', 'comparison')),
    delivery TEXT NOT NULL CHECK (delivery IN ('shared', 'downloaded')),
    currency TEXT NOT NULL CHECK (currency IN ('BRL', 'USD')),
    client_name TEXT NOT NULL DEFAULT '',
    farm_name TEXT NOT NULL DEFAULT '',
    -- Derivado do IP da requisição no recebimento; o IP em si nunca é gravado.
    seller_city TEXT NOT NULL DEFAULT '',
    seller_state TEXT NOT NULL DEFAULT '',
    seller_country TEXT NOT NULL DEFAULT '',
    delivered_at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    anonymized_at TIMESTAMPTZ
);

CREATE TABLE negotiation_items (
    negotiation_id UUID NOT NULL REFERENCES negotiations(id) ON DELETE CASCADE,
    position SMALLINT NOT NULL CHECK (position IN (0, 1)),
    cultivar_name TEXT NOT NULL,
    standard_ref TEXT NOT NULL,
    standard_name TEXT NOT NULL,
    plantation_method TEXT NOT NULL,
    quantity_mode TEXT NOT NULL,
    area_ha NUMERIC,
    volume_kg NUMERIC NOT NULL,
    value NUMERIC NOT NULL,
    calculation JSONB NOT NULL,
    PRIMARY KEY (negotiation_id, position)
);

CREATE INDEX idx_negotiations_delivered_at ON negotiations(delivered_at);
CREATE INDEX idx_negotiations_received_at ON negotiations(received_at);
CREATE INDEX idx_negotiations_partner_id ON negotiations(partner_id);
CREATE INDEX idx_negotiations_brand_id ON negotiations(brand_id);
CREATE INDEX idx_negotiations_partner_brand_id ON negotiations(partner_brand_id);
CREATE INDEX idx_negotiations_seller_state ON negotiations(seller_state);

-- Cinco anos a partir do recebimento é a retenção que a política de privacidade declara para
-- dados de cliente; a necessidade da LGPD impede guardar nome e fazenda por mais tempo.
CREATE OR REPLACE FUNCTION prune_negotiations()
RETURNS trigger AS $$
BEGIN
  DELETE FROM negotiations
  WHERE received_at < NOW() - INTERVAL '5 years';
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Por instrução, como o prune de login analytics: um backfill em lote apaga uma vez, não por linha.
CREATE TRIGGER trigger_prune_negotiations
AFTER INSERT ON negotiations
FOR EACH STATEMENT
EXECUTE FUNCTION prune_negotiations();
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TRIGGER IF EXISTS trigger_prune_negotiations ON negotiations;
DROP FUNCTION IF EXISTS prune_negotiations();
DROP TABLE IF EXISTS negotiation_items;
DROP TABLE IF EXISTS negotiations;
-- +goose StatementEnd
