-- +goose Up
-- +goose StatementBegin
DROP INDEX IF EXISTS idx_events_entity;

ALTER TABLE events DROP COLUMN IF EXISTS payload;
ALTER TABLE events DROP COLUMN IF EXISTS entity_id;
ALTER TABLE events DROP CONSTRAINT IF EXISTS events_created_by_fkey;

ALTER TABLE users DROP COLUMN IF EXISTS deleted_at;
DROP INDEX IF EXISTS idx_partners_not_deleted;
ALTER TABLE partners DROP COLUMN IF EXISTS deleted_at;

CREATE OR REPLACE FUNCTION prune_old_events()
RETURNS trigger AS $$
BEGIN
  DELETE FROM events
  WHERE id <= (
    SELECT id FROM events
    ORDER BY id DESC
    OFFSET 100 LIMIT 1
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
DROP TRIGGER IF EXISTS trigger_prune_events ON events;
DROP FUNCTION IF EXISTS prune_old_events();

ALTER TABLE partners ADD COLUMN deleted_at TIMESTAMPTZ;
CREATE INDEX idx_partners_not_deleted ON partners(deleted_at) WHERE deleted_at IS NULL;

ALTER TABLE users ADD COLUMN deleted_at TIMESTAMPTZ;

ALTER TABLE events
ADD CONSTRAINT events_created_by_fkey
FOREIGN KEY (created_by)
REFERENCES users(id);
ALTER TABLE events ADD COLUMN entity_id UUID;
ALTER TABLE events ADD COLUMN payload JSONB;

CREATE INDEX idx_events_entity ON events (entity, entity_id);
-- +goose StatementEnd
