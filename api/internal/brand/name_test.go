package brand

import (
	"context"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

func TestCreateBrand_RejectsBlankName(t *testing.T) {
	s := NewBrandService(nil, nil, nil, nil)

	_, err := s.CreateBrand(context.Background(), uuid.New(), uuid.New(), BrandCreateRequest{Name: "  \t"}, nil)
	if err != myerrors.ErrBrandNameRequired {
		t.Fatalf("expected ErrBrandNameRequired, got %v", err)
	}
}

func TestResolveName(t *testing.T) {
	padded, blank := "  Ponto Alto ", "   "

	if got, err := resolveName("Old", &padded); err != nil || got != "Ponto Alto" {
		t.Fatalf("got %q, %v; want the trimmed name", got, err)
	}
	if got, err := resolveName("Old", nil); err != nil || got != "Old" {
		t.Fatalf("got %q, %v; want the current name kept", got, err)
	}
	if _, err := resolveName("Old", &blank); err != myerrors.ErrBrandNameRequired {
		t.Fatalf("expected ErrBrandNameRequired, got %v", err)
	}
}
