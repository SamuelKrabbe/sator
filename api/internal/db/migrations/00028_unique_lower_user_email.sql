-- +goose Up
-- +goose StatementBegin
-- O login compara o endereço ignorando caixa, então duas linhas que só diferem na caixa tornam
-- a busca ambígua. Colisão já em produção não pode falhar a migration no boot: avisa e deixa
-- o índice de fora; a checagem do serviço ainda recusa novas.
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
