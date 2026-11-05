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

// Uma sessão de marca precisa saber que a própria licença mudou sem o servidor jamais
// contar que outra marca foi editada.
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

// Mover o detentor BRS padrão muda os padrões que toda marca sem licença deve ver,
// então esse é um fan-out — mas ainda só para sessões de marca.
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

// Dois refreshes seguidos não podem bloquear quem chama num canal cheio.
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
