package sse

import (
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/google/uuid"
)

type EventHandler struct {
	s *EventService
}

func NewEventHandler(s *EventService) *EventHandler {
	return &EventHandler{s: s}
}

func (h *EventHandler) ServeEvents(w http.ResponseWriter, r *http.Request) {
	lastEventID := r.Header.Get("Last-Event-ID")
	if lastEventID == "" {
		lastEventID = r.URL.Query().Get("lastEventID")
	}
	claims, ok := r.Context().Value(auth.ClaimsKey).(*auth.Claims)
	isAdminApp := ok && claims.UserID != uuid.Nil.String()
	h.s.RegisterClient(w, r, lastEventID, isAdminApp)
}
