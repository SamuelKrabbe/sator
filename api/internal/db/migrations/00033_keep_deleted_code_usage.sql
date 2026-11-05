-- +goose Up
-- +goose StatementBegin
-- As linhas brutas de um código apagado cascateavam antes de os meses abertos serem consolidados;
-- agora guardam o código como era no ping e só perdem o vínculo.
ALTER TABLE usage_days ADD COLUMN code TEXT;
UPDATE usage_days u SET code = pb.code FROM partner_brands pb WHERE pb.id = u.partner_brand_id;
ALTER TABLE usage_days ALTER COLUMN code SET NOT NULL;

ALTER TABLE usage_days DROP CONSTRAINT usage_days_pkey;
ALTER TABLE usage_days ALTER COLUMN partner_brand_id DROP NOT NULL;
ALTER TABLE usage_days DROP CONSTRAINT usage_days_partner_brand_id_fkey;
ALTER TABLE usage_days ADD CONSTRAINT usage_days_partner_brand_id_fkey
    FOREIGN KEY (partner_brand_id) REFERENCES partner_brands(id) ON DELETE SET NULL;
-- Unique, não chave: o código de uma linha desvinculada sumiu e não pinga mais, então o NULL nunca conflita.
CREATE UNIQUE INDEX idx_usage_days_code_device_day ON usage_days(partner_brand_id, device_id, day);

-- Meses antes do retornado podem ser reivindicados. Um dia de folga: um ping de pouco antes da
-- meia-noite de Brasília pode commitar após o primeiro ping do mês seguinte, e reivindicar é definitivo.
CREATE OR REPLACE FUNCTION usage_claim_horizon(at TIMESTAMPTZ)
RETURNS DATE AS $$
  SELECT date_trunc('month', (at AT TIME ZONE 'America/Sao_Paulo') - INTERVAL '1 day')::date;
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION rollup_and_prune_usage_days()
RETURNS trigger AS $$
DECLARE
  this_month DATE := usage_claim_horizon(NOW());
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
      u.partner_brand_id, m, COALESCE(pb.code, u.code),
      (array_agg(u.brand_id ORDER BY u.day DESC))[1],
      (array_agg(u.partner_id ORDER BY u.day DESC))[1],
      COUNT(DISTINCT u.day), MAX(u.day)
    FROM usage_days u
    LEFT JOIN partner_brands pb ON pb.id = u.partner_brand_id
    WHERE u.day >= m AND u.day < (m + INTERVAL '1 month')::date
    GROUP BY u.partner_brand_id, COALESCE(pb.code, u.code)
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
        u.partner_brand_id, COALESCE(pb.code, u.code) AS code,
        (array_agg(u.brand_id ORDER BY u.day DESC))[1] AS brand_id,
        (array_agg(u.partner_id ORDER BY u.day DESC))[1] AS partner_id,
        u.geo_city, u.geo_state,
        COUNT(DISTINCT u.day)::int AS days_active, MAX(u.day) AS last_day
      FROM usage_days u
      LEFT JOIN partner_brands pb ON pb.id = u.partner_brand_id
      WHERE u.day >= m AND u.day < (m + INTERVAL '1 month')::date
      GROUP BY u.partner_brand_id, COALESCE(pb.code, u.code), u.geo_city, u.geo_state
    ) c
    JOIN (
      SELECT u.partner_brand_id, COALESCE(pb.code, u.code) AS code, u.geo_state,
        COUNT(DISTINCT u.day)::int AS state_days
      FROM usage_days u
      LEFT JOIN partner_brands pb ON pb.id = u.partner_brand_id
      WHERE u.day >= m AND u.day < (m + INTERVAL '1 month')::date
      GROUP BY u.partner_brand_id, COALESCE(pb.code, u.code), u.geo_state
    ) s ON s.partner_brand_id IS NOT DISTINCT FROM c.partner_brand_id
       AND s.code = c.code AND s.geo_state = c.geo_state
    ON CONFLICT DO NOTHING;
  END LOOP;

  DELETE FROM usage_days
  WHERE day < ((NOW() AT TIME ZONE 'America/Sao_Paulo')::date - INTERVAL '6 months')::date;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Um rename leva todo store para o código novo, senão um código renomeado e depois apagado
-- aparece com uma chave por nome.
CREATE OR REPLACE FUNCTION usage_follow_code_rename()
RETURNS trigger AS $$
BEGIN
  UPDATE usage_days SET code = NEW.code WHERE partner_brand_id = NEW.id;
  UPDATE usage_monthly_codes SET code = NEW.code WHERE partner_brand_id = NEW.id;
  UPDATE usage_monthly_places SET code = NEW.code WHERE partner_brand_id = NEW.id;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_usage_follow_code_rename
AFTER UPDATE OF code ON partner_brands
FOR EACH ROW WHEN (OLD.code IS DISTINCT FROM NEW.code)
EXECUTE FUNCTION usage_follow_code_rename();
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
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

DROP TRIGGER IF EXISTS trigger_usage_follow_code_rename ON partner_brands;
DROP FUNCTION IF EXISTS usage_follow_code_rename();
DROP FUNCTION IF EXISTS usage_claim_horizon(TIMESTAMPTZ);

DELETE FROM usage_days WHERE partner_brand_id IS NULL;
DROP INDEX IF EXISTS idx_usage_days_code_device_day;
ALTER TABLE usage_days DROP CONSTRAINT usage_days_partner_brand_id_fkey;
ALTER TABLE usage_days ALTER COLUMN partner_brand_id SET NOT NULL;
ALTER TABLE usage_days ADD CONSTRAINT usage_days_partner_brand_id_fkey
    FOREIGN KEY (partner_brand_id) REFERENCES partner_brands(id) ON DELETE CASCADE;
ALTER TABLE usage_days ADD PRIMARY KEY (partner_brand_id, device_id, day);
ALTER TABLE usage_days DROP COLUMN code;
-- +goose StatementEnd
