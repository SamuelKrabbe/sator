-- +goose Up
-- +goose StatementBegin

-- Seis meses é piso e teto: o art. 15 do Marco Civil (Lei 12.965/2014) obriga a guardar
-- os logs de acesso por esse prazo, e a necessidade da LGPD impede guardar identificáveis por mais.
CREATE INDEX IF NOT EXISTS idx_login_analytics_events_created_at
    ON login_analytics_events(created_at);

CREATE OR REPLACE FUNCTION prune_login_analytics_events()
RETURNS trigger AS $$
BEGIN
  DELETE FROM login_analytics_events
  WHERE created_at < NOW() - INTERVAL '6 months';
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Por instrução, ao contrário do trigger de events: logins inserem uma linha por vez, e
-- assim um backfill em lote não roda o delete uma vez por linha.
CREATE TRIGGER trigger_prune_login_analytics_events
AFTER INSERT ON login_analytics_events
FOR EACH STATEMENT
EXECUTE FUNCTION prune_login_analytics_events();

-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TRIGGER IF EXISTS trigger_prune_login_analytics_events ON login_analytics_events;
DROP FUNCTION IF EXISTS prune_login_analytics_events();
DROP INDEX IF EXISTS idx_login_analytics_events_created_at;
-- +goose StatementEnd
