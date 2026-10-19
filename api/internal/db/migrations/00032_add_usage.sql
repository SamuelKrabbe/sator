-- +goose Up
-- +goose StatementBegin
-- One row per code, device and Brazil day: the daily "app was opened" ping. brand_id and
-- partner_id are the code's own at ping time, so a code moved later keeps its history.
-- No IP column exists on purpose; only the geo derived from it is kept.
CREATE TABLE usage_days (
    partner_brand_id UUID NOT NULL REFERENCES partner_brands(id) ON DELETE CASCADE,
    brand_id UUID NOT NULL,
    partner_id UUID NOT NULL,
    device_id UUID NOT NULL,
    day DATE NOT NULL,
    geo_city TEXT NOT NULL DEFAULT '',
    geo_state TEXT NOT NULL DEFAULT '',
    geo_country TEXT NOT NULL DEFAULT '',
    browser TEXT NOT NULL DEFAULT '',
    os TEXT NOT NULL DEFAULT '',
    device_type TEXT NOT NULL DEFAULT '',
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (partner_brand_id, device_id, day)
);

CREATE INDEX idx_usage_days_day ON usage_days(day);

-- Anonymous monthly totals, kept indefinitely: no device id and no device count. The code
-- link is SET NULL so a deleted code's history survives under its snapshotted code.
CREATE TABLE usage_monthly_codes (
    partner_brand_id UUID REFERENCES partner_brands(id) ON DELETE SET NULL,
    month DATE NOT NULL,
    code TEXT NOT NULL,
    brand_id UUID NOT NULL,
    partner_id UUID NOT NULL,
    days_active INTEGER NOT NULL,
    last_day DATE NOT NULL
);

CREATE UNIQUE INDEX idx_usage_monthly_codes_code_month ON usage_monthly_codes(partner_brand_id, month);
CREATE INDEX idx_usage_monthly_codes_month ON usage_monthly_codes(month);

-- A code active in two cities on one day counts once per city here, so state_days_active
-- repeats the code's distinct days in the whole state on each of its city rows: a state
-- total reads it with MAX instead of summing cities.
CREATE TABLE usage_monthly_places (
    partner_brand_id UUID REFERENCES partner_brands(id) ON DELETE SET NULL,
    month DATE NOT NULL,
    code TEXT NOT NULL,
    brand_id UUID NOT NULL,
    partner_id UUID NOT NULL,
    geo_city TEXT NOT NULL,
    geo_state TEXT NOT NULL,
    days_active INTEGER NOT NULL,
    state_days_active INTEGER NOT NULL,
    last_day DATE NOT NULL
);

CREATE UNIQUE INDEX idx_usage_monthly_places_key ON usage_monthly_places(partner_brand_id, month, geo_state, geo_city);
CREATE INDEX idx_usage_monthly_places_month ON usage_monthly_places(month);

-- A row here is the claim that a month has been rolled up.
CREATE TABLE usage_rollup_months (
    month DATE PRIMARY KEY
);

-- Raw rows are access records: art. 15 of the Marco Civil (Lei 12.965/2014) obliges six
-- months and the LGPD's necessity principle forbids more, exactly as in 00024. Before a month's
-- rows can go they are folded into the two rollups above, which identify no device.
--
-- Each complete month (before the current America/Sao_Paulo month) is claimed by inserting it
-- into usage_rollup_months with ON CONFLICT DO NOTHING RETURNING: only the statement that
-- gets a row back rolls the month up. A concurrent statement blocks on that insert until the
-- first commits (then skips) or aborts (then takes the claim), so no month is counted twice.
-- Months are claimed oldest first in every statement, so two of them cannot deadlock, and the
-- purge below runs only after every month with rows has been claimed or waited for.
CREATE OR REPLACE FUNCTION rollup_and_prune_usage_days()
RETURNS trigger AS $$
DECLARE
  this_month DATE := date_trunc('month', NOW() AT TIME ZONE 'America/Sao_Paulo')::date;
  m DATE;
  claimed DATE;
