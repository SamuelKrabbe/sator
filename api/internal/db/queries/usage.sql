-- The day is the server's Brasília date, taken here so the trigger and the ping agree on it.
-- A ping from the same device later the same day only moves last_seen_at. Zero rows means the
-- code no longer exists. FOR KEY SHARE makes the ping wait out a rename in flight, then read
-- the new code text, or it would commit the old one after the rename's trigger had run.
-- name: UpsertUsageDay :execrows
INSERT INTO usage_days (
    partner_brand_id, code, brand_id, partner_id, device_id, day,
    geo_city, geo_state, geo_country, browser, os, device_type
)
SELECT
    pb.id, pb.code, pb.brand_id, pb.partner_id, sqlc.arg(device_id)::uuid,
    (NOW() AT TIME ZONE 'America/Sao_Paulo')::date,
    sqlc.arg(geo_city)::text, sqlc.arg(geo_state)::text, sqlc.arg(geo_country)::text,
    sqlc.arg(browser)::text, sqlc.arg(os)::text, sqlc.arg(device_type)::text
FROM partner_brands pb
WHERE pb.id = sqlc.arg(partner_brand_id)
FOR KEY SHARE OF pb
ON CONFLICT (partner_brand_id, device_id, day) DO UPDATE SET last_seen_at = NOW();

-- Where the raw window starts: six months back from today in Brasília, as the prune trigger counts it.
-- name: GetUsageRawCutoff :one
SELECT ((NOW() AT TIME ZONE 'America/Sao_Paulo')::date - INTERVAL '6 months')::date AS cutoff;

