//go:build integration

package testutil

import (
	"testing"

	"github.com/pressly/goose/v3"
)

var oldDetailsColumns = []string{
	"growth_form_pt", "growth_form_en", "growth_form_es", "growth_form_source_lang",
	"usage_pt", "usage_en", "usage_es", "usage_source_lang",
	"height_cm", "rainfall_min_mm", "dry_matter_protein_percent", "forage_production_ton_ms_ha_year",
	"ind_soil_fertility", "ind_digestibility", "ind_palatability",
	"ind_drought_tolerance", "ind_cold_tolerance", "ind_spittlebug_tolerance",
}

// Dropping the old columns must not touch the rows or the archive that now holds
// their only copy of the legacy values.
func TestMigration00040_DropsOldColumnsAndKeepsRowsAndArchive(t *testing.T) {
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
		t.Fatalf("migrating to 39: %v", err)
	}
	if _, err := db.Exec(`UPDATE cultivar_details SET uses = '{pastejo}', fertility_requirement = 4, source = 'embrapa'`); err != nil {
		t.Fatalf("filling the new columns: %v", err)
	}
	for _, col := range oldDetailsColumns {
		if n := scalar[int](t, db, `SELECT COUNT(*) FROM information_schema.columns
			WHERE table_name = 'cultivar_details' AND column_name = $1`, col); n != 1 {
			t.Fatalf("precondition: %s should still exist at 39", col)
		}
	}

	if err := goose.UpTo(db, MigrationsDir(), 40); err != nil {
		t.Fatalf("migrating up: %v", err)
	}
	for _, col := range oldDetailsColumns {
		if n := scalar[int](t, db, `SELECT COUNT(*) FROM information_schema.columns
			WHERE table_name = 'cultivar_details' AND column_name = $1`, col); n != 0 {
			t.Errorf("%s survived the migration", col)
		}
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM cultivar_details
		WHERE cultivar_id = '00000000-0000-0000-0000-000000000001' AND growth_cycle = 'perene' AND sowing_depth_cm = '[2,4]'
		  AND uses = '{pastejo}' AND fertility_requirement = 4 AND source = 'embrapa'`); n != 1 {
		t.Fatal("the row and its kept and new columns must survive")
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM cultivar_details_archive
		WHERE record->>'growth_form_pt' = 'Touceira' AND (record->>'ind_soil_fertility')::int = 17`); n != 1 {
		t.Fatal("the archive must still hold the old values whole")
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM pg_indexes
		WHERE tablename = 'cultivar_details' AND indexname IN ('idx_details_height', 'idx_details_protein', 'idx_details_forage_prod')`); n != 0 {
		t.Fatal("the indexes on dropped columns must go with them")
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM pg_indexes
		WHERE tablename = 'cultivar_details' AND indexname = 'idx_details_sowing_depth'`); n != 1 {
		t.Fatal("the sowing depth index belongs to a kept column")
	}

	if err := goose.DownTo(db, MigrationsDir(), 39); err != nil {
		t.Fatalf("migrating down: %v", err)
	}
	for _, col := range oldDetailsColumns {
		if n := scalar[int](t, db, `SELECT COUNT(*) FROM information_schema.columns
			WHERE table_name = 'cultivar_details' AND column_name = $1`, col); n != 1 {
			t.Errorf("%s was not re-added by the down migration", col)
		}
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM cultivar_details
		WHERE growth_form_pt IS NULL AND ind_soil_fertility IS NULL AND growth_form_source_lang = 'pt' AND usage_source_lang = 'pt'`); n != 1 {
		t.Fatal("re-added columns start empty; the *_source_lang pair keeps its 'pt' default so a 5.29 image can scan it")
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM cultivar_details_archive`); n != 1 {
		t.Fatal("the archive must outlive the down migration")
	}
}
