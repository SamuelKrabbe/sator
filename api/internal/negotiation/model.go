package negotiation

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

// The slice of sse.EventService this package calls; an interface so integration
// tests can record what was broadcast.
type SessionSignaller interface {
	Broadcast(e sqlc.Event)
}

const eventEntity = "negotiations"
