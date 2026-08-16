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
	list      []sqlc.ListPartnerBrandsRow
	breakdown []sqlc.GetLoginAnalyticsBreakdownRow
	gotParams sqlc.GetLoginAnalyticsBreakdownParams
}

func (f *fakeBrandQuerier) ListPartnerBrands(_ context.Context) ([]sqlc.ListPartnerBrandsRow, error) {
	return f.list, nil
}

func (f *fakeBrandQuerier) GetLoginAnalyticsBreakdown(
	_ context.Context, params sqlc.GetLoginAnalyticsBreakdownParams,
) ([]sqlc.GetLoginAnalyticsBreakdownRow, error) {
	f.gotParams = params
	return f.breakdown, nil
}

func ptr(s string) *string { return &s }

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

func TestGetLoginAnalyticsBreakdown_ReturnsMappedRows(t *testing.T) {
	brandID := uuid.New()
	q := &fakeBrandQuerier{breakdown: []sqlc.GetLoginAnalyticsBreakdownRow{
		{
			Browser: ptr("Chrome"), Os: ptr("Android"), DeviceType: ptr("mobile"),
			GeoCountry: ptr("Brazil"), GeoState: ptr("SP"), GeoCity: ptr("São Paulo"),
			EventCount: 3,
		},
	}}
	s := newTestBrandService(q)

	got, err := s.GetLoginAnalyticsBreakdown(context.Background(), brandID)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if q.gotParams.SubjectID != brandID || q.gotParams.SubjectType != "partner_brand" {
		t.Errorf("unexpected query params: %+v", q.gotParams)
	}
	if len(got) != 1 {
		t.Fatalf("expected 1 row, got %d", len(got))
	}
	if got[0].Browser != "Chrome" || got[0].GeoCity != "São Paulo" || got[0].EventCount != 3 {
		t.Errorf("unexpected result: %+v", got[0])
	}
}

// NULL columns are the normal shape for a login whose geo lookup was
// unavailable, so they must map to empty strings rather than panic.
func TestGetLoginAnalyticsBreakdown_NullColumnsBecomeEmptyStrings(t *testing.T) {
	q := &fakeBrandQuerier{breakdown: []sqlc.GetLoginAnalyticsBreakdownRow{
		{Browser: ptr("Firefox"), EventCount: 1},
	}}
	s := newTestBrandService(q)

	got, err := s.GetLoginAnalyticsBreakdown(context.Background(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got[0].GeoCity != "" || got[0].Os != "" || got[0].DeviceType != "" {
		t.Errorf("expected empty strings for NULL columns, got %+v", got[0])
	}
}

func TestCodeChanged(t *testing.T) {
	cases := []struct {
		name      string
		existing  string
		requested *string
		want      bool
	}{
		{"field omitted", "1111", nil, false},
		{"same code resent", "1111", ptr("1111"), false},
		{"code replaced", "1111", ptr("2222"), true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := codeChanged(tc.existing, tc.requested); got != tc.want {
				t.Errorf("codeChanged(%q, %v) = %v, want %v", tc.existing, tc.requested, got, tc.want)
			}
		})
	}
}
