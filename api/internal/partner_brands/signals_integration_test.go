//go:build integration

package partnerbrands

import (
	"context"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

type recordedSignals struct {
	revoked   []string
	refreshed []string
	entities  []string
}

func (r *recordedSignals) Broadcast(e sqlc.Event)              { r.entities = append(r.entities, e.Entity) }
func (r *recordedSignals) RevokeSessions(_ string, id string)  { r.revoked = append(r.revoked, id) }
func (r *recordedSignals) RefreshSessions(_ string, id string) { r.refreshed = append(r.refreshed, id) }
func (r *recordedSignals) RefreshAllSessions(string)           {}

// Review Focus 3: Sempre's 1010 moving to the real Nova Safra keeps every device
// signed in and tells the open apps to refetch.
func TestUpdatePartnerBrand_MovingBrandKeepsSessionsAndRefreshes(t *testing.T) {
	f := setupRevocation(t)
	rec := &recordedSignals{}
	svc := NewPartnerBrandService(f.pool, f.q, rec)
	second, err := f.q.CreateBrand(context.Background(), sqlc.CreateBrandParams{
		PartnerID: f.partnerID, Name: "Nova Safra", LogoImageID: f.logoID, LogoPlate: "light",
	})
	if err != nil {
		t.Fatalf("creating second brand: %v", err)
	}

	if _, err := svc.UpdatePartnerBrand(context.Background(), f.actorID, f.codeID, PartnerBrandUpdateRequest{BrandID: &second.ID}); err != nil {
		t.Fatalf("moving the code: %v", err)
	}
	if n := f.sessions(t); n != 1 {
		t.Fatalf("sessions after move: got %d, want 1", n)
	}
	if len(rec.revoked) != 0 || len(rec.refreshed) != 1 || rec.refreshed[0] != f.codeID.String() {
		t.Fatalf("signals: %+v", rec)
	}
}

func countEntity(entities []string, want string) int {
	n := 0
	for _, e := range entities {
		if e == want {
			n++
		}
	}
	return n
}

// The app reloads standards only on a brand_standards event, not on session_refresh.
func TestUpdatePartnerBrand_MovingBrandBroadcastsStandards(t *testing.T) {
	f := setupRevocation(t)
	rec := &recordedSignals{}
	svc := NewPartnerBrandService(f.pool, f.q, rec)
	second, err := f.q.CreateBrand(context.Background(), sqlc.CreateBrandParams{
		PartnerID: f.partnerID, Name: "Nova Safra", LogoImageID: f.logoID, LogoPlate: "light",
	})
	if err != nil {
		t.Fatalf("creating second brand: %v", err)
	}
	if _, err := svc.UpdatePartnerBrand(context.Background(), f.actorID, f.codeID, PartnerBrandUpdateRequest{BrandID: &second.ID}); err != nil {
		t.Fatalf("moving the code: %v", err)
	}
	if n := countEntity(rec.entities, "brand_standards"); n != 1 {
		t.Fatalf("brand_standards broadcasts after a move: got %d, want 1 (%v)", n, rec.entities)
	}

	rec = &recordedSignals{}
	svc = NewPartnerBrandService(f.pool, f.q, rec)
	code := "9876"
	if _, err := svc.UpdatePartnerBrand(context.Background(), f.actorID, f.codeID, PartnerBrandUpdateRequest{Code: &code}); err != nil {
		t.Fatalf("changing the code value: %v", err)
	}
	if n := countEntity(rec.entities, "brand_standards"); n != 0 {
		t.Fatalf("brand_standards broadcasts after a code-only change: got %d, want 0", n)
	}
}

func TestDeletePartnerBrand_RevokesOpenSessions(t *testing.T) {
	f := setupRevocation(t)
	rec := &recordedSignals{}
	svc := NewPartnerBrandService(f.pool, f.q, rec)

	if err := svc.DeletePartnerBrand(context.Background(), f.actorID, f.codeID); err != nil {
		t.Fatalf("deleting the code: %v", err)
	}
	if n := f.sessions(t); n != 0 {
		t.Fatalf("refresh tokens after delete: got %d, want 0", n)
	}
	if len(rec.revoked) != 1 || rec.revoked[0] != f.codeID.String() {
		t.Fatalf("expected one revoke for the deleted code, got %+v", rec)
	}
}
