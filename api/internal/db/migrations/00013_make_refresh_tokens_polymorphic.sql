-- +goose Up
-- +goose StatementBegin
ALTER TABLE refresh_tokens DROP CONSTRAINT IF EXISTS refresh_tokens_user_id_fkey;
ALTER TABLE refresh_tokens RENAME COLUMN user_id TO subject_id;
ALTER TABLE refresh_tokens ADD COLUMN subject_type VARCHAR(50) NOT NULL DEFAULT 'user';
CREATE INDEX idx_refresh_tokens_subject ON refresh_tokens(subject_id, subject_type);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS idx_refresh_tokens_subject;
DELETE FROM refresh_tokens WHERE subject_type != 'user';
ALTER TABLE refresh_tokens DROP COLUMN IF EXISTS subject_type;
ALTER TABLE refresh_tokens RENAME COLUMN subject_id TO user_id;
ALTER TABLE refresh_tokens 
    ADD CONSTRAINT refresh_tokens_user_id_fkey 
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
-- +goose StatementEnd
