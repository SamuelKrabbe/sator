package partner

import (
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// Every partner projection is its own generated row type, so the plate has to be
// carried five times over — a miss in any one silently repaints that view white.
func TestLogoPlateSurvivesEveryPartnerProjection(t *testing.T) {
	id := uuid.New()

	if got := FromDB(sqlc.Partner{ID: id, LogoPlate: "dark"}).LogoPlate; got != "dark" {
		t.Errorf("FromDB dropped the plate: got %q, want %q", got, "dark")
	}
	if got := FromIDRow(sqlc.GetPartnerByIDRow{ID: id, LogoPlate: "dark"}).LogoPlate; got != "dark" {
		t.Errorf("FromIDRow dropped the plate: got %q, want %q", got, "dark")
	}
	if got := FromSlugRow(sqlc.GetPartnerBySlugRow{ID: id, LogoPlate: "dark"}).LogoPlate; got != "dark" {
		t.Errorf("FromSlugRow dropped the plate: got %q, want %q", got, "dark")
	}

	models := FromListRows([]sqlc.ListPartnersRow{{ID: id, LogoPlate: "dark"}})
	if got := models[0].LogoPlate; got != "dark" {
		t.Errorf("FromListRows dropped the plate: got %q, want %q", got, "dark")
	}
	if got := ToResponse(models[0]).LogoPlate; got != "dark" {
		t.Errorf("ToResponse dropped the plate: got %q, want %q", got, "dark")
	}

	withBrands := FromListWithBrandsRows([]sqlc.ListPartnersWithBrandsRow{{ID: id, LogoPlate: "dark"}})
	if got := withBrands[0].Partner.LogoPlate; got != "dark" {
		t.Errorf("FromListWithBrandsRows dropped the plate: got %q, want %q", got, "dark")
	}
}
