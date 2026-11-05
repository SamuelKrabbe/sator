package negotiation

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

// SessionSignaller é a fatia de sse.EventService que este pacote usa; é interface para
// os testes de integração registrarem o que foi transmitido.
type SessionSignaller interface {
	Broadcast(e sqlc.Event)
}

const eventEntity = "negotiations"