-- One query for totals (dimension and granularity 'none'), the series (granularity day or
-- month) and the breakdown. `units` puts both stores on one shape: raw rows are one per code,
-- device and day, rollup rows carry their days already counted, so days_of_use adds the
-- distinct raw code-days to the rollup days (the two ranges never share a day). The rollup
-- branches are mutually exclusive: codes totals; per-city rows for the city dimension; and
-- per-state days (MAX, not SUM, over the city rows, whichever brand each stamped) for the state
-- dimension or a state filter.
-- The raw range is in days, the rollup range in whole months. Test codes are left out of every branch.
-- name: ListUsageAggregates :many
WITH units AS (
    SELECT
        'raw'::text AS src,
        COALESCE(u.partner_brand_id::text, 'code:' || u.code) AS code_key,
        COALESCE(pb.code, u.code)::text AS code,
        u.brand_id AS brand_id,
        u.partner_id AS partner_id,
        u.geo_city::text AS city,
        u.geo_state::text AS state,
        u.device_type::text AS device_type,
        u.os::text AS os,
        u.device_id AS device_id,
        u.day AS day,
        NULL::int AS days,
        (CASE sqlc.arg(granularity)::text
            WHEN 'day' THEN u.day
            WHEN 'month' THEN date_trunc('month', u.day::timestamp)::date
        END) AS bucket,
        u.last_seen_at AS last_seen_at
    FROM usage_days u
    LEFT JOIN partner_brands pb ON pb.id = u.partner_brand_id
    WHERE sqlc.narg(raw_from)::date IS NOT NULL
      AND u.day >= sqlc.narg(raw_from)::date AND u.day <= sqlc.narg(raw_to)::date
      AND (sqlc.narg(brand_id)::uuid IS NULL OR u.brand_id = sqlc.narg(brand_id)::uuid)
      AND (sqlc.narg(partner_id)::uuid IS NULL OR u.partner_id = sqlc.narg(partner_id)::uuid)
      AND (sqlc.narg(state)::text IS NULL OR u.geo_state = sqlc.narg(state)::text)
      AND pb.is_test IS NOT TRUE

    UNION ALL

    SELECT
        'roll', COALESCE(m.partner_brand_id::text, 'code:' || m.code), m.code, m.brand_id, m.partner_id,
        '', '', '', '', NULL::uuid, NULL::date, m.days_active,
        (CASE sqlc.arg(granularity)::text WHEN 'month' THEN m.month END),
        (m.last_day::timestamp AT TIME ZONE 'America/Sao_Paulo')
    FROM usage_monthly_codes m
    WHERE sqlc.narg(roll_from)::date IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM partner_brands t WHERE t.id = m.partner_brand_id AND t.is_test)
      AND m.month >= date_trunc('month', sqlc.narg(roll_from)::date::timestamp)::date
      AND m.month <= sqlc.narg(roll_to)::date
      AND sqlc.narg(state)::text IS NULL
      AND sqlc.arg(dimension)::text NOT IN ('city', 'state')
      AND (sqlc.narg(brand_id)::uuid IS NULL OR m.brand_id = sqlc.narg(brand_id)::uuid)
      AND (sqlc.narg(partner_id)::uuid IS NULL OR m.partner_id = sqlc.narg(partner_id)::uuid)

    UNION ALL

    SELECT
        'roll', COALESCE(p.partner_brand_id::text, 'code:' || p.code), p.code, p.brand_id, p.partner_id,
        p.geo_city, p.geo_state, '', '', NULL::uuid, NULL::date, p.days_active,
        (CASE sqlc.arg(granularity)::text WHEN 'month' THEN p.month END),
        (p.last_day::timestamp AT TIME ZONE 'America/Sao_Paulo')
    FROM usage_monthly_places p
    WHERE sqlc.narg(roll_from)::date IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM partner_brands t WHERE t.id = p.partner_brand_id AND t.is_test)
      AND p.month >= date_trunc('month', sqlc.narg(roll_from)::date::timestamp)::date
      AND p.month <= sqlc.narg(roll_to)::date
      AND sqlc.arg(dimension)::text = 'city'
      AND (sqlc.narg(brand_id)::uuid IS NULL OR p.brand_id = sqlc.narg(brand_id)::uuid)
      AND (sqlc.narg(partner_id)::uuid IS NULL OR p.partner_id = sqlc.narg(partner_id)::uuid)
      AND (sqlc.narg(state)::text IS NULL OR p.geo_state = sqlc.narg(state)::text)

    UNION ALL

    SELECT
        'roll', COALESCE(s.partner_brand_id::text, 'code:' || s.code), s.code, s.brand_id, s.partner_id,
        '', s.geo_state, '', '', NULL::uuid, NULL::date, s.days,
        (CASE sqlc.arg(granularity)::text WHEN 'month' THEN s.month END),
        (s.last_day::timestamp AT TIME ZONE 'America/Sao_Paulo')
    FROM (
        SELECT
            p.partner_brand_id, p.month, p.code, p.geo_state,
            (array_agg(p.brand_id ORDER BY p.last_day DESC))[1] AS brand_id,
            (array_agg(p.partner_id ORDER BY p.last_day DESC))[1] AS partner_id,
            MAX(p.state_days_active) AS days, MAX(p.last_day) AS last_day
        FROM usage_monthly_places p
        WHERE sqlc.narg(roll_from)::date IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM partner_brands t WHERE t.id = p.partner_brand_id AND t.is_test)
          AND p.month >= date_trunc('month', sqlc.narg(roll_from)::date::timestamp)::date
          AND p.month <= sqlc.narg(roll_to)::date
          AND sqlc.arg(dimension)::text <> 'city'
          AND (sqlc.arg(dimension)::text = 'state' OR sqlc.narg(state)::text IS NOT NULL)
          AND (sqlc.narg(brand_id)::uuid IS NULL OR p.brand_id = sqlc.narg(brand_id)::uuid)
          AND (sqlc.narg(partner_id)::uuid IS NULL OR p.partner_id = sqlc.narg(partner_id)::uuid)
          AND (sqlc.narg(state)::text IS NULL OR p.geo_state = sqlc.narg(state)::text)
        GROUP BY p.partner_brand_id, p.month, p.code, p.geo_state
    ) s
),
g AS (
    SELECT
        (CASE sqlc.arg(dimension)::text
            WHEN 'brand' THEN u.brand_id::text
            WHEN 'partner' THEN u.partner_id::text
            WHEN 'code' THEN u.code_key
            WHEN 'city' THEN u.state || '|' || u.city
            WHEN 'state' THEN u.state
            WHEN 'device_type' THEN u.device_type
            WHEN 'os' THEN u.os
            ELSE ''
        END)::text AS key,
        u.bucket AS bucket,
        (array_agg(u.code ORDER BY u.last_seen_at DESC))[1] AS code,
        (array_agg(u.brand_id ORDER BY u.last_seen_at DESC))[1] AS brand_id,
        (array_agg(u.partner_id ORDER BY u.last_seen_at DESC))[1] AS partner_id,
        (array_agg(u.city ORDER BY u.last_seen_at DESC))[1] AS city,
        (array_agg(u.state ORDER BY u.last_seen_at DESC))[1] AS state,
        COUNT(DISTINCT u.code_key)::bigint AS active_codes,
        COUNT(DISTINCT u.device_id)::bigint AS devices,
        (COUNT(DISTINCT u.code_key || '|' || u.day::text) FILTER (WHERE u.src = 'raw')
            + COALESCE(SUM(u.days) FILTER (WHERE u.src = 'roll'), 0))::bigint AS days_of_use,
        MAX(u.last_seen_at)::timestamptz AS last_seen
    FROM units u
    GROUP BY 1, 2
)
SELECT
    g.key,
    (CASE sqlc.arg(dimension)::text
        WHEN 'brand' THEN COALESCE(b.name, '')
        WHEN 'partner' THEN COALESCE(p.name, '')
        WHEN 'code' THEN g.code || ' · ' || COALESCE(p.name, '') || ' · ' || COALESCE(b.name, '')
        WHEN 'city' THEN g.city
        WHEN 'state' THEN g.state
        ELSE g.key
    END)::text AS label,
    (CASE WHEN sqlc.arg(dimension)::text = 'city' THEN g.state ELSE '' END)::text AS state,
    g.bucket::date AS bucket,
    g.active_codes, g.devices, g.days_of_use, g.last_seen,
    COUNT(*) OVER ()::bigint AS total_rows
