-- +goose Up
-- +goose StatementBegin
CREATE TABLE login_analytics_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id UUID NOT NULL,
    subject_type VARCHAR(50) NOT NULL,
    ip TEXT,
    geo_city TEXT,
    geo_state TEXT,
    geo_country TEXT,
    browser TEXT,
    os TEXT,
    device_type TEXT,
    client_timezone TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_login_analytics_events_subject ON login_analytics_events(subject_id, subject_type);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS idx_login_analytics_events_subject;
DROP TABLE IF EXISTS login_analytics_events;
-- +goose StatementEnd