BEGIN
  FOR m IN
    SELECT g::date
    FROM generate_series(
      (SELECT date_trunc('month', MIN(day)::timestamp) FROM usage_days),
      (this_month - INTERVAL '1 month'),
      INTERVAL '1 month'
    ) AS g
    ORDER BY 1
  LOOP
    CONTINUE WHEN NOT EXISTS (
      SELECT 1 FROM usage_days WHERE day >= m AND day < (m + INTERVAL '1 month')::date
    );

    claimed := NULL;
    INSERT INTO usage_rollup_months (month) VALUES (m)
    ON CONFLICT DO NOTHING
    RETURNING month INTO claimed;
    CONTINUE WHEN claimed IS NULL;

    INSERT INTO usage_monthly_codes (partner_brand_id, month, code, brand_id, partner_id, days_active, last_day)
    SELECT
      u.partner_brand_id, m, pb.code,
      (array_agg(u.brand_id ORDER BY u.day DESC))[1],
      (array_agg(u.partner_id ORDER BY u.day DESC))[1],
      COUNT(DISTINCT u.day), MAX(u.day)
    FROM usage_days u
    JOIN partner_brands pb ON pb.id = u.partner_brand_id
    WHERE u.day >= m AND u.day < (m + INTERVAL '1 month')::date
    GROUP BY u.partner_brand_id, pb.code
    ON CONFLICT DO NOTHING;

    INSERT INTO usage_monthly_places (
      partner_brand_id, month, code, brand_id, partner_id, geo_city, geo_state,
      days_active, state_days_active, last_day
    )
    SELECT
      c.partner_brand_id, m, c.code, c.brand_id, c.partner_id, c.geo_city, c.geo_state,
      c.days_active, s.state_days, c.last_day
    FROM (
      SELECT
        u.partner_brand_id, pb.code,
        (array_agg(u.brand_id ORDER BY u.day DESC))[1] AS brand_id,
        (array_agg(u.partner_id ORDER BY u.day DESC))[1] AS partner_id,
        u.geo_city, u.geo_state,
        COUNT(DISTINCT u.day)::int AS days_active, MAX(u.day) AS last_day
      FROM usage_days u
      JOIN partner_brands pb ON pb.id = u.partner_brand_id
      WHERE u.day >= m AND u.day < (m + INTERVAL '1 month')::date
      GROUP BY u.partner_brand_id, pb.code, u.geo_city, u.geo_state
    ) c
    JOIN (
      SELECT u.partner_brand_id, u.geo_state, COUNT(DISTINCT u.day)::int AS state_days
      FROM usage_days u
      WHERE u.day >= m AND u.day < (m + INTERVAL '1 month')::date
      GROUP BY u.partner_brand_id, u.geo_state
    ) s ON s.partner_brand_id = c.partner_brand_id AND s.geo_state = c.geo_state
    ON CONFLICT DO NOTHING;
  END LOOP;

  DELETE FROM usage_days
  WHERE day < ((NOW() AT TIME ZONE 'America/Sao_Paulo')::date - INTERVAL '6 months')::date;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Statement-level, like the login analytics prune: a batch backfill rolls up once, not per row.
CREATE TRIGGER trigger_rollup_and_prune_usage_days
AFTER INSERT ON usage_days
FOR EACH STATEMENT
EXECUTE FUNCTION rollup_and_prune_usage_days();
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TRIGGER IF EXISTS trigger_rollup_and_prune_usage_days ON usage_days;
DROP FUNCTION IF EXISTS rollup_and_prune_usage_days();
DROP TABLE IF EXISTS usage_rollup_months;
DROP TABLE IF EXISTS usage_monthly_places;
DROP TABLE IF EXISTS usage_monthly_codes;
DROP TABLE IF EXISTS usage_days;
-- +goose StatementEnd
