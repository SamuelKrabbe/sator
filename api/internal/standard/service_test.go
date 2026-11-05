package standard

import (
	"context"
	"errors"
	"math"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

// Embed nil: qualquer método sem stub dá panic explícito. Só ListSharingBrands tem stub.
type fakeStandardQuerier struct {
	sqlc.Querier
	sharing []sqlc.ListSharingBrandsRow
}

func (f *fakeStandardQuerier) ListSharingBrands(_ context.Context, _ sqlc.ListSharingBrandsParams) ([]sqlc.ListSharingBrandsRow, error) {
	return f.sharing, nil
}

func TestValidateStandardName(t *testing.T) {
	tests := []struct {
		name    string
		input   string
		wantErr error
	}{
		{"a normal name", "Revestida", nil},
		{"empty is rejected", "", myerrors.ErrStandardNameRequired},
		{"whitespace only is rejected", "   ", myerrors.ErrStandardNameRequired},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateStandardName(tt.input)
			if tt.wantErr == nil && err != nil {
				t.Fatalf("expected no error, got %v", err)
			}
			if tt.wantErr != nil && !errors.Is(err, tt.wantErr) {
				t.Fatalf("expected %v, got %v", tt.wantErr, err)
			}
		})
	}
}

func TestValidateCreateSource(t *testing.T) {
	id := uuid.New()

	tests := []struct {
		name    string
		mode    SourceMode
		from    *uuid.UUID
		wantErr error
	}{
		{"empty needs no source", SourceEmpty, nil, nil},
		{"empty ignores a stray source", SourceEmpty, &id, nil},
		{"copy needs a source", SourceCopy, nil, myerrors.ErrSourceStandardRequired},
		{"copy with a source", SourceCopy, &id, nil},
		{"share needs a source", SourceShare, nil, myerrors.ErrSourceStandardRequired},
		{"share with a source", SourceShare, &id, nil},
		{"unknown mode is rejected", SourceMode("clone"), &id, myerrors.ErrInvalidStandardSource},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateCreateSource(tt.mode, tt.from)
			if tt.wantErr == nil && err != nil {
				t.Fatalf("expected no error, got %v", err)
			}
			if tt.wantErr != nil && !errors.Is(err, tt.wantErr) {
				t.Fatalf("expected %v, got %v", tt.wantErr, err)
			}
		})
	}
}

func TestNumericRoundTrip(t *testing.T) {
	n, err := ToNumeric(12.345)
	if err != nil {
		t.Fatalf("converting to numeric: %v", err)
	}
	got := NumericToFloat(n)
	if got == nil {
		t.Fatal("expected a value, got nil")
	}
	if *got != 12.345 {
		t.Fatalf("expected 12.345, got %v", *got)
	}
}

func TestNumericToFloat_InvalidIsNil(t *testing.T) {
	if got := NumericToFloat(pgtype.Numeric{}); got != nil {
		t.Fatalf("expected nil for an invalid numeric, got %v", *got)
	}
}

// Protege contra o bug em que create/update sempre devolviam shared_with vazio.
func TestListSharingBrandsForStandard(t *testing.T) {
	otherBrandID := uuid.New()
	q := &fakeStandardQuerier{sharing: []sqlc.ListSharingBrandsRow{
		{ID: otherBrandID, Name: "Brand B"},
	}}
	s := NewStandardService(nil, q, nil)

	shared, err := s.ListSharingBrandsForStandard(context.Background(), uuid.New(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(shared) != 1 {
		t.Fatalf("expected exactly one sharing brand, got %+v", shared)
	}
	if shared[0].BrandID != otherBrandID || shared[0].BrandName != "Brand B" {
		t.Fatalf("expected {%v Brand B}, got %+v", otherBrandID, shared[0])
	}
}

func TestListSharingBrandsForStandard_NoneShared(t *testing.T) {
	q := &fakeStandardQuerier{sharing: nil}
	s := NewStandardService(nil, q, nil)

	shared, err := s.ListSharingBrandsForStandard(context.Background(), uuid.New(), uuid.New())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if shared == nil {
		t.Fatal("expected a non-nil empty slice (renders as JSON [], not null), got nil")
	}
	if len(shared) != 0 {
		t.Fatalf("expected no sharing brands, got %+v", shared)
	}
}

func TestValidatePms(t *testing.T) {
	tests := []struct {
		name    string
		in      float64
		wantErr error
	}{
		{"typical value", 19.027, nil},
		{"whole number", 250, nil},
		{"largest NUMERIC(10,3) value", 9999999.999, nil},
		{"zero", 0, myerrors.ErrPmsNotPositive},
		{"negative", -3, myerrors.ErrPmsNotPositive},
		{"NaN", math.NaN(), myerrors.ErrPmsNotPositive},
		{"ten million overflows the column", 1e7, myerrors.ErrPmsOutOfRange},
		{"far beyond the column", 1e15, myerrors.ErrPmsOutOfRange},
		{"a fourth decimal would be rounded away", 19.0274, myerrors.ErrPmsTooPrecise},
		{"a tiny value would round to zero", 0.0004, myerrors.ErrPmsTooPrecise},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := validatePms(tt.in); !errors.Is(err, tt.wantErr) {
				t.Fatalf("validatePms(%v) = %v, want %v", tt.in, err, tt.wantErr)
			}
		})
	}
}
