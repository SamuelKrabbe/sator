-- +goose Up
-- +goose StatementBegin

-- O art. 8º § 2º da LGPD põe no controlador o ônus de provar o consentimento. localStorage
-- não serve: o titular o controla, ele some ao limpar dados do site e nunca chega a nós.
CREATE TABLE legal_acceptances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id UUID NOT NULL,
    subject_type VARCHAR(50) NOT NULL,
    document_version TEXT NOT NULL,
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Um registro por titular por versão: vale o primeiro aceite, então um reenvio não pode
-- sobrescrever o horário nem duplicar.
CREATE UNIQUE INDEX legal_acceptances_subject_version
    ON legal_acceptances(subject_id, subject_type, document_version);

-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS legal_acceptances_subject_version;
DROP TABLE IF EXISTS legal_acceptances;
-- +goose StatementEnd