FROM g
LEFT JOIN brands b ON b.id = g.brand_id
LEFT JOIN partners p ON p.id = g.partner_id
WHERE sqlc.narg(keys)::text[] IS NULL OR g.key = ANY(sqlc.narg(keys)::text[])
ORDER BY
    g.bucket,
    (CASE sqlc.arg(sort)::text
        WHEN 'active_codes' THEN g.active_codes
        WHEN 'devices' THEN g.devices
        ELSE g.days_of_use
    END) DESC,
    g.key
LIMIT sqlc.arg(page_limit)::int OFFSET sqlc.arg(page_offset)::int;

-- Active sellers only, as the refresh guard judges them (the seller's partner, not the brand's
-- owner). A code counts as used when either store has it in the range; the state filter is
-- ignored because "no usage in that state" is not what the report asks.
-- name: ListInactiveUsageCodes :many
SELECT
    pb.id,
    p.name AS partner_name,
    b.name AS brand_name,
    pb.code
FROM partner_brands pb
JOIN partners p ON p.id = pb.partner_id
JOIN brands b ON b.id = pb.brand_id
WHERE p.is_active
  AND NOT pb.is_test
  AND pb.created_at < (((sqlc.arg(to_date)::date + 1))::timestamp AT TIME ZONE 'America/Sao_Paulo')
  AND (sqlc.narg(brand_id)::uuid IS NULL OR pb.brand_id = sqlc.narg(brand_id)::uuid)
  AND (sqlc.narg(partner_id)::uuid IS NULL OR pb.partner_id = sqlc.narg(partner_id)::uuid)
  AND NOT (
      sqlc.narg(raw_from)::date IS NOT NULL AND EXISTS (
          SELECT 1 FROM usage_days u
          WHERE u.partner_brand_id = pb.id
            AND u.day >= sqlc.narg(raw_from)::date AND u.day <= sqlc.narg(raw_to)::date
      )
  )
  AND NOT (
      sqlc.narg(roll_from)::date IS NOT NULL AND EXISTS (
          SELECT 1 FROM usage_monthly_codes m
          WHERE m.partner_brand_id = pb.id
            AND m.month >= date_trunc('month', sqlc.narg(roll_from)::date::timestamp)::date
            AND m.month <= sqlc.narg(roll_to)::date
      )
  )
ORDER BY pb.code;

-- The latest use of each code that has any, from either store. Apart from the inactive list
-- because a LEFT JOIN onto it would make sqlc type the timestamp as never null.
-- name: ListUsageLastSeenByCode :many
SELECT s.partner_brand_id::uuid AS partner_brand_id, MAX(s.seen)::timestamptz AS last_seen
FROM (
    SELECT partner_brand_id, MAX(last_seen_at) AS seen
    FROM usage_days WHERE partner_brand_id IS NOT NULL GROUP BY partner_brand_id
    UNION ALL
    SELECT partner_brand_id, (MAX(last_day)::timestamp AT TIME ZONE 'America/Sao_Paulo')
    FROM usage_monthly_codes WHERE partner_brand_id IS NOT NULL GROUP BY partner_brand_id
) s
GROUP BY s.partner_brand_id;
