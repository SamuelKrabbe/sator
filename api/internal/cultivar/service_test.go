package cultivar

import (
	"context"
	"errors"
	"strings"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

func int32p(v int32) *int32 { return &v }

func TestValidateIndicator_Bounds(t *testing.T) {
	tests := []struct {
		name    string
		val     *int32
		wantErr bool
	}{
		{"nil is allowed (optional field)", nil, false},
		{"zero is the minimum", int32p(0), false},
		{"twenty is the maximum", int32p(20), false},
		{"mid-range value", int32p(10), false},
		{"negative one is below range", int32p(-1), true},
		{"twenty-one is above range", int32p(21), true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateIndicator(tt.val, "ind_soil_fertility")
			if tt.wantErr && err == nil {
				t.Fatal("expected an error, got nil")
			}
			if !tt.wantErr && err != nil {
				t.Fatalf("expected no error, got %v", err)
			}
			if tt.wantErr {
				if !errors.Is(err, myerrors.ErrIndicatorOutOfRange) {
					t.Fatalf("expected ErrIndicatorOutOfRange, got %v", err)
				}
				if !strings.Contains(err.Error(), "ind_soil_fertility") {
					t.Fatalf("expected error to name the offending field, got %q", err.Error())
				}
			}
		})
	}
}

func TestValidateAllIndicators_ReportsFirstOffendingField(t *testing.T) {
	m := CultivarDetailsModel{
		IndSoilFertility:       int32p(5),
		IndDigestibility:       int32p(30), // out of range
		IndPalatability:        int32p(5),
		IndDroughtTolerance:    int32p(5),
		IndColdTolerance:       int32p(5),
		IndSpittlebugTolerance: int32p(5),
	}

	err := validateAllIndicators(m)
	if err == nil {
		t.Fatal("expected an error, got nil")
	}
	if !strings.Contains(err.Error(), "ind_digestibility") {
		t.Fatalf("expected error to name ind_digestibility, got %q", err.Error())
	}
}

func TestValidateAllIndicators_AllValid(t *testing.T) {
	m := CultivarDetailsModel{
		IndSoilFertility:       int32p(0),
		IndDigestibility:       int32p(20),
		IndPalatability:        nil,
		IndDroughtTolerance:    int32p(10),
		IndColdTolerance:       nil,
		IndSpittlebugTolerance: int32p(15),
	}

	if err := validateAllIndicators(m); err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
}
