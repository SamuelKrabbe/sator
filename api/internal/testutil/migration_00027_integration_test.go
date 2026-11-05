//go:build integration

package testutil

import (
	"database/sql"
	"testing"

	"github.com/pressly/goose/v3"
)

// O formato de produção em 00026: Basso é dono de Ponto Alto e Nova Safra; Sempre tem
// duas cópias delas com o próprio nome; Alvorada tem a própria marca.
func seedProductionShape(t *testing.T, db *sql.DB) {
	t.Helper()
	stmts := []string{
		`INSERT INTO images (id, storage_key, mime_type, width, height, hash) VALUES
		 ('00000000-0000-0000-0000-0000000000a1', 'a.png', 'image/png', 1, 1, 'ha'),
		 ('00000000-0000-0000-0000-0000000000a2', 'b.png', 'image/png', 1, 1, 'hb')`,
		`INSERT INTO users (id, email, password_hash) VALUES
		 ('00000000-0000-0000-0000-0000000000f1', 'staff@test.local', 'x')`,
		`INSERT INTO partners (id, name, slug, logo_image_id) VALUES
		 ('00000000-0000-0000-0000-0000000000b1', 'Basso', 'basso', '00000000-0000-0000-0000-0000000000a1'),
		 ('00000000-0000-0000-0000-0000000000b2', 'Sempre', 'sempre', '00000000-0000-0000-0000-0000000000a1'),
		 ('00000000-0000-0000-0000-0000000000b3', 'Alvorada', 'alvorada', '00000000-0000-0000-0000-0000000000a1')`,
		`INSERT INTO partner_brands (id, partner_id, name, code, logo_image_id, can_sell_brs, is_default_brs_brand, logo_plate) VALUES
		 ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Ponto Alto', '1111', '00000000-0000-0000-0000-0000000000a2', true, true, 'light'),
		 ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b1', 'Nova Safra', '2222', '00000000-0000-0000-0000-0000000000a2', true, false, 'dark'),
		 ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000b2', 'Sempre Ag Tech', '1010', '00000000-0000-0000-0000-0000000000a2', false, false, 'light'),
		 ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000b3', 'Albor', '3333', '00000000-0000-0000-0000-0000000000a2', false, false, 'light')`,
		`INSERT INTO pms_sets (id, created_by, updated_by) VALUES
		 ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1')`,
		`INSERT INTO brand_standards (id, partner_brand_id, pms_set_id, name, created_by, updated_by) VALUES
		 ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000d1', 'Incrustada', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1'),
		 ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000d1', 'Incrustada', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1')`,
		`INSERT INTO refresh_tokens (subject_id, subject_type, token_hash, expires_at) VALUES
		 ('00000000-0000-0000-0000-0000000000c3', 'partner_brand', 'live-sempre', now() + interval '1 day')`,
	}
	for _, s := range stmts {
		if _, err := db.Exec(s); err != nil {
			t.Fatalf("seeding: %v\n%s", err, s)
		}
	}
}

func scalar[T any](t *testing.T, db *sql.DB, query string, args ...any) T {
	t.Helper()
	var v T
	if err := db.QueryRow(query, args...).Scan(&v); err != nil {
		t.Fatalf("%s: %v", query, err)
	}
	return v
}

