-- +goose Up
-- A test code signs in only inside a window staff open from the console, and the login
-- closes it: a leaked test code would otherwise be a session no report shows.
ALTER TABLE partner_brands ADD COLUMN login_unlocked_until TIMESTAMPTZ;

-- +goose Down
ALTER TABLE partner_brands DROP COLUMN login_unlocked_until;
