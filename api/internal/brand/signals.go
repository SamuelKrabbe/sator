package brand

import "github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"

// SessionSignaller é a fatia de sse.EventService que este pacote chama; interface para
// os testes de integração registrarem quais sessões foram avisadas.
type SessionSignaller interface {
	Broadcast(e sqlc.Event)
	RevokeSessions(subjectType, subjectID, reason string)
	RefreshSessions(subjectType, subjectID string)
	RefreshAllSessions(subjectType string)
}
