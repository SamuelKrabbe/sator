-- name: InsertNegotiation :one
INSERT INTO negotiations (
    id, partner_brand_id, partner_id, brand_id, code, partner_name, brand_name,
    kind, delivery, format, currency, client_name, farm_name,
    seller_city, seller_state, seller_country, delivered_at, quote_key
) VALUES (
    sqlc.arg(id), sqlc.arg(partner_brand_id), sqlc.arg(partner_id), sqlc.arg(brand_id),
    sqlc.arg(code), sqlc.arg(partner_name), sqlc.arg(brand_name),
    sqlc.arg(kind), sqlc.arg(delivery), sqlc.arg(format), sqlc.arg(currency),
    sqlc.arg(client_name), sqlc.arg(farm_name),
    sqlc.arg(seller_city), sqlc.arg(seller_state), sqlc.arg(seller_country),
    sqlc.arg(delivered_at), sqlc.arg(quote_key)
)
ON CONFLICT (id) DO NOTHING
RETURNING id;

-- name: GetNegotiationOwner :one
SELECT partner_brand_id FROM negotiations WHERE id = sqlc.arg(id);

-- name: InsertNegotiationItem :exec
INSERT INTO negotiation_items (
    negotiation_id, position, cultivar_name, standard_ref, standard_name,
    plantation_method, quantity_mode, area_ha, volume_kg, value, calculation
) VALUES (
    sqlc.arg(negotiation_id), sqlc.arg(position), sqlc.arg(cultivar_name),
    sqlc.arg(standard_ref), sqlc.arg(standard_name),
    sqlc.arg(plantation_method), sqlc.arg(quantity_mode),
    sqlc.narg(area_ha)::float8, sqlc.arg(volume_kg)::float8, sqlc.arg(value)::float8,
    sqlc.arg(calculation)
);

-- The seller is the code's own partner (partner_brands.partner_id), not brands.partner_id,
-- which is the brand's owner and differs for a reseller.
-- name: GetPartnerBrandSnapshot :one
SELECT
    pb.id, pb.code, pb.partner_id, p.name AS partner_name, pb.brand_id, b.name AS brand_name
FROM partner_brands pb
JOIN partners p ON p.id = pb.partner_id
JOIN brands b ON b.id = pb.brand_id
WHERE pb.id = $1;

-- A negotiation is a quote (negotiation_quotes): every send of the same content counts once,
-- dated by its first send. Reports count it by its first item (position 0): a comparison's
-- second entry is stored but never added to a total. The range is half-open in
-- America/Sao_Paulo so a late-evening row keeps its day. Every report query leaves test codes
-- out; the detail page and anonymisation still reach them.
-- name: GetNegotiationTotals :one
SELECT
    COUNT(*)::bigint AS count,
    COALESCE(SUM(i.volume_kg), 0)::float8 AS volume_kg,
    COALESCE(SUM(i.value) FILTER (WHERE n.currency = 'BRL'), 0)::float8 AS value_brl,
    COALESCE(SUM(i.value) FILTER (WHERE n.currency = 'USD'), 0)::float8 AS value_usd,
    (COUNT(*) FILTER (WHERE i.area_ha IS NULL))::bigint AS no_area,
    (COUNT(DISTINCT lower(btrim(n.client_name))) FILTER (WHERE btrim(n.client_name) <> ''))::bigint AS clients
FROM negotiation_quotes n
JOIN negotiation_items i ON i.negotiation_id = n.id AND i.position = 0
WHERE n.delivered_at >= ((sqlc.arg(from_date)::date)::timestamp AT TIME ZONE 'America/Sao_Paulo')
  AND n.delivered_at < (((sqlc.arg(to_date)::date + 1))::timestamp AT TIME ZONE 'America/Sao_Paulo')
  AND (sqlc.narg(brand_id)::uuid IS NULL OR n.brand_id = sqlc.narg(brand_id)::uuid)
  AND (sqlc.narg(partner_id)::uuid IS NULL OR n.partner_id = sqlc.narg(partner_id)::uuid)
  AND (sqlc.narg(state)::text IS NULL OR n.seller_state = sqlc.narg(state)::text)
  AND (sqlc.narg(client)::text IS NULL OR lower(btrim(n.client_name)) = lower(btrim(sqlc.narg(client)::text)))
  AND NOT EXISTS (SELECT 1 FROM partner_brands t WHERE t.id = n.partner_brand_id AND t.is_test);

