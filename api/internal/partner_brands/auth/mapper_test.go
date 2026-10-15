package partnerauth

import (
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// The app branches on this flag to decide whether to fetch BRS standards at all,
// so losing it in a mapper would silently restore the extra round trip.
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

// app/ paints the session brand's logo on this plate; without it every brand
// falls back to light and a pale wordmark stays invisible where it started.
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

// The reseller's session reads the brand through the code, so the product id has to
// survive both rows or app/ cannot tell which brand it sells.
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
