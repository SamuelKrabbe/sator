//go:build integration

package brand

import (
	"context"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/testutil"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

type recordedSignals struct {
	revoked   []string
	refreshed []string
}

func (r *recordedSignals) Broadcast(sqlc.Event)                {}
func (r *recordedSignals) RevokeSessions(_ string, id string)  { r.revoked = append(r.revoked, id) }
func (r *recordedSignals) RefreshSessions(_ string, id string) { r.refreshed = append(r.refreshed, id) }
func (r *recordedSignals) RefreshAllSessions(string)           {}

// Basso owns Ponto Alto and holds a code for it; Vetmais resells it.
type brandFixture struct {
	pool         *pgxpool.Pool
	q            *sqlc.Queries
	img          *image.ImageService
	actorID      uuid.UUID
	brandID      uuid.UUID
	ownerCodeID  uuid.UUID
	resaleCodeID uuid.UUID
}

func setupBrand(t *testing.T) brandFixture {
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
	user, err := q.CreateUser(ctx, sqlc.CreateUserParams{Name: &name, Email: "admin@example.com", PasswordHash: "hash"})
	if err != nil {
		t.Fatalf("creating actor: %v", err)
	}
	basso, err := q.CreatePartner(ctx, sqlc.CreatePartnerParams{Name: "Basso", Slug: "basso", LogoImageID: logo.ID, LogoPlate: "light", IsActive: true})
	if err != nil {
		t.Fatalf("creating owner: %v", err)
	}
	vetmais, err := q.CreatePartner(ctx, sqlc.CreatePartnerParams{Name: "Vetmais", Slug: "vetmais", LogoImageID: logo.ID, LogoPlate: "light", IsActive: true})
	if err != nil {
		t.Fatalf("creating reseller: %v", err)
	}
	pa, err := q.CreateBrand(ctx, sqlc.CreateBrandParams{PartnerID: basso.ID, Name: "Ponto Alto", LogoImageID: logo.ID, LogoPlate: "light"})
	if err != nil {
		t.Fatalf("creating brand: %v", err)
	}
	ownerCode, err := q.CreatePartnerBrand(ctx, sqlc.CreatePartnerBrandParams{PartnerID: basso.ID, BrandID: pa.ID, Code: "1111"})
	if err != nil {
		t.Fatalf("creating owner code: %v", err)
	}
	resaleCode, err := q.CreatePartnerBrand(ctx, sqlc.CreatePartnerBrandParams{PartnerID: vetmais.ID, BrandID: pa.ID, Code: "4321"})
	if err != nil {
		t.Fatalf("creating resale code: %v", err)
	}
	return brandFixture{
		pool: pool, q: q, img: image.NewImageService(q, testutil.NewMemoryStorage()),
		actorID: user.ID, brandID: pa.ID, ownerCodeID: ownerCode.ID, resaleCodeID: resaleCode.ID,
	}
}

func TestUpdateBrand_RefreshesEveryCodeSellingIt(t *testing.T) {
	f := setupBrand(t)
	rec := &recordedSignals{}
	svc := NewBrandService(f.pool, f.q, rec, f.img)
	name := "Renamed"
	if _, err := svc.UpdateBrand(context.Background(), f.actorID, f.brandID, BrandUpdateRequest{Name: &name}, nil); err != nil {
		t.Fatalf("updating: %v", err)
	}
	if len(rec.refreshed) != 2 {
		t.Fatalf("refreshed %v, want both codes", rec.refreshed)
	}
}

func TestDeleteBrand_RevokesTheOwnersCodes(t *testing.T) {
	f := setupBrand(t)
	if err := f.q.DeletePartnerBrand(context.Background(), f.resaleCodeID); err != nil {
		t.Fatalf("removing the resale code: %v", err)
	}
	rec := &recordedSignals{}
	svc := NewBrandService(f.pool, f.q, rec, f.img)
	if err := svc.DeleteBrand(context.Background(), f.actorID, f.brandID); err != nil {
		t.Fatalf("deleting: %v", err)
	}
	if len(rec.revoked) != 1 || rec.revoked[0] != f.ownerCodeID.String() {
		t.Fatalf("revoked %v, want the owner's code", rec.revoked)
	}
}