-- Usage counts every send, not quotes: each PDF or summary is a separate act of the seller.
-- name: GetNegotiationDeliveryCounts :one
SELECT
    (COUNT(*) FILTER (WHERE n.format = 'pdf'))::bigint AS pdfs,
    (COUNT(*) FILTER (WHERE n.format = 'summary'))::bigint AS summaries
FROM negotiations n
WHERE n.delivered_at >= ((sqlc.arg(from_date)::date)::timestamp AT TIME ZONE 'America/Sao_Paulo')
  AND n.delivered_at < (((sqlc.arg(to_date)::date + 1))::timestamp AT TIME ZONE 'America/Sao_Paulo')
  AND (sqlc.narg(brand_id)::uuid IS NULL OR n.brand_id = sqlc.narg(brand_id)::uuid)
  AND (sqlc.narg(partner_id)::uuid IS NULL OR n.partner_id = sqlc.narg(partner_id)::uuid)
  AND (sqlc.narg(state)::text IS NULL OR n.seller_state = sqlc.narg(state)::text)
  AND (sqlc.narg(client)::text IS NULL OR lower(btrim(n.client_name)) = lower(btrim(sqlc.narg(client)::text)))
  AND NOT EXISTS (SELECT 1 FROM partner_brands t WHERE t.id = n.partner_brand_id AND t.is_test);

-- name: ListNegotiationSeries :many
SELECT
    (CASE WHEN sqlc.arg(granularity)::text = 'month'
        THEN date_trunc('month', n.delivered_at AT TIME ZONE 'America/Sao_Paulo')
        ELSE date_trunc('day', n.delivered_at AT TIME ZONE 'America/Sao_Paulo')
    END)::date AS bucket,
    COUNT(*)::bigint AS count,
    COALESCE(SUM(i.volume_kg), 0)::float8 AS volume_kg,
    COALESCE(SUM(i.value) FILTER (WHERE n.currency = 'BRL'), 0)::float8 AS value_brl,
    COALESCE(SUM(i.value) FILTER (WHERE n.currency = 'USD'), 0)::float8 AS value_usd,
    (COUNT(*) FILTER (WHERE i.area_ha IS NULL))::bigint AS no_area
FROM negotiation_quotes n
JOIN negotiation_items i ON i.negotiation_id = n.id AND i.position = 0
WHERE n.delivered_at >= ((sqlc.arg(from_date)::date)::timestamp AT TIME ZONE 'America/Sao_Paulo')
  AND n.delivered_at < (((sqlc.arg(to_date)::date + 1))::timestamp AT TIME ZONE 'America/Sao_Paulo')
  AND (sqlc.narg(brand_id)::uuid IS NULL OR n.brand_id = sqlc.narg(brand_id)::uuid)
  AND (sqlc.narg(partner_id)::uuid IS NULL OR n.partner_id = sqlc.narg(partner_id)::uuid)
  AND (sqlc.narg(state)::text IS NULL OR n.seller_state = sqlc.narg(state)::text)
  AND (sqlc.narg(client)::text IS NULL OR lower(btrim(n.client_name)) = lower(btrim(sqlc.narg(client)::text)))
  AND NOT EXISTS (SELECT 1 FROM partner_brands t WHERE t.id = n.partner_brand_id AND t.is_test)
GROUP BY 1
ORDER BY 1;

