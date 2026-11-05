-- +goose Up
-- +goose StatementBegin
-- Uma cotação é todo envio do mesmo conteúdo comercial; a API gera o hash no recebimento.
-- Linhas existentes são anteriores à chave, então cada uma fica como cotação própria.
ALTER TABLE negotiations ADD COLUMN quote_key TEXT;
UPDATE negotiations SET quote_key = id::text;
ALTER TABLE negotiations ALTER COLUMN quote_key SET NOT NULL;
CREATE INDEX idx_negotiations_quote_key ON negotiations(quote_key);

-- Uma linha por cotação, no formato de negotiations, para relatórios contarem cotações e não envios.
-- Snapshot e data vêm do primeiro envio; o cliente é o último nomeado, pois o resumo costuma ir antes do PDF que o nomeia.
CREATE VIEW negotiation_quotes AS
SELECT
    q.id, q.partner_brand_id, q.partner_id, q.brand_id, q.code, q.partner_name, q.brand_name,
    q.kind, q.delivery, q.format, q.currency, q.client_name, q.farm_name,
    q.seller_city, q.seller_state, q.seller_country, q.delivered_at, q.received_at,
    q.anonymized_at, q.quote_key, q.sends, q.last_delivered_at
FROM (
    SELECT
        n.id, n.partner_brand_id, n.partner_id, n.brand_id, n.code, n.partner_name, n.brand_name,
        n.kind,
        (FIRST_VALUE(n.delivery) OVER shown)::text AS delivery,
        (CASE WHEN bool_or(n.format = 'pdf') OVER quote THEN 'pdf' ELSE 'summary' END)::text AS format,
        n.currency,
        (FIRST_VALUE(n.client_name) OVER named)::text AS client_name,
        (FIRST_VALUE(n.farm_name) OVER named)::text AS farm_name,
        n.seller_city, n.seller_state, n.seller_country, n.delivered_at, n.received_at,
        (MAX(n.anonymized_at) OVER quote)::timestamptz AS anonymized_at,
        n.quote_key,
        (COUNT(*) OVER quote)::bigint AS sends,
        (MAX(n.delivered_at) OVER quote)::timestamptz AS last_delivered_at,
        ROW_NUMBER() OVER (PARTITION BY n.quote_key ORDER BY n.delivered_at, n.id) AS rn
    FROM negotiations n
    WINDOW
        quote AS (PARTITION BY n.quote_key),
        -- Pareado com o formato da cotação, ou uma cotação em PDF poderia aparecer como "copied".
        shown AS (
            PARTITION BY n.quote_key
            ORDER BY (n.format = 'pdf') DESC, n.delivered_at DESC, n.id DESC
            ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
        ),
        named AS (
            PARTITION BY n.quote_key
            ORDER BY (btrim(n.client_name) <> '') DESC, n.delivered_at DESC, n.id DESC
            ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
        )
) q
WHERE q.rn = 1;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP VIEW IF EXISTS negotiation_quotes;
DROP INDEX IF EXISTS idx_negotiations_quote_key;
ALTER TABLE negotiations DROP COLUMN quote_key;
-- +goose StatementEnd
