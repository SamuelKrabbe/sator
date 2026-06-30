-- +goose Up
-- +goose StatementBegin
DROP INDEX IF EXISTS idx_events_entity;

ALTER TABLE events DROP COLUMN IF EXISTS payload;
ALTER TABLE events DROP COLUMN IF EXISTS entity_id;

ALTER TABLE users DROP COLUMN IF EXISTS deleted_at;
DROP INDEX IF EXISTS idx_partners_not_deleted;
ALTER TABLE partners DROP COLUMN IF EXISTS deleted_at;

CREATE OR REPLACE FUNCTION prune_old_events()
RETURNS trigger AS $$
BEGIN
  DELETE FROM events
  WHERE id IN (
    SELECT id FROM events
    ORDER BY id DESC
    OFFSET 100
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_prune_events
AFTER INSERT ON events
FOR EACH ROW
EXECUTE FUNCTION prune_old_events();

-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
-- Note: Reversing this completely to a clean "Down" state is destructive to structural alignment.
-- If you need to roll back, a fresh database initialization or backup restoration is recommended.
DROP TRIGGER IF EXISTS trigger_prune_events ON events;
DROP FUNCTION IF EXISTS prune_old_events();
-- +goose StatementEnd
