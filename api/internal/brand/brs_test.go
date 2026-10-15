package brand

import (
	"errors"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

func TestResolveBrsBrand(t *testing.T) {
	sessionID := uuid.New()
	fallbackID := uuid.New()

	licensedSession := brsCandidate{ID: sessionID, Name: "Nova Safra", CanSellBrs: true}
	plainSession := brsCandidate{ID: sessionID, Name: "Marca X", CanSellBrs: false}
	fallback := brsCandidate{ID: fallbackID, Name: "Ponto Alto", CanSellBrs: true}

	t.Run("a licensed brand watermarks with itself", func(t *testing.T) {
		got, err := resolveBrsBrand(licensedSession, &fallback)
		if err != nil {
			t.Fatalf("expected no error, got %v", err)
		}
		if got.ID != sessionID {
			t.Fatalf("expected the session brand %v, got %v", sessionID, got.ID)
		}
	})

	t.Run("a licensed brand resolves even with no default configured", func(t *testing.T) {
		got, err := resolveBrsBrand(licensedSession, nil)
		if err != nil {
			t.Fatalf("expected no error, got %v", err)
		}
		if got.ID != sessionID {
			t.Fatalf("expected the session brand, got %v", got.ID)
		}
	})

	t.Run("an unlicensed brand falls back to the default", func(t *testing.T) {
		got, err := resolveBrsBrand(plainSession, &fallback)
		if err != nil {
			t.Fatalf("expected no error, got %v", err)
		}
		if got.ID != fallbackID {
			t.Fatalf("expected the fallback brand %v, got %v", fallbackID, got.ID)
		}
	})

	t.Run("no default and an unlicensed brand is an error, never a wrong brand", func(t *testing.T) {
		_, err := resolveBrsBrand(plainSession, nil)
		if !errors.Is(err, myerrors.ErrNoBrsBrandConfigured) {
			t.Fatalf("expected ErrNoBrsBrandConfigured, got %v", err)
		}
	})

	t.Run("the resolved brand's plate rides along", func(t *testing.T) {
		got, err := resolveBrsBrand(brsCandidate{CanSellBrs: true, BrandLogoPlate: "dark"}, nil)
		if err != nil || got.BrandLogoPlate != "dark" {
			t.Fatalf("got %+v, %v", got, err)
		}
	})
}
