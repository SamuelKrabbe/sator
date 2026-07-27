package standard

import (
	"errors"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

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
