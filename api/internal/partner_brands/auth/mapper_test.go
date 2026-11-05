package partnerauth

import (
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// O app decide por esta flag se busca os padrões BRS, então perdê-la num mapper
// traria de volta, em silêncio, a ida e volta extra.
func TestCanSellBrsSurvivesTheLoginMapper(t *testing.T) {
	row := sqlc.GetBrandSessionByCodeRow{ID: uuid.New(), PartnerID: uuid.New(), LogoImageID: uuid.New(), CanSellBrs: true}

	got := ToAuthBrandResponse(FromBrandSessionByCodeRow(row))

	if !got.CanSellBrs {
		t.Fatal("can_sell_brs was dropped between the login row and the response")
	}
}

func TestCanSellBrsSurvivesTheSessionMapper(t *testing.T) {
	row := sqlc.GetBrandSessionByIDRow{ID: uuid.New(), PartnerID: uuid.New(), LogoImageID: uuid.New(), CanSellBrs: false}

	got := ToAuthBrandResponse(FromBrandSessionByIDRow(row))

	if got.CanSellBrs {
		t.Fatal("can_sell_brs was invented between the session row and the response")
	}
}

// app/ pinta o logo da marca da sessão nesta placa; sem ela toda marca cai
// em light e um wordmark claro continua invisível.
func TestAuthBrandCarriesTheLogoPlate(t *testing.T) {
	byCode := FromBrandSessionByCodeRow(
		sqlc.GetBrandSessionByCodeRow{ID: uuid.New(), LogoPlate: "dark"},
	)
	if byCode.LogoPlate != "dark" {
		t.Errorf("login row dropped the plate: got %q, want %q", byCode.LogoPlate, "dark")
	}

	byID := FromBrandSessionByIDRow(
		sqlc.GetBrandSessionByIDRow{ID: uuid.New(), LogoPlate: "dark"},
	)
	if byID.LogoPlate != "dark" {
		t.Errorf("/auth/me row dropped the plate: got %q, want %q", byID.LogoPlate, "dark")
	}

	if got := ToAuthBrandResponse(byID).LogoPlate; got != "dark" {
		t.Errorf("response dropped the plate: got %q, want %q", got, "dark")
	}
}

// A sessão do revendedor lê a marca pelo código, então o id do produto precisa sobreviver
// às duas linhas, ou app/ não sabe que marca vende.
func TestBrandIDSurvivesBothMappers(t *testing.T) {
	brandID := uuid.New()
	if got := FromBrandSessionByCodeRow(sqlc.GetBrandSessionByCodeRow{BrandID: brandID}).BrandID; got != brandID {
		t.Errorf("login row dropped the brand id: got %v", got)
	}
	if got := FromBrandSessionByIDRow(sqlc.GetBrandSessionByIDRow{BrandID: brandID}).BrandID; got != brandID {
		t.Errorf("/auth/me row dropped the brand id: got %v", got)
	}
	if got := ToAuthBrandResponse(AuthBrandModel{BrandID: brandID}).BrandID; got != brandID.String() {
		t.Errorf("response dropped the brand id: got %q", got)
	}
}
