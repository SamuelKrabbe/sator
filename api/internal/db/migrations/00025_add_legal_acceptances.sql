-- +goose Up
-- +goose StatementBegin

-- Art. 8 § 2 of the LGPD puts the burden of proving acceptance on the
-- controller. localStorage cannot discharge it: the subject controls it, it is
-- cleared with site data and it never reaches us.
CREATE TABLE legal_acceptances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id UUID NOT NULL,
    subject_type VARCHAR(50) NOT NULL,
    document_version TEXT NOT NULL,
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One record per subject per version: the first acceptance is the one that
-- matters, so a re-submit must not overwrite its timestamp or add a duplicate.
CREATE UNIQUE INDEX legal_acceptances_subject_version
    ON legal_acceptances(subject_id, subject_type, document_version);

-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS legal_acceptances_subject_version;
DROP TABLE IF EXISTS legal_acceptances;
-- +goose StatementEnd
