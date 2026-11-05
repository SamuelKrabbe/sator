package user

import (
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

func TestNormalizeEmail(t *testing.T) {
	cases := []struct {
		raw, want string
	}{
		{"ana@example.com", "ana@example.com"},
		{"  ana@example.com \n", "ana@example.com"},
		{"Ana Souza <ana@example.com>", "ana@example.com"},
		// A caixa é mantida: linhas existentes podem ter maiúsculas e a busca compara exatamente.
		{"Ana@Example.com", "Ana@Example.com"},
	}
	for _, tc := range cases {
		got, err := normalizeEmail(tc.raw)
		if err != nil || got != tc.want {
			t.Errorf("normalizeEmail(%q) = %q, %v; want %q", tc.raw, got, err, tc.want)
		}
	}

	for _, raw := range []string{"", "   ", "not-an-email", "a@"} {
		if _, err := normalizeEmail(raw); err != myerrors.ErrInvalidEmail {
			t.Errorf("normalizeEmail(%q) err = %v, want ErrInvalidEmail", raw, err)
		}
	}
}
