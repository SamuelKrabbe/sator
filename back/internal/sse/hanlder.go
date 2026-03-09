package sse

import (
	"net/http"
)

type EventHandler struct {
	s *EventService
}

func NewEventHandler(s *EventService) *EventHandler {
	return &EventHandler{s: s}
}

func (h *EventHandler) ServePublicEvents(w http.ResponseWriter, r *http.Request) {
	lastEventID := r.Header.Get("Last-Event-ID")
	if lastEventID == "" {
		lastEventID = r.URL.Query().Get("lastEventID")
	}
	h.s.RegisterClient(w, r, lastEventID, false)
}

func (h *EventHandler) ServeEvents(w http.ResponseWriter, r *http.Request) {
	lastEventID := r.Header.Get("Last-Event-ID")
	if lastEventID == "" {
		lastEventID = r.URL.Query().Get("lastEventID")
	}
	h.s.RegisterClient(w, r, lastEventID, true)
}
