package sse

import (
	"testing"

	partnerauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands/auth"
)

func wasRefreshed(c *client) bool {
	select {
	case <-c.refresh:
		return true
	default:
		return false
	}
}

// A brand session must learn its own licence flipped without the server ever
// telling it that some other brand was edited.
func TestRefreshSessionsReachesOnlyTheNamedBrand(t *testing.T) {
	s := newTestService()
	target := s.addTestClient(partnerauth.SubjectType, "brand-1")
	sibling := s.addTestClient(partnerauth.SubjectType, "brand-2")

	s.RefreshSessions(partnerauth.SubjectType, "brand-1")

	if !wasRefreshed(target) {
		t.Fatal("expected the named brand's session to be signalled")
	}
	if wasRefreshed(sibling) {
		t.Fatal("an unrelated brand was signalled")
	}
}

// Moving the default BRS holder changes which standards every unlicensed brand
// should see, so that one is a fan-out — but still only to brand sessions.
func TestRefreshAllSessionsReachesEveryBrandAndNoStaffSession(t *testing.T) {
	s := newTestService()
	first := s.addTestClient(partnerauth.SubjectType, "brand-1")
	second := s.addTestClient(partnerauth.SubjectType, "brand-2")
	staff := s.addTestClient("user", "user-1")

	s.RefreshAllSessions(partnerauth.SubjectType)

	if !wasRefreshed(first) || !wasRefreshed(second) {
		t.Fatal("expected every brand session to be signalled")
	}
	if wasRefreshed(staff) {
		t.Fatal("a staff session was signalled")
	}
}

// Two refreshes in a row must not block the caller on a full channel.
func TestRefreshSessionsIsIdempotentWhileUndelivered(t *testing.T) {
	s := newTestService()
	target := s.addTestClient(partnerauth.SubjectType, "brand-1")

	s.RefreshSessions(partnerauth.SubjectType, "brand-1")
	s.RefreshSessions(partnerauth.SubjectType, "brand-1")

	if !wasRefreshed(target) {
		t.Fatal("expected a signal")
	}
	if wasRefreshed(target) {
		t.Fatal("expected exactly one queued signal")
	}
}
