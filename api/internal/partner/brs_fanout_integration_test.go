//go:build integration

package partner

import (
	"bytes"
	"context"
	"image"
	"image/color"
	"image/png"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	imagesvc "github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/testutil"
	"github.com/google/uuid"
)

type recordedSignals struct {
	refreshedAll int
	// Code id to the reason its sessions were told.
	revoked map[string]string
}

func (r *recordedSignals) Broadcast(sqlc.Event) {}
func (r *recordedSignals) RevokeSessions(_ string, id string, reason string) {
	if r.revoked == nil {
		r.revoked = map[string]string{}
	}
	r.revoked[id] = reason
}
func (r *recordedSignals) RefreshAllSessions(string) { r.refreshedAll++ }

type fanoutFixture struct {
	svc     *PartnerService
	rec     *recordedSignals
	actorID uuid.UUID
	owner   sqlc.Partner
	other   sqlc.Partner
	// Sold by other, so other's deactivation is what ends its sessions.
	otherCode sqlc.PartnerBrand
}

// Basso owns the default BRS brand; Vetmais owns an ordinary one.
func setupFanout(t *testing.T) fanoutFixture {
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
	user, err := q.CreateUser(ctx, sqlc.CreateUserParams{Email: "admin@example.com", PasswordHash: "hash"})
	if err != nil {
		t.Fatalf("creating actor: %v", err)
	}
	owner, err := q.CreatePartner(ctx, sqlc.CreatePartnerParams{Name: "Basso", Slug: "basso", LogoImageID: logo.ID, LogoPlate: "light", IsActive: true})
	if err != nil {
		t.Fatalf("creating owner: %v", err)
	}
	other, err := q.CreatePartner(ctx, sqlc.CreatePartnerParams{Name: "Vetmais", Slug: "vetmais", LogoImageID: logo.ID, LogoPlate: "light", IsActive: true})
	if err != nil {
		t.Fatalf("creating other: %v", err)
	}
	if _, err := q.CreateBrand(ctx, sqlc.CreateBrandParams{
		PartnerID: owner.ID, Name: "Ponto Alto", LogoImageID: logo.ID, CanSellBrs: true, IsDefaultBrsBrand: true, LogoPlate: "light",
	}); err != nil {
		t.Fatalf("creating default brand: %v", err)
	}
	marcaX, err := q.CreateBrand(ctx, sqlc.CreateBrandParams{PartnerID: other.ID, Name: "Marca X", LogoImageID: logo.ID, LogoPlate: "light"})
	if err != nil {
		t.Fatalf("creating ordinary brand: %v", err)
	}
	otherCode, err := q.CreatePartnerBrand(ctx, sqlc.CreatePartnerBrandParams{PartnerID: other.ID, BrandID: marcaX.ID, Code: "2222"})
	if err != nil {
		t.Fatalf("creating other's code: %v", err)
	}

	rec := &recordedSignals{}
	svc := NewPartnerService(pool, q, rec, imagesvc.NewImageService(q, testutil.NewMemoryStorage()))
	return fanoutFixture{svc: svc, rec: rec, actorID: user.ID, owner: owner, other: other, otherCode: otherCode}
}

func pngBytes(t *testing.T) *bytes.Reader {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 4, 4))
	img.Set(1, 1, color.RGBA{R: 200, G: 30, B: 30, A: 255})
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatalf("encoding png: %v", err)
	}
	return bytes.NewReader(buf.Bytes())
}

func TestUpdatePartner_DefaultBrsOwnerLogoRefreshesFallbackSessions(t *testing.T) {
	f := setupFanout(t)
	ctx := context.Background()

	renamed := "Basso Sementes"
	if _, err := f.svc.UpdatePartner(ctx, f.actorID, f.owner.ID, PartnerUpdateRequest{Name: &renamed}, nil); err != nil {
		t.Fatalf("renaming: %v", err)
	}
	if f.rec.refreshedAll != 0 {
		t.Fatalf("a rename is not in the BRS payload, refreshed %d times", f.rec.refreshedAll)
	}

	if _, err := f.svc.UpdatePartner(ctx, f.actorID, f.owner.ID, PartnerUpdateRequest{}, pngBytes(t)); err != nil {
		t.Fatalf("replacing the logo: %v", err)
	}
	if f.rec.refreshedAll != 1 {
		t.Fatalf("refreshed %d times after the owner's logo changed, want 1", f.rec.refreshedAll)
	}
}

func TestUpdatePartner_OtherPartnerLogoLeavesFallbackSessionsAlone(t *testing.T) {
	f := setupFanout(t)
	if _, err := f.svc.UpdatePartner(context.Background(), f.actorID, f.other.ID, PartnerUpdateRequest{}, pngBytes(t)); err != nil {
		t.Fatalf("replacing the logo: %v", err)
	}
	if f.rec.refreshedAll != 0 {
		t.Fatalf("refreshed %d times, want 0", f.rec.refreshedAll)
	}
}

func TestDeletePartner_DefaultBrsOwnerRefreshesFallbackSessions(t *testing.T) {
	f := setupFanout(t)
	ctx := context.Background()

	if err := f.svc.DeletePartner(ctx, f.actorID, f.other.ID); err != nil {
		t.Fatalf("deleting the other partner: %v", err)
	}
	if f.rec.refreshedAll != 0 {
		t.Fatalf("refreshed %d times for an ordinary partner, want 0", f.rec.refreshedAll)
	}

	if err := f.svc.DeletePartner(ctx, f.actorID, f.owner.ID); err != nil {
		t.Fatalf("deleting the owner: %v", err)
	}
	if f.rec.refreshedAll != 1 {
		t.Fatalf("refreshed %d times, want 1", f.rec.refreshedAll)
	}
}

// The guard already fails the next request; without the signal an open app kept
// selling until it happened to make one.
func TestUpdatePartner_DeactivatingSignsItsCodesOutWithTheReason(t *testing.T) {
	f := setupFanout(t)
	ctx := context.Background()

	renamed := "Vetmais Agro"
	if _, err := f.svc.UpdatePartner(ctx, f.actorID, f.other.ID, PartnerUpdateRequest{Name: &renamed}, nil); err != nil {
		t.Fatalf("renaming: %v", err)
	}
	if len(f.rec.revoked) != 0 {
		t.Fatalf("a rename signed out %v", f.rec.revoked)
	}

	inactive := false
	if _, err := f.svc.UpdatePartner(ctx, f.actorID, f.other.ID, PartnerUpdateRequest{IsActive: &inactive}, nil); err != nil {
		t.Fatalf("deactivating: %v", err)
	}
	want := map[string]string{f.otherCode.ID.String(): "partner_inactive"}
	if len(f.rec.revoked) != 1 || f.rec.revoked[f.otherCode.ID.String()] != "partner_inactive" {
		t.Fatalf("revoked %v, want %v", f.rec.revoked, want)
	}

	// Already inactive: nothing is live to sign out, so an edit stays quiet.
	f.rec.revoked = nil
	if _, err := f.svc.UpdatePartner(ctx, f.actorID, f.other.ID, PartnerUpdateRequest{IsActive: &inactive}, nil); err != nil {
		t.Fatalf("saving while inactive: %v", err)
	}
	if len(f.rec.revoked) != 0 {
		t.Fatalf("an inactive partner's save signed out %v", f.rec.revoked)
	}
}
