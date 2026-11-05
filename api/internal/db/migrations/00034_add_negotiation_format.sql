-- +goose Up
-- +goose StatementBegin
-- Um resumo é a cotação em texto compartilhada ou copiada em vez de um PDF. As linhas existentes
-- são todas PDF; o default sai para todo insert informar o formato.
ALTER TABLE negotiations ADD COLUMN format TEXT NOT NULL DEFAULT 'pdf';
ALTER TABLE negotiations ALTER COLUMN format DROP DEFAULT;

-- 'copied' só existe para resumo e 'downloaded' só para PDF, então o par é checado junto.
ALTER TABLE negotiations DROP CONSTRAINT negotiations_delivery_check;
ALTER TABLE negotiations ADD CONSTRAINT negotiations_format_delivery_check CHECK (
    (format = 'pdf' AND delivery IN ('shared', 'downloaded'))
    OR (format = 'summary' AND delivery IN ('shared', 'copied'))
);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
-- O schema antigo não tem resumos, e as entregas 'copied' deles quebrariam o check.
DELETE FROM negotiations WHERE format <> 'pdf';
ALTER TABLE negotiations DROP CONSTRAINT negotiations_format_delivery_check;
ALTER TABLE negotiations ADD CONSTRAINT negotiations_delivery_check CHECK (delivery IN ('shared', 'downloaded'));
ALTER TABLE negotiations DROP COLUMN format;
-- +goose StatementEnd
