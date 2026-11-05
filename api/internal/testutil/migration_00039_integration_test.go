//go:build integration

package testutil

import (
	"testing"

	"github.com/pressly/goose/v3"
)

// Os valores legados nunca são convertidos, então o arquivo é o único registro deles
// quando uma versão futura apagar as colunas antigas.
func TestMigration00039_ArchivesEveryDetailsRowWhole(t *testing.T) {
	db := SetupScratchAt(t, 38)
	if _, err := db.Exec(`
		INSERT INTO users (id, name, email, password_hash) VALUES ('00000000-0000-0000-0000-0000000000aa', 'A', 'a@example.com', 'h');
		INSERT INTO cultivars (id, name, created_by, updated_by) VALUES
		    ('00000000-0000-0000-0000-000000000001', 'Marandu', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000aa');
		INSERT INTO cultivar_details (cultivar_id, growth_form_pt, ind_soil_fertility, sowing_depth_cm, growth_cycle, created_by, updated_by)
		VALUES ('00000000-0000-0000-0000-000000000001', 'Touceira', 17, '[2,4]', 'perene',
		        '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000aa');`,
	); err != nil {
		t.Fatalf("seeding: %v", err)
	}
	if err := goose.UpTo(db, MigrationsDir(), 39); err != nil {
		t.Fatalf("migrating up: %v", err)
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM cultivar_details_archive a JOIN cultivar_details d USING (id)
		WHERE a.record->>'growth_form_pt' = 'Touceira' AND (a.record->>'ind_soil_fertility')::int = 17`); n != 1 {
		t.Fatalf("archived rows: got %d, want the one row with its old values", n)
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM cultivar_details
		WHERE uses = '{}' AND growth_cycle = 'perene' AND sowing_depth_cm = '[2,4]' AND fertility_requirement IS NULL`); n != 1 {
		t.Fatal("the kept columns must keep their values and the new ones start empty")
	}
	if _, err := db.Exec(`UPDATE cultivar_details SET uses = '{pastejo,corte}'`); err == nil {
		t.Fatal("an unknown use must fail the CHECK")
	}
	if _, err := db.Exec(`UPDATE cultivar_details SET fertility_requirement = 6`); err == nil {
		t.Fatal("a scale value of 6 must fail the CHECK")
	}
	if err := goose.DownTo(db, MigrationsDir(), 38); err != nil {
		t.Fatalf("migrating down: %v", err)
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM cultivar_details WHERE growth_form_pt = 'Touceira' AND ind_soil_fertility = 17`); n != 1 {
		t.Fatal("the old values must survive the round trip")
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'cultivar_details_archive'`); n != 0 {
		t.Fatal("the archive survived the down migration")
	}
}