func TestMigration00027_SplitsProductsAndKeepsEveryId(t *testing.T) {
	db := SetupScratchAt(t, 26)
	seedProductionShape(t, db)

	if err := goose.UpTo(db, MigrationsDir(), 27); err != nil {
		t.Fatalf("migrating up: %v", err)
	}

	if n := scalar[int](t, db, `SELECT COUNT(*) FROM brands`); n != 4 {
		t.Fatalf("brands: got %d, want 4", n)
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM partner_brands WHERE brand_id <> id`); n != 0 {
		t.Fatalf("%d codes point at a brand other than their own id", n)
	}
	if plate := scalar[string](t, db, `SELECT logo_plate FROM brands WHERE id = '00000000-0000-0000-0000-0000000000c2'`); plate != "dark" {
		t.Fatalf("Nova Safra's plate did not carry over: %q", plate)
	}
	if def := scalar[string](t, db, `SELECT name FROM brands WHERE is_default_brs_brand`); def != "Ponto Alto" {
		t.Fatalf("default BRS brand: got %q", def)
	}
	// Os padrões agora resolvem via brands, com valores inalterados.
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM brand_standards bs JOIN brands b ON b.id = bs.brand_id`); n != 2 {
		t.Fatalf("standards joined to brands: got %d, want 2", n)
	}
	// O subject da sessão ativa ainda aponta para um código existente.
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM refresh_tokens rt JOIN partner_brands pb ON pb.id = rt.subject_id`); n != 1 {
		t.Fatalf("live refresh tokens resolving to a code: got %d, want 1", n)
	}
	for _, c := range []string{
		"partner_brands_code_key", "partner_brands_partner_id_fkey", "partner_brands_brand_id_fkey",
		"partner_brands_partner_brand_unique", "brand_standards_brand_id_fkey", "brands_default_brs_must_sell_brs",
	} {
		if n := scalar[int](t, db, `SELECT COUNT(*) FROM pg_constraint WHERE conname = $1`, c); n != 1 {
			t.Errorf("constraint %s: found %d", c, n)
		}
	}
	for _, col := range []string{"name", "logo_image_id", "logo_plate", "can_sell_brs", "is_default_brs_brand"} {
		n := scalar[int](t, db, `SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'partner_brands' AND column_name = $1`, col)
		if n != 0 {
			t.Errorf("partner_brands still has %s", col)
		}
	}
}

func TestMigration00027_DownRestoresOneToOneRows(t *testing.T) {
	db := SetupScratchAt(t, 26)
	seedProductionShape(t, db)
	if err := goose.UpTo(db, MigrationsDir(), 27); err != nil {
		t.Fatalf("migrating up: %v", err)
	}
	if err := goose.DownTo(db, MigrationsDir(), 26); err != nil {
		t.Fatalf("migrating down: %v", err)
	}
	if name := scalar[string](t, db, `SELECT name FROM partner_brands WHERE code = '2222'`); name != "Nova Safra" {
		t.Fatalf("Nova Safra's name after down: %q", name)
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM brand_standards WHERE partner_brand_id = '00000000-0000-0000-0000-0000000000c3'`); n != 1 {
		t.Fatalf("Sempre's standard after down: got %d, want 1", n)
	}
}

func TestMigration00027_DownRefusesOnceACodeIsMoved(t *testing.T) {
	db := SetupScratchAt(t, 26)
	seedProductionShape(t, db)
	if err := goose.UpTo(db, MigrationsDir(), 27); err != nil {
		t.Fatalf("migrating up: %v", err)
	}
	// O merge da cópia da Sempre no admin: 1010 agora vende a Nova Safra real.
	if _, err := db.Exec(`UPDATE partner_brands SET brand_id = '00000000-0000-0000-0000-0000000000c2' WHERE code = '1010'`); err != nil {
		t.Fatalf("moving the code: %v", err)
	}
	if err := goose.DownTo(db, MigrationsDir(), 26); err == nil {
		t.Fatal("down succeeded although a code sells another row's brand")
	}
}

func TestMigration00027_DownRefusesOnceABrandChangesOwner(t *testing.T) {
	db := SetupScratchAt(t, 26)
	seedProductionShape(t, db)
	if err := goose.UpTo(db, MigrationsDir(), 27); err != nil {
		t.Fatalf("migrating up: %v", err)
	}
	// PATCH /brands/{id} passando Nova Safra para Alvorada: o código de mesmo id fica com Basso.
	if _, err := db.Exec(`UPDATE brands SET partner_id = '00000000-0000-0000-0000-0000000000b3' WHERE id = '00000000-0000-0000-0000-0000000000c2'`); err != nil {
		t.Fatalf("changing the owner: %v", err)
	}
	if err := goose.DownTo(db, MigrationsDir(), 26); err == nil {
		t.Fatal("down succeeded although a brand changed owner")
	}
}
