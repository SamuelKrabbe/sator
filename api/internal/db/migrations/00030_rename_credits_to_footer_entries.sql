-- +goose Up
-- +goose StatementBegin
-- "Credits" read as money in Portuguese; the rows are the companies shown in the footer.
ALTER TABLE credits RENAME TO footer_entries;
ALTER TABLE footer_entries RENAME CONSTRAINT credits_pkey TO footer_entries_pkey;
ALTER TABLE footer_entries RENAME CONSTRAINT credits_partner_id_fkey TO footer_entries_partner_id_fkey;
ALTER TABLE footer_entries RENAME CONSTRAINT credits_logo_image_id_fkey TO footer_entries_logo_image_id_fkey;
ALTER TABLE footer_entries RENAME CONSTRAINT credits_logo_plate_check TO footer_entries_logo_plate_check;
ALTER TABLE footer_entries RENAME CONSTRAINT credits_partner_id_key TO footer_entries_partner_id_key;
ALTER TABLE footer_entries RENAME CONSTRAINT credits_position_key TO footer_entries_position_key;
ALTER TABLE footer_entries RENAME CONSTRAINT credits_shape_check TO footer_entries_shape_check;
ALTER INDEX idx_credits_logo_image_id RENAME TO idx_footer_entries_logo_image_id;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER INDEX idx_footer_entries_logo_image_id RENAME TO idx_credits_logo_image_id;
ALTER TABLE footer_entries RENAME CONSTRAINT footer_entries_shape_check TO credits_shape_check;
ALTER TABLE footer_entries RENAME CONSTRAINT footer_entries_position_key TO credits_position_key;
ALTER TABLE footer_entries RENAME CONSTRAINT footer_entries_partner_id_key TO credits_partner_id_key;
ALTER TABLE footer_entries RENAME CONSTRAINT footer_entries_logo_plate_check TO credits_logo_plate_check;
ALTER TABLE footer_entries RENAME CONSTRAINT footer_entries_logo_image_id_fkey TO credits_logo_image_id_fkey;
ALTER TABLE footer_entries RENAME CONSTRAINT footer_entries_partner_id_fkey TO credits_partner_id_fkey;
ALTER TABLE footer_entries RENAME CONSTRAINT footer_entries_pkey TO credits_pkey;
ALTER TABLE footer_entries RENAME TO credits;
-- +goose StatementEnd
