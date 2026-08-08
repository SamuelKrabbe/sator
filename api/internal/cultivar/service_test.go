package cultivar

import (
	"errors"
	"strings"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

func int32p(v int32) *int32 { return &v }

func strp(v string) *string { return &v }

// CreateCultivar and UpdateCultivar both route through validateSpecies before
// touching the db, so it's tested directly rather than through the full
// transactional create/update path — this codebase has no fake pgx.Tx/DB
// harness, and building one just for this check would be new test
// infrastructure the rest of the package doesn't use.
func TestValidateSpecies(t *testing.T) {
	tests := []struct {
		name    string
		species *string
		wantErr error
	}{
		{"nil is absent, not validated", nil, nil},
		{"empty string clears the field", strp(""), nil},
		{"a known binomial succeeds", strp("Urochloa brizantha"), nil},
		{"an unknown value is rejected", strp("Nonsense grass"), myerrors.ErrInvalidSpecies},
		{"a synonym is rejected, only the accepted binomial validates", strp("Brachiaria brizantha"), myerrors.ErrInvalidSpecies},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateSpecies(tt.species)
			if tt.wantErr == nil && err != nil {
				t.Fatalf("expected no error, got %v", err)
			}
			if tt.wantErr != nil && !errors.Is(err, tt.wantErr) {
				t.Fatalf("expected %v, got %v", tt.wantErr, err)
			}
		})
	}
}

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
