package partnerbrands

import (
	"context"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// fakeBrandQuerier implements sqlc.Querier via a nil embed (unimplemented
// methods panic loudly if hit) and overrides only the read path
// ListAllPartnerBrands uses.
type fakeBrandQuerier struct {
	sqlc.Querier
	list []sqlc.ListPartnerBrandsRow
}

func (f *fakeBrandQuerier) ListPartnerBrands(_ context.Context) ([]sqlc.ListPartnerBrandsRow, error) {
	return f.list, nil
}

func newTestBrandService(q *fakeBrandQuerier) *PartnerBrandService {
	return NewPartnerBrandService(nil, q, nil, nil)
}

func TestListAllPartnerBrands_Empty(t *testing.T) {
	s := newTestBrandService(&fakeBrandQuerier{})

	brands, err := s.ListAllPartnerBrands(context.Background())
	if err != nil {
		t.Fatalf("ListAllPartnerBrands: %v", err)
	}
	if len(brands) != 0 {
		t.Fatalf("expected 0 brands, got %d", len(brands))
	}
}

func TestListAllPartnerBrands(t *testing.T) {
	partnerA, partnerB := uuid.New(), uuid.New()
	q := &fakeBrandQuerier{list: []sqlc.ListPartnerBrandsRow{
		{ID: uuid.New(), PartnerID: partnerA, Name: "Nova Safra", Code: "1111", CanSellBrs: true},
		{ID: uuid.New(), PartnerID: partnerB, Name: "Ponto Alto", Code: "2222", IsDefaultBrsBrand: true},
	}}
	s := newTestBrandService(q)

	brands, err := s.ListAllPartnerBrands(context.Background())
	if err != nil {
		t.Fatalf("ListAllPartnerBrands: %v", err)
	}
	if len(brands) != 2 {
		t.Fatalf("expected 2 brands, got %d", len(brands))
	}
	if brands[0].PartnerID != partnerA || brands[0].Name != "Nova Safra" || !brands[0].CanSellBrs {
		t.Fatalf("mismatch on first brand: %+v", brands[0])
	}
	if brands[1].PartnerID != partnerB || !brands[1].IsDefaultBrsBrand {
		t.Fatalf("mismatch on second brand: %+v", brands[1])
	}
}
