package brand

import (
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// A placa é o que separa um logotipo claro de um logo invisível, então tem de
// sobreviver a cada passo da linha até o wire.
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

// O update lê a marca existente por esta linha e carrega cada campo omitido no
// request; perder a placa aqui a volta para light em silêncio.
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