-- One query for every dimension. The comparison period reuses it with `keys` set to the
-- page's keys, so a row's change is measured against the same grouping.
-- name: ListNegotiationBreakdown :many
WITH g AS (
    SELECT
        (CASE sqlc.arg(dimension)::text
            WHEN 'brand' THEN COALESCE(n.brand_id::text, n.brand_name)
            WHEN 'partner' THEN COALESCE(n.partner_id::text, n.partner_name)
            WHEN 'code' THEN COALESCE(n.partner_brand_id::text, 'code:' || n.code)
            WHEN 'city' THEN n.seller_state || '|' || n.seller_city
            WHEN 'state' THEN n.seller_state
            WHEN 'cultivar' THEN i.cultivar_name
            WHEN 'client' THEN lower(btrim(n.client_name))
        END)::text AS key,
        (CASE sqlc.arg(dimension)::text
            WHEN 'brand' THEN (array_agg(n.brand_name ORDER BY n.delivered_at DESC))[1]
            WHEN 'partner' THEN (array_agg(n.partner_name ORDER BY n.delivered_at DESC))[1]
            WHEN 'code' THEN (array_agg(n.code ORDER BY n.delivered_at DESC))[1]
                || ' · ' || (array_agg(n.partner_name ORDER BY n.delivered_at DESC))[1]
                || ' · ' || (array_agg(n.brand_name ORDER BY n.delivered_at DESC))[1]
            WHEN 'city' THEN (array_agg(n.seller_city ORDER BY n.delivered_at DESC))[1]
            WHEN 'state' THEN (array_agg(n.seller_state ORDER BY n.delivered_at DESC))[1]
            WHEN 'cultivar' THEN (array_agg(i.cultivar_name ORDER BY n.delivered_at DESC))[1]
            WHEN 'client' THEN (array_agg(btrim(n.client_name) ORDER BY n.delivered_at DESC))[1]
        END)::text AS label,
        (CASE WHEN sqlc.arg(dimension)::text = 'city'
            THEN (array_agg(n.seller_state ORDER BY n.delivered_at DESC))[1]
            ELSE ''
        END)::text AS state,
        COUNT(*)::bigint AS count,
        COALESCE(SUM(i.volume_kg), 0)::float8 AS volume_kg,
        COALESCE(SUM(i.value) FILTER (WHERE n.currency = 'BRL'), 0)::float8 AS value_brl,
        COALESCE(SUM(i.value) FILTER (WHERE n.currency = 'USD'), 0)::float8 AS value_usd,
        (COUNT(*) FILTER (WHERE i.area_ha IS NULL))::bigint AS no_area,
        MAX(n.delivered_at)::timestamptz AS last_at
    FROM negotiation_quotes n
    JOIN negotiation_items i ON i.negotiation_id = n.id AND i.position = 0
    WHERE n.delivered_at >= ((sqlc.arg(from_date)::date)::timestamp AT TIME ZONE 'America/Sao_Paulo')
      AND n.delivered_at < (((sqlc.arg(to_date)::date + 1))::timestamp AT TIME ZONE 'America/Sao_Paulo')
      AND (sqlc.narg(brand_id)::uuid IS NULL OR n.brand_id = sqlc.narg(brand_id)::uuid)
      AND (sqlc.narg(partner_id)::uuid IS NULL OR n.partner_id = sqlc.narg(partner_id)::uuid)
      AND (sqlc.narg(state)::text IS NULL OR n.seller_state = sqlc.narg(state)::text)
      AND (sqlc.narg(client)::text IS NULL OR lower(btrim(n.client_name)) = lower(btrim(sqlc.narg(client)::text)))
      AND NOT EXISTS (SELECT 1 FROM partner_brands t WHERE t.id = n.partner_brand_id AND t.is_test)
    GROUP BY 1
)
SELECT g.key, g.label, g.state, g.count, g.volume_kg, g.value_brl, g.value_usd, g.no_area, g.last_at,
    COUNT(*) OVER ()::bigint AS total_rows
FROM g
WHERE sqlc.narg(keys)::text[] IS NULL OR g.key = ANY(sqlc.narg(keys)::text[])
ORDER BY
    (CASE sqlc.arg(sort)::text
        WHEN 'volume_kg' THEN g.volume_kg
        WHEN 'value_brl' THEN g.value_brl
        WHEN 'value_usd' THEN g.value_usd
        ELSE g.count::float8
    END) DESC,
    g.key
LIMIT sqlc.arg(page_limit)::int OFFSET sqlc.arg(page_offset)::int;

-- name: ListNegotiations :many
SELECT
    n.id, n.delivered_at, n.client_name, n.farm_name, n.partner_name, n.brand_name, n.code,
    n.seller_city, n.seller_state, n.currency, n.kind, n.delivery, n.format,
    n.sends, n.last_delivered_at,
    i.volume_kg::float8 AS volume_kg,
    i.value::float8 AS value,
    (SELECT array_agg(x.cultivar_name ORDER BY x.position)
        FROM negotiation_items x WHERE x.negotiation_id = n.id)::text[] AS cultivar_names,
    COUNT(*) OVER ()::bigint AS total_rows
