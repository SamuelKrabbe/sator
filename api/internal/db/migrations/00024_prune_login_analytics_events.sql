-- +goose Up
-- +goose StatementBegin

-- Six months is both the floor and the ceiling here: art. 15 of the Marco Civil
-- (Lei 12.965/2014) obliges us to keep application access logs that long, and
-- the LGPD's necessity principle stops us keeping identifiable ones longer.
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

-- Statement-level, unlike the events trigger: logins insert one row at a time,
-- and this way a batch backfill does not run the delete once per row.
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
