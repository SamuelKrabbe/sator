package brand

import (
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// The plate is the only thing standing between a light wordmark and an invisible
// logo, so it has to survive every hop from row to wire.
func TestLogoPlateSurvivesRowToResponse(t *testing.T) {
	rows := []sqlc.ListBrandsRow{
		{ID: uuid.New(), Name: "Sementes Germano Golden", LogoPlate: "dark"},
	}

	models := FromListRows(rows)
	if models[0].LogoPlate != "dark" {
		t.Fatalf("FromListRows dropped the plate: got %q, want %q", models[0].LogoPlate, "dark")
	}

	if got := ToResponse(models[0]).LogoPlate; got != "dark" {
		t.Errorf("ToResponse dropped the plate: got %q, want %q", got, "dark")
	}
}

// The update path reads the existing brand through this row and carries every
// field the request omitted, so a drop here silently resets the plate to light.
func TestLogoPlateSurvivesGetByIDRow(t *testing.T) {
	row := sqlc.GetBrandByIDRow{ID: uuid.New(), Name: "Sementes Germano Golden", LogoPlate: "dark"}

	if got := FromGetByIDRow(row).LogoPlate; got != "dark" {
		t.Errorf("FromGetByIDRow dropped the plate: got %q, want %q", got, "dark")
	}
}

func TestLogoPlateSurvivesCreateOrUpdateRow(t *testing.T) {
	if got := FromRow(sqlc.Brand{ID: uuid.New(), LogoPlate: "dark"}).LogoPlate; got != "dark" {
		t.Errorf("FromRow dropped the plate: got %q, want %q", got, "dark")
	}
}
