package partnerbrands

import (
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// The plate is the only thing standing between a light wordmark and an invisible
// logo, so it has to survive every hop from row to wire.
func TestLogoPlateSurvivesRowToResponse(t *testing.T) {
	rows := []sqlc.ListPartnerBrandsRow{
		{ID: uuid.New(), Name: "Sementes Germano Golden", Code: "5555", LogoPlate: "dark"},
	}

	models := FromListAllRows(rows)
	if models[0].LogoPlate != "dark" {
		t.Fatalf("FromListAllRows dropped the plate: got %q, want %q", models[0].LogoPlate, "dark")
	}

	if got := ToResponse(models[0]).LogoPlate; got != "dark" {
		t.Errorf("ToResponse dropped the plate: got %q, want %q", got, "dark")
	}
}

// The update path reads the existing brand through this row and carries every
// field the request omitted, so a drop here silently resets the plate to light.
func TestLogoPlateSurvivesGetByIDRow(t *testing.T) {
	row := sqlc.GetPartnerBrandByIDRow{ID: uuid.New(), Name: "Sementes Germano Golden", LogoPlate: "dark"}

	if got := FromGetByIDRow(row).LogoPlate; got != "dark" {
		t.Errorf("FromGetByIDRow dropped the plate: got %q, want %q", got, "dark")
	}
}

func TestLogoPlateSurvivesGetByCodeRow(t *testing.T) {
	row := sqlc.GetPartnerBrandByCodeRow{ID: uuid.New(), Code: "5555", LogoPlate: "dark"}

	if got := FromGetByCodeRow(row).LogoPlate; got != "dark" {
		t.Errorf("FromGetByCodeRow dropped the plate: got %q, want %q", got, "dark")
	}
}
