package sse

import (
	"fmt"
	"net/http"
)

type EventHandler struct {
	s *EventService
}

func NewEventHandler(s *EventService) *EventHandler {
	return &EventHandler{s: s}
}

func (h *EventHandler) ServePublicEvents(w http.ResponseWriter, r *http.Request) {
	fmt.Println("Registering Normal Client...")
	lastEventID := r.Header.Get("Last-Event-ID")
	h.s.RegisterClient(w, r, lastEventID, false) // no replay, but uses lastEventID to sync
}

func (h *EventHandler) ServeEvents(w http.ResponseWriter, r *http.Request) {
	// fmt.Println("Registering Admin Client...")
	h.s.RegisterClient(w, r, "", true) // always full replay, ignore Last-Event-ID
}
