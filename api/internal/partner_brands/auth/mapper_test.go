package partnerauth

import (
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// The app branches on this flag to decide whether to fetch BRS standards at all,
// so losing it in a mapper would silently restore the extra round trip.
func TestCanSellBrsSurvivesTheLoginMapper(t *testing.T) {
	row := sqlc.GetPartnerBrandByCodeRow{ID: uuid.New(), PartnerID: uuid.New(), LogoImageID: uuid.New(), CanSellBrs: true}

	got := ToAuthBrandResponse(FromGetPartnerBrandByCodeRowToAuthBrandModel(row))

	if !got.CanSellBrs {
		t.Fatal("can_sell_brs was dropped between the login row and the response")
	}
}

func TestCanSellBrsSurvivesTheSessionMapper(t *testing.T) {
	row := sqlc.GetPartnerBrandByIDRow{ID: uuid.New(), PartnerID: uuid.New(), LogoImageID: uuid.New(), CanSellBrs: false}

	got := ToAuthBrandResponse(FromGetPartnerBrandByIDRowToAuthBrandModel(row))

	if got.CanSellBrs {
		t.Fatal("can_sell_brs was invented between the session row and the response")
	}
}
