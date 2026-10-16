package partnerbrands

import "github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"

// The slice of sse.EventService this package calls; an interface so integration
// tests can record which sessions were told.
type SessionSignaller interface {
	Broadcast(e sqlc.Event)
	RevokeSessions(subjectType, subjectID, reason string)
	RefreshSessions(subjectType, subjectID string)
	RefreshAllSessions(subjectType string)
}
