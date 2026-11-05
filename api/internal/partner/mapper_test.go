package partner

import (
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// Cada projeção de parceiro é um tipo de linha gerado próprio, então a placa passa
// cinco vezes; faltar em qualquer uma repinta aquela tela de branco em silêncio.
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
}
