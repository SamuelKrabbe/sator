package partner

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/footer"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// Embed nil: qualquer método sem stub entra em panic. Só os caminhos de leitura têm stub.
type fakePartnerQuerier struct {
	sqlc.Querier
	byID map[uuid.UUID]sqlc.GetPartnerByIDRow
	list []sqlc.ListPartnersRow
}

func (f *fakePartnerQuerier) GetPartnerByID(_ context.Context, id uuid.UUID) (sqlc.GetPartnerByIDRow, error) {
	row, ok := f.byID[id]
	if !ok {
		return sqlc.GetPartnerByIDRow{}, pgx.ErrNoRows
	}
	return row, nil
}

func (f *fakePartnerQuerier) ListPartners(_ context.Context, _ *bool) ([]sqlc.ListPartnersRow, error) {
	return f.list, nil
}

func newTestPartnerService(q *fakePartnerQuerier) *PartnerService {
	return NewPartnerService(nil, q, nil, nil)
}

func TestGetPartnerByID_NotFound(t *testing.T) {
	s := newTestPartnerService(&fakePartnerQuerier{byID: map[uuid.UUID]sqlc.GetPartnerByIDRow{}})

	_, err := s.GetPartnerByID(context.Background(), uuid.New())
	if err != myerrors.ErrPartnerNotFound {
		t.Fatalf("expected ErrPartnerNotFound, got %v", err)
	}
}

func TestGetPartnerByID_Found_NoLogoJoinData(t *testing.T) {
	id := uuid.New()
	q := &fakePartnerQuerier{byID: map[uuid.UUID]sqlc.GetPartnerByIDRow{
		id: {ID: id, Name: "Acme", Slug: "acme", IsActive: true},
	}}
	s := newTestPartnerService(q)

	p, err := s.GetPartnerByID(context.Background(), id)
	if err != nil {
		t.Fatalf("GetPartnerByID: %v", err)
	}
	if p.Name != "Acme" || p.Slug != "acme" {
		t.Fatalf("mismatch: %+v", p)
	}
	if p.LogoImage != nil {
		t.Fatalf("expected nil LogoImage when no logo join data present, got %+v", p.LogoImage)
	}
}

func TestGetPartnerByID_Found_WithLogo(t *testing.T) {
	id := uuid.New()
	key, mime := "partners/acme.png", "image/png"
	var w, h int32 = 300, 300
	q := &fakePartnerQuerier{byID: map[uuid.UUID]sqlc.GetPartnerByIDRow{
		id: {
			ID: id, Name: "Acme", Slug: "acme", IsActive: true,
			LogoStorageKey: &key, LogoMimeType: &mime, LogoWidth: &w, LogoHeight: &h,
		},
	}}
	s := newTestPartnerService(q)

	p, err := s.GetPartnerByID(context.Background(), id)
	if err != nil {
		t.Fatalf("GetPartnerByID: %v", err)
	}
	if p.LogoImage == nil || p.LogoImage.StorageKey != key {
		t.Fatalf("expected populated LogoImage, got %+v", p.LogoImage)
	}
}

func TestListPartners_Empty(t *testing.T) {
	s := newTestPartnerService(&fakePartnerQuerier{})

	partners, err := s.ListPartners(context.Background(), PartnerListRequest{})
	if err != nil {
		t.Fatalf("ListPartners: %v", err)
	}
	if len(partners) != 0 {
		t.Fatalf("expected 0 partners, got %d", len(partners))
	}
}

func TestListPartners(t *testing.T) {
	q := &fakePartnerQuerier{list: []sqlc.ListPartnersRow{
		{ID: uuid.New(), Name: "One", Slug: "one"},
		{ID: uuid.New(), Name: "Two", Slug: "two"},
	}}
	s := newTestPartnerService(q)

	partners, err := s.ListPartners(context.Background(), PartnerListRequest{})
	if err != nil {
		t.Fatalf("ListPartners: %v", err)
	}
	if len(partners) != 2 {
		t.Fatalf("expected 2 partners, got %d", len(partners))
	}
}

func TestDistinctImageIDs(t *testing.T) {
	partnerLogo, a, b := uuid.New(), uuid.New(), uuid.New()

	got := distinctImageIDs(partnerLogo, []uuid.UUID{a, partnerLogo, b, a})

	want := []uuid.UUID{partnerLogo, a, b}
	if len(got) != len(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("got %v, want %v", got, want)
		}
	}
}

func TestDistinctImageIDs_NoBrands(t *testing.T) {
	partnerLogo := uuid.New()

	got := distinctImageIDs(partnerLogo, nil)

	if len(got) != 1 || got[0] != partnerLogo {
		t.Fatalf("got %v, want only the partner logo", got)
	}
}

func TestCreatePartner_RejectsBlankName(t *testing.T) {
	s := newTestPartnerService(&fakePartnerQuerier{})

	_, err := s.CreatePartner(context.Background(), uuid.New(), PartnerCreateRequest{Name: "   ", Slug: "acme"}, nil)
	if err != myerrors.ErrPartnerNameAndSlugRequired {
		t.Fatalf("expected ErrPartnerNameAndSlugRequired, got %v", err)
	}
}

func TestResolveName(t *testing.T) {
	padded, blank := "  Acme Seeds \t", " \n "

	if got, err := resolveName("Old", &padded); err != nil || got != "Acme Seeds" {
		t.Fatalf("got %q, %v; want the trimmed name", got, err)
	}
	if got, err := resolveName("Old", nil); err != nil || got != "Old" {
		t.Fatalf("got %q, %v; want the current name kept", got, err)
	}
	if _, err := resolveName("Old", &blank); err != myerrors.ErrPartnerNameRequired {
		t.Fatalf("expected ErrPartnerNameRequired, got %v", err)
	}
}

func TestClassifyDeleteError(t *testing.T) {
	inFooter := &pgconn.PgError{Code: "23503", ConstraintName: footer.PartnerFKConstraint}
	reseller := &pgconn.PgError{Code: "23503", ConstraintName: "partner_brands_brand_id_fkey"}

	if got := classifyDeleteError(fmt.Errorf("deleting: %w", inFooter)); !errors.Is(got, myerrors.ErrPartnerInFooter) {
		t.Errorf("the footer entries FK: got %v, want ErrPartnerInFooter", got)
	}
	if got := classifyDeleteError(reseller); !errors.Is(got, myerrors.ErrBrandResold) {
		t.Errorf("another FK: got %v, want ErrBrandResold", got)
	}
	if got := classifyDeleteError(&pgconn.PgError{Code: "23505"}); got != nil {
		t.Errorf("a non-FK violation must pass through, got %v", got)
	}
	if got := classifyDeleteError(errors.New("boom")); got != nil {
		t.Errorf("a plain error must pass through, got %v", got)
	}
}
