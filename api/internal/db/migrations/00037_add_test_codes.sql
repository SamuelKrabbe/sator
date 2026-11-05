-- +goose Up
-- +goose StatementBegin
-- O staff testa com códigos reais; relatórios excluem código de teste na leitura, então
-- marcar esconde o passado também, e desmarcar o traz de volta.
ALTER TABLE partner_brands ADD COLUMN is_test BOOLEAN NOT NULL DEFAULT false;

-- Todo store de relatório guarda as linhas de um código apagado desvinculadas, fora do alcance da
-- flag. As de código de teste vão junto. BEFORE, para as linhas ainda estarem vinculadas.
CREATE OR REPLACE FUNCTION purge_test_code_history()
RETURNS trigger AS $$
BEGIN
  DELETE FROM negotiations WHERE partner_brand_id = OLD.id;
  DELETE FROM usage_days WHERE partner_brand_id = OLD.id;
  DELETE FROM usage_monthly_codes WHERE partner_brand_id = OLD.id;
  DELETE FROM usage_monthly_places WHERE partner_brand_id = OLD.id;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_purge_test_code_history
BEFORE DELETE ON partner_brands
FOR EACH ROW WHEN (OLD.is_test)
EXECUTE FUNCTION purge_test_code_history();
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TRIGGER IF EXISTS trigger_purge_test_code_history ON partner_brands;
DROP FUNCTION IF EXISTS purge_test_code_history();
ALTER TABLE partner_brands DROP COLUMN is_test;
-- +goose StatementEnd
