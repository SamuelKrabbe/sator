package partner

import (
	"context"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// fakePartnerQuerier implements sqlc.Querier via a nil embed (unimplemented
// methods panic loudly if hit) and overrides only the read paths
// PartnerService's read methods use.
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
