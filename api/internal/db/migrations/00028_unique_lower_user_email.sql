-- +goose Up
-- +goose StatementBegin
-- Logins match the address case-insensitively, so two rows that differ only by
-- case would make a lookup ambiguous. A collision already in production must not
-- fail this migration at startup: warn and leave the index off, the service check
-- still refuses new ones.
DO $$
DECLARE
    collisions integer;
BEGIN
    SELECT count(*) INTO collisions
    FROM (
        SELECT 1 FROM users GROUP BY lower(email) HAVING count(*) > 1
    ) AS dup;

    IF collisions > 0 THEN
        RAISE WARNING 'users_email_lower_key skipped: % email address(es) collide when compared case-insensitively', collisions;
    ELSE
        CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_key ON users (lower(email));
    END IF;
END
$$;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS users_email_lower_key;
-- +goose StatementEnd
