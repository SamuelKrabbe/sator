package image

import (
	"errors"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

func TestResolveLogoPlate(t *testing.T) {
	cases := []struct {
		name      string
		existing  string
		requested *string
		want      string
		wantErr   error
	}{
		{"field omitted keeps existing", "dark", nil, "dark", nil},
		{"light requested", "dark", ptr("light"), "light", nil},
		{"dark requested", "light", ptr("dark"), "dark", nil},
		{"unknown value rejected", "light", ptr("purple"), "", myerrors.ErrInvalidLogoPlate},
		// An explicit empty string is a malformed request, not an omitted field —
		// only a nil pointer means "leave it alone".
		{"empty string rejected", "light", ptr(""), "", myerrors.ErrInvalidLogoPlate},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := ResolveLogoPlate(tc.existing, tc.requested)
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("ResolveLogoPlate(%q, %v) error = %v, want %v", tc.existing, tc.requested, err, tc.wantErr)
			}
			if got != tc.want {
				t.Errorf("ResolveLogoPlate(%q, %v) = %q, want %q", tc.existing, tc.requested, got, tc.want)
			}
		})
	}
}

func ptr(s string) *string { return &s }