FROM negotiation_quotes n
JOIN negotiation_items i ON i.negotiation_id = n.id AND i.position = 0
WHERE n.delivered_at >= ((sqlc.arg(from_date)::date)::timestamp AT TIME ZONE 'America/Sao_Paulo')
  AND n.delivered_at < (((sqlc.arg(to_date)::date + 1))::timestamp AT TIME ZONE 'America/Sao_Paulo')
  AND (sqlc.narg(brand_id)::uuid IS NULL OR n.brand_id = sqlc.narg(brand_id)::uuid)
  AND (sqlc.narg(partner_id)::uuid IS NULL OR n.partner_id = sqlc.narg(partner_id)::uuid)
  AND (sqlc.narg(state)::text IS NULL OR n.seller_state = sqlc.narg(state)::text)
  AND (sqlc.narg(client)::text IS NULL OR lower(btrim(n.client_name)) = lower(btrim(sqlc.narg(client)::text)))
  AND NOT EXISTS (SELECT 1 FROM partner_brands t WHERE t.id = n.partner_brand_id AND t.is_test)
ORDER BY n.delivered_at DESC, n.id
LIMIT sqlc.arg(page_limit)::int OFFSET sqlc.arg(page_offset)::int;

-- name: ListNegotiationExportRows :many
SELECT
    n.id, n.delivered_at, n.kind, n.delivery, n.format, n.currency, n.client_name, n.farm_name,
    n.partner_name, n.brand_name, n.code, n.seller_city, n.seller_state,
    n.sends, n.last_delivered_at,
    i.position, i.cultivar_name, i.standard_name, i.plantation_method, i.quantity_mode,
    COALESCE(i.area_ha, 0)::float8 AS area_ha, (i.area_ha IS NOT NULL)::boolean AS has_area,
    i.volume_kg::float8 AS volume_kg, i.value::float8 AS value
FROM negotiation_quotes n
JOIN negotiation_items i ON i.negotiation_id = n.id
WHERE n.delivered_at >= ((sqlc.arg(from_date)::date)::timestamp AT TIME ZONE 'America/Sao_Paulo')
  AND n.delivered_at < (((sqlc.arg(to_date)::date + 1))::timestamp AT TIME ZONE 'America/Sao_Paulo')
  AND (sqlc.narg(brand_id)::uuid IS NULL OR n.brand_id = sqlc.narg(brand_id)::uuid)
  AND (sqlc.narg(partner_id)::uuid IS NULL OR n.partner_id = sqlc.narg(partner_id)::uuid)
  AND (sqlc.narg(state)::text IS NULL OR n.seller_state = sqlc.narg(state)::text)
  AND (sqlc.narg(client)::text IS NULL OR lower(btrim(n.client_name)) = lower(btrim(sqlc.narg(client)::text)))
  AND NOT EXISTS (SELECT 1 FROM partner_brands t WHERE t.id = n.partner_brand_id AND t.is_test)
ORDER BY n.delivered_at DESC, n.id, i.position;

-- Any send's id resolves to its whole quote.
-- name: GetNegotiationQuote :one
SELECT * FROM negotiation_quotes
WHERE quote_key = (SELECT x.quote_key FROM negotiations x WHERE x.id = $1);

-- name: ListQuoteSends :many
SELECT id, delivered_at, format, delivery
FROM negotiations
WHERE quote_key = (SELECT x.quote_key FROM negotiations x WHERE x.id = $1)
ORDER BY delivered_at, id;

-- name: ListNegotiationItems :many
SELECT
    position, cultivar_name, standard_ref, standard_name, plantation_method, quantity_mode,
    COALESCE(area_ha, 0)::float8 AS area_ha, (area_ha IS NOT NULL)::boolean AS has_area,
    volume_kg::float8 AS volume_kg, value::float8 AS value, calculation
FROM negotiation_items
WHERE negotiation_id = $1
ORDER BY position;

-- Every send of the quote, or the report would resurface the name from a sibling send.
-- name: AnonymizeNegotiation :execrows
UPDATE negotiations
SET client_name = '', farm_name = '', anonymized_at = COALESCE(anonymized_at, NOW())
WHERE quote_key = (SELECT x.quote_key FROM negotiations x WHERE x.id = $1);

-- An empty name is never a match: blank-name records have nothing to anonymise.
-- Counts quotes, as the confirm dialog does, not the sends behind them.
-- name: AnonymizeNegotiationsByClient :one
WITH u AS (
    UPDATE negotiations
    SET client_name = '', farm_name = '', anonymized_at = COALESCE(anonymized_at, NOW())
    WHERE btrim(sqlc.arg(client)::text) <> ''
      AND lower(btrim(client_name)) = lower(btrim(sqlc.arg(client)::text))
    RETURNING quote_key
)
SELECT count(DISTINCT quote_key)::bigint AS quotes FROM u;
