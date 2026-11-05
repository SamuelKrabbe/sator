package sse

import (
	"bytes"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	partnerauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands/auth"
)

func newTestService() *EventService {
	return &EventService{clients: make(map[*client]struct{})}
}

func (s *EventService) addTestClient(subjectType, subjectID string) *client {
	c := &client{
		events:      make(chan sqlc.Event, 1),
		revoked:     make(chan string, 1),
		refresh:     make(chan struct{}, 1),
		subjectType: subjectType,
		subjectID:   subjectID,
	}
	s.clients[c] = struct{}{}
	return c
}

func wasSignalled(c *client) bool {
	select {
	case <-c.revoked:
		return true
	default:
		return false
	}
}

// O código da marca é adivinhável, então um revoke vazando entre marcas desconectaria
// todo cliente do sistema sempre que um código fosse trocado.
func TestRevokeSessionsReachesOnlyTheNamedBrand(t *testing.T) {
	s := newTestService()
	target := s.addTestClient(partnerauth.SubjectType, "brand-1")
	sibling := s.addTestClient(partnerauth.SubjectType, "brand-2")
	staff := s.addTestClient("user", "brand-1")

	s.RevokeSessions(partnerauth.SubjectType, "brand-1", "sessions_revoked")

	if !wasSignalled(target) {
		t.Fatal("expected the named brand's session to be signalled")
	}
	if wasSignalled(sibling) {
		t.Fatal("an unrelated brand was signalled")
	}
	if wasSignalled(staff) {
		t.Fatal("a staff session sharing the id was signalled")
	}
}

// Dois revokes seguidos não podem bloquear quem chama num canal cheio.
func TestRevokeSessionsIsIdempotentWhileUndelivered(t *testing.T) {
	s := newTestService()
	target := s.addTestClient(partnerauth.SubjectType, "brand-1")

	s.RevokeSessions(partnerauth.SubjectType, "brand-1", "sessions_revoked")
	s.RevokeSessions(partnerauth.SubjectType, "brand-1", "sessions_revoked")

	if !wasSignalled(target) {
		t.Fatal("expected a signal")
	}
	if wasSignalled(target) {
		t.Fatal("expected exactly one queued signal")
	}
}

func TestRevokeSessionsWithNoMatchingClientIsANoop(t *testing.T) {
	s := newTestService()
	other := s.addTestClient(partnerauth.SubjectType, "brand-2")

	s.RevokeSessions(partnerauth.SubjectType, "brand-1", "sessions_revoked")

	if wasSignalled(other) {
		t.Fatal("an unrelated brand was signalled")
	}
}

// app/ escolhe o aviso da tela de login por isto; parceiro desativado não pode parecer
// sessão encerrada pelo staff.
func TestRevokeSessionsCarriesTheReasonToTheFrame(t *testing.T) {
	s := newTestService()
	target := s.addTestClient(partnerauth.SubjectType, "brand-1")

	s.RevokeSessions(partnerauth.SubjectType, "brand-1", "partner_inactive")

	var buf bytes.Buffer
	writeRevokeFrame(&buf, <-target.revoked)
	if got, want := buf.String(), "event: session_revoked\ndata: {\"reason\":\"partner_inactive\"}\n\n"; got != want {
		t.Fatalf("frame %q, want %q", got, want)
	}
}
