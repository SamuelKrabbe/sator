-- +goose Up
-- +goose StatementBegin
CREATE TABLE pms_sets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE pms_set_values (
    pms_set_id UUID NOT NULL REFERENCES pms_sets(id) ON DELETE CASCADE,
    cultivar_id UUID NOT NULL REFERENCES cultivars(id) ON DELETE CASCADE,
    pms NUMERIC(10,3) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (pms_set_id, cultivar_id)
);

CREATE TABLE brand_standards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_brand_id UUID NOT NULL REFERENCES partner_brands(id) ON DELETE CASCADE,
    pms_set_id UUID NOT NULL REFERENCES pms_sets(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (partner_brand_id, name)
);

CREATE INDEX idx_brand_standards_partner_brand_id ON brand_standards(partner_brand_id);
CREATE INDEX idx_brand_standards_pms_set_id ON brand_standards(pms_set_id);
CREATE INDEX idx_pms_set_values_cultivar_id ON pms_set_values(cultivar_id);
-- +goose StatementEnd

-- +goose StatementBegin
DO $$
DECLARE
    b RECORD;
    actor UUID;
    set_a UUID;
    set_b UUID;
    name_a TEXT;
    name_b TEXT;
BEGIN
    SELECT COALESCE((SELECT id FROM users ORDER BY created_at LIMIT 1),
                    '00000000-0000-0000-0000-000000000000'::uuid) INTO actor;

    FOR b IN
        SELECT pb.id, p.name AS partner_name
        FROM partner_brands pb
        JOIN partners p ON p.id = pb.partner_id
    LOOP
        IF b.partner_name ILIKE '%basso%' THEN
            name_a := 'Podium';
            name_b := 'Golden';
        ELSE
            name_a := 'Revestida';
            name_b := 'Grafitada';
        END IF;

        INSERT INTO pms_sets (created_by, updated_by) VALUES (actor, actor) RETURNING id INTO set_a;
        INSERT INTO pms_sets (created_by, updated_by) VALUES (actor, actor) RETURNING id INTO set_b;

        INSERT INTO pms_set_values (pms_set_id, cultivar_id, pms)
        SELECT set_a, c.id, c.pms_podium::numeric FROM cultivars c
        WHERE c.pms_podium ~ '^[0-9]+(\.[0-9]+)?$' AND c.pms_podium::numeric <> 0;

        INSERT INTO pms_set_values (pms_set_id, cultivar_id, pms)
        SELECT set_b, c.id, c.pms_golden::numeric FROM cultivars c
        WHERE c.pms_golden ~ '^[0-9]+(\.[0-9]+)?$' AND c.pms_golden::numeric <> 0;

        INSERT INTO brand_standards (partner_brand_id, pms_set_id, name, created_by, updated_by)
        VALUES (b.id, set_a, name_a, actor, actor),
               (b.id, set_b, name_b, actor, actor);
    END LOOP;
END $$;
-- +goose StatementEnd

-- +goose StatementBegin
ALTER TABLE cultivars DROP COLUMN pms_podium, DROP COLUMN pms_golden;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE cultivars
    ADD COLUMN pms_golden TEXT NOT NULL DEFAULT '0.0',
    ADD COLUMN pms_podium TEXT NOT NULL DEFAULT '0.0';

DROP TABLE brand_standards;
DROP TABLE pms_set_values;
DROP TABLE pms_sets;
-- +goose StatementEnd
