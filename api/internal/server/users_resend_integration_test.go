//go:build integration

package server

import (
	"context"
	"net/http"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

func (e *testEnv) invitePending(t *testing.T, owner *http.Client, email string) string {
	t.Helper()
	resp, body := e.doJSON(t, owner, http.MethodPost, "/users", map[string]string{"email": email, "appURL": testOrigin})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("inviting %s failed: %d %s", email, resp.StatusCode, body.Error)
	}
	return mustField[struct {
		ID string `json:"id"`
	}](t, body.Data).ID
}

func TestUsers_ResendInviteReissuesToken(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	q := sqlc.New(e.pool)

	id := e.invitePending(t, owner, "resend@test.local")
	oldToken := e.inviteTokenFor(t, "resend@test.local")

	resp, body := e.doJSON(t, owner, http.MethodPost, "/users/"+id+"/invite", map[string]string{"appURL": testOrigin, "lang": "pt"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("resend failed: %d %s", resp.StatusCode, body.Error)
	}
	got := mustField[struct {
		ID        string `json:"id"`
		Pending   bool   `json:"pending"`
		EmailSent bool   `json:"emailSent"`
	}](t, body.Data)
	if got.ID != id || !got.Pending || !got.EmailSent {
		t.Fatalf("unexpected resend response: %+v", got)
	}

	newToken := e.inviteTokenFor(t, "resend@test.local")
	if newToken == oldToken {
		t.Fatal("resend kept the old token")
	}

	oldUUID, err := uuid.Parse(oldToken)
	if err != nil {
		t.Fatalf("parsing old token: %v", err)
	}
	if _, err := q.GetUserByInviteToken(context.Background(), &oldUUID); err == nil {
		t.Fatal("the old invite link still resolves after a resend")
	}
	newUUID, err := uuid.Parse(newToken)
	if err != nil {
		t.Fatalf("parsing new token: %v", err)
	}
	if _, err := q.GetUserByInviteToken(context.Background(), &newUUID); err != nil {
		t.Fatalf("the new invite link does not resolve: %v", err)
	}

	var events int
	if err := e.pool.QueryRow(context.Background(),
		"SELECT COUNT(*) FROM events WHERE type = 'user_invite_resent' AND entity = 'users'",
	).Scan(&events); err != nil {
		t.Fatalf("counting events: %v", err)
	}
	if events != 1 {
		t.Fatalf("expected one user_invite_resent event, got %d", events)
	}
}

func TestUsers_ResendInviteRevivesAnExpiredInvite(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	id := e.invitePending(t, owner, "expired@test.local")
	if _, err := e.pool.Exec(context.Background(),
		"UPDATE users SET invite_token_expires_at = NOW() - INTERVAL '1 hour' WHERE id = $1", id,
	); err != nil {
		t.Fatalf("expiring invite: %v", err)
	}

	resp, body := e.doJSON(t, owner, http.MethodPost, "/users/"+id+"/invite", map[string]string{"appURL": testOrigin})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("resend of an expired invite failed: %d %s", resp.StatusCode, body.Error)
	}

	token, err := uuid.Parse(e.inviteTokenFor(t, "expired@test.local"))
	if err != nil {
		t.Fatalf("parsing token: %v", err)
	}
	if _, err := sqlc.New(e.pool).GetUserByInviteToken(context.Background(), &token); err != nil {
		t.Fatalf("the reissued link should be live: %v", err)
	}
}

func TestUsers_ResendInviteRefusesAnAcceptedUser(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	_, staffID := e.createStaffUser(t, owner, "accepted@test.local", "staff-password-123")

	resp, body := e.doJSON(t, owner, http.MethodPost, "/users/"+staffID+"/invite", map[string]string{"appURL": testOrigin})
	if resp.StatusCode != http.StatusConflict || body.Code != "user_not_pending" {
		t.Fatalf("expected 409 user_not_pending, got %d code=%q", resp.StatusCode, body.Code)
	}
}

func TestUsers_ResendInviteUnknownUser(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	resp, _ := e.doJSON(t, owner, http.MethodPost, "/users/"+uuid.NewString()+"/invite", map[string]string{"appURL": testOrigin})
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 for an unknown user, got %d", resp.StatusCode)
	}
}

func TestUsers_ResendInviteRejectsUnlistedOrigin(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	id := e.invitePending(t, owner, "origin@test.local")
	before := e.inviteTokenFor(t, "origin@test.local")

	resp, _ := e.doJSON(t, owner, http.MethodPost, "/users/"+id+"/invite", map[string]string{"appURL": "https://evil.example"})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for an unlisted origin, got %d", resp.StatusCode)
	}
	if after := e.inviteTokenFor(t, "origin@test.local"); after != before {
		t.Fatal("a refused resend must not rotate the token")
	}
}

func TestUsers_NonOwnerCannotResendInvite(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	staff, _ := e.createStaffUser(t, owner, "staff-resend@test.local", "staff-password-123")
	pendingID := e.invitePending(t, owner, "pending-resend@test.local")
	before := e.inviteTokenFor(t, "pending-resend@test.local")

	resp, _ := e.doJSON(t, staff, http.MethodPost, "/users/"+pendingID+"/invite", map[string]string{"appURL": testOrigin})
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for a non-owner resend, got %d", resp.StatusCode)
	}
	if after := e.inviteTokenFor(t, "pending-resend@test.local"); after != before {
		t.Fatal("a forbidden resend must not rotate the token")
	}
}
