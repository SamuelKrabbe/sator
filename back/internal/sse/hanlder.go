package sse

import (
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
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
	isAdmin := ok && claims.Role == "admin"
	h.s.RegisterClient(w, r, lastEventID, isAdmin)
}
