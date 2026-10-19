-- +goose Up
-- +goose StatementBegin
-- Staff test with real codes; reports leave a test code out at read time, so marking one hides
-- its past too, and unmarking brings it back.
ALTER TABLE partner_brands ADD COLUMN is_test BOOLEAN NOT NULL DEFAULT false;

-- Every report store keeps a deleted code's rows unlinked, where the flag no longer reaches
-- them. A test code's rows go with it instead. BEFORE, so the rows are still linked.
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
