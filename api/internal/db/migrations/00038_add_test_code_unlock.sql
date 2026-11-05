-- +goose Up
-- Código de teste só entra numa janela que o staff abre no console, e o login a fecha:
-- senão um código de teste vazado seria uma sessão que nenhum relatório mostra.
ALTER TABLE partner_brands ADD COLUMN login_unlocked_until TIMESTAMPTZ;

-- +goose Down
ALTER TABLE partner_brands DROP COLUMN login_unlocked_until;
