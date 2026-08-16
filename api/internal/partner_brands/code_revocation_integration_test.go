//go:build integration

package partnerbrands

import (
	"context"
	"testing"
	"time"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/testutil"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Revoking sessions happens past s.db.Begin, so a real transaction is the
// only place this behaviour is observable.

type revocationFixture struct {
	svc     *PartnerBrandService
	q       *sqlc.Queries
	pool    *pgxpool.Pool
	actorID uuid.UUID
	brandID uuid.UUID
}

func setupRevocation(t *testing.T) revocationFixture {
	t.Helper()
	ctx := context.Background()
	pool := testutil.Setup(t)
	q := sqlc.New(pool)

	logo, err := q.CreateImage(ctx, sqlc.CreateImageParams{
		StorageKey: "logo.png", MimeType: "image/png", Width: 1, Height: 1, Hash: "hash",
	})
	if err != nil {
		t.Fatalf("creating logo image: %v", err)
	}

	name := "Admin"
	user, err := q.CreateUser(ctx, sqlc.CreateUserParams{
		Name:         &name,
		Email:        "admin@example.com",
		PasswordHash: "hash",
	})
	if err != nil {
		t.Fatalf("creating actor: %v", err)
	}

	partner, err := q.CreatePartner(ctx, sqlc.CreatePartnerParams{
		Name:        "Partner",
		Slug:        "partner",
		LogoImageID: logo.ID,
		IsActive:    true,
	})
	if err != nil {
		t.Fatalf("creating partner: %v", err)
	}

	brand, err := q.CreatePartnerBrand(ctx, sqlc.CreatePartnerBrandParams{
		PartnerID:   partner.ID,
		Name:        "Brand",
		LogoImageID: logo.ID,
		Code:        "1111",
	})
	if err != nil {
		t.Fatalf("creating brand: %v", err)
	}

	if err := q.CreateRefreshToken(ctx, sqlc.CreateRefreshTokenParams{
		SubjectID:   brand.ID,
		SubjectType: genericauth.PartnerBrandSubjectType,
		TokenHash:   "hash-of-a-live-session",
		ExpiresAt:   time.Now().Add(24 * time.Hour),
	}); err != nil {
		t.Fatalf("creating refresh token: %v", err)
	}

	return revocationFixture{
		svc:     NewPartnerBrandService(pool, q, sse.NewEventService(q, ctx), nil),
		q:       q,
		pool:    pool,
		actorID: user.ID,
		brandID: brand.ID,
	}
}

func (f revocationFixture) sessions(t *testing.T) int64 {
	t.Helper()
	n, err := f.q.CountActivePartnerBrandSessions(context.Background(), f.brandID)
	if err != nil {
		t.Fatalf("counting sessions: %v", err)
	}
	return n
}

func TestUpdatePartnerBrand_CodeChangeRevokesSessions(t *testing.T) {
	f := setupRevocation(t)
	if got := f.sessions(t); got != 1 {
		t.Fatalf("fixture should start with one live session, got %d", got)
	}

	if _, err := f.svc.UpdatePartnerBrand(
		context.Background(), f.actorID, f.brandID,
		PartnerBrandUpdateRequest{Code: ptr("2222")}, nil,
	); err != nil {
		t.Fatalf("updating brand: %v", err)
	}

	if got := f.sessions(t); got != 0 {
		t.Errorf("expected the code change to end every session, %d left", got)
	}
}

func TestUpdatePartnerBrand_UnrelatedEditKeepsSessions(t *testing.T) {
	f := setupRevocation(t)

	if _, err := f.svc.UpdatePartnerBrand(
		context.Background(), f.actorID, f.brandID,
		PartnerBrandUpdateRequest{Name: ptr("Renamed")}, nil,
	); err != nil {
		t.Fatalf("updating brand: %v", err)
	}

	if got := f.sessions(t); got != 1 {
		t.Errorf("renaming a brand must not sign it out, %d sessions left", got)
	}
}

func TestUpdatePartnerBrand_ResendingSameCodeKeepsSessions(t *testing.T) {
	f := setupRevocation(t)

	// The admin form posts every field, so an unchanged code arrives on
	// every save — treating that as a rotation would sign the brand out on
	// each edit.
	if _, err := f.svc.UpdatePartnerBrand(
		context.Background(), f.actorID, f.brandID,
		PartnerBrandUpdateRequest{Code: ptr("1111")}, nil,
	); err != nil {
		t.Fatalf("updating brand: %v", err)
	}

	if got := f.sessions(t); got != 1 {
		t.Errorf("resending the same code must not sign it out, %d sessions left", got)
	}
}
