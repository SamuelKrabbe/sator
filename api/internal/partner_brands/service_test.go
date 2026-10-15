package partnerbrands

import (
	"context"
	"errors"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
)

// Nil embed: any unstubbed method panics loudly. Only ListPartnerBrands is stubbed.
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
	return NewPartnerBrandService(nil, q, nil)
}

func TestListPartnerBrands_Empty(t *testing.T) {
	s := newTestBrandService(&fakeBrandQuerier{})

	brands, err := s.ListPartnerBrands(context.Background())
	if err != nil {
		t.Fatalf("ListPartnerBrands: %v", err)
	}
	if len(brands) != 0 {
		t.Fatalf("expected 0 brands, got %d", len(brands))
	}
}

func TestListPartnerBrands(t *testing.T) {
	partnerA, partnerB := uuid.New(), uuid.New()
	brandA, brandB := uuid.New(), uuid.New()
	q := &fakeBrandQuerier{list: []sqlc.ListPartnerBrandsRow{
		{ID: uuid.New(), PartnerID: partnerA, BrandID: brandA, Code: "1111", ActiveSessions: 2},
		{ID: uuid.New(), PartnerID: partnerB, BrandID: brandB, Code: "2222"},
	}}
	s := newTestBrandService(q)

	brands, err := s.ListPartnerBrands(context.Background())
	if err != nil {
		t.Fatalf("ListPartnerBrands: %v", err)
	}
	if len(brands) != 2 {
		t.Fatalf("expected 2 brands, got %d", len(brands))
	}
	if brands[0].PartnerID != partnerA || brands[0].BrandID != brandA || brands[0].Code != "1111" || brands[0].ActiveSessions != 2 {
		t.Fatalf("mismatch on first code: %+v", brands[0])
	}
	if brands[1].PartnerID != partnerB || brands[1].BrandID != brandB {
		t.Fatalf("mismatch on second code: %+v", brands[1])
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

func TestClassifyWriteError(t *testing.T) {
	cases := map[string]error{
		"partner_brands_code_key":             myerrors.ErrBrandCodeUnavailable,
		"partner_brands_partner_brand_unique": myerrors.ErrPartnerBrandExists,
		"partner_brands_partner_id_fkey":      myerrors.ErrPartnerNotFound,
		"partner_brands_brand_id_fkey":        myerrors.ErrBrandNotFound,
		"partner_brands_code_check":           myerrors.ErrInvalidBrandCode,
	}
	for constraint, want := range cases {
		got := classifyWriteError(&pgconn.PgError{Code: "23505", ConstraintName: constraint})
		if !errors.Is(got, want) {
			t.Errorf("%s: got %v, want %v", constraint, got, want)
		}
	}
	if got := classifyWriteError(errors.New("boom")); errors.Is(got, myerrors.ErrBrandCodeUnavailable) {
		t.Fatal("an unrelated error was classified as a taken code")
	}
}
