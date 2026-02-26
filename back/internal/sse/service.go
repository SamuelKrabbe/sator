package sse

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

type EventService struct {
	clients          map[chan sqlc.Event]bool
	clientsSemaphore sync.Mutex
	q                sqlc.Querier
}

func NewEventService(q sqlc.Querier) *EventService {
	return &EventService{
		clients: make(map[chan sqlc.Event]bool),
		q:       q,
	}
}

func (s *EventService) RegisterClient(
	w http.ResponseWriter,
	r *http.Request,
	lastEventID string,
	replay bool,
) {
	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}

	ch := make(chan sqlc.Event, 10)

	// Register client
	s.clientsSemaphore.Lock()
	s.clients[ch] = true
	s.clientsSemaphore.Unlock()

	defer func() {
		s.clientsSemaphore.Lock()
		delete(s.clients, ch)
		s.clientsSemaphore.Unlock()
		close(ch)
	}()

	// fmt.Println("Client connected, starting replay...")
	if replay {
		s.sendReplay(w, flusher, r.Context(), 0)
	} else if lastEventID != "" {
		if id, err := strconv.ParseInt(lastEventID, 10, 64); err == nil {
			s.sendReplay(w, flusher, r.Context(), id)
		}
	}
	// fmt.Println("Replay done, entering live loop")

	ctx := r.Context()
	heartbeat := time.NewTicker(30 * time.Second)
	defer heartbeat.Stop()

	for {
		select {
		case <-ctx.Done():
			// fmt.Println("Context Done, returning")
			return

		case <-heartbeat.C:
			// SSE comment (keep-alive)
			fmt.Fprintf(w, ": heartbeat\n\n")
			flusher.Flush()

		case e, ok := <-ch:
			if !ok {
				return
			}

			data, err := json.Marshal(e)
			if err != nil {
				continue
			}

			fmt.Fprintf(w, "id: %d\ndata: %s\n\n", e.ID, data)
			flusher.Flush()
		}
	}
}

func (s *EventService) sendReplay(w http.ResponseWriter, flusher http.Flusher, ctx context.Context, lastEventID int64) {
	events, err := s.q.GetEventsSinceID(ctx, lastEventID)
	if err != nil {
		return
	}
	for _, e := range events {
		data, err := json.Marshal(e)
		if err != nil {
			continue
		}
		fmt.Fprintf(w, "id: %d\ndata: %s\n\n", e.ID, data)
	}
	flusher.Flush()
}

func (s *EventService) Broadcast(e sqlc.Event) {
	// Copy clients under lock
	s.clientsSemaphore.Lock()
	clients := make([]chan sqlc.Event, 0, len(s.clients))
	for ch := range s.clients {
		clients = append(clients, ch)
	}
	s.clientsSemaphore.Unlock()

	for _, ch := range clients {
		select {
		case ch <- e:
		default:
			// drop if client buffer is full
		}
	}
}

func (s *EventService) SendMissedEvents(
	ctx context.Context,
	ch chan sqlc.Event,
	lastEventID int64,
) {
	events, err := s.q.GetEventsSinceID(ctx, lastEventID)
	if err != nil {
		return
	}

	for _, e := range events {
		select {
		case <-ctx.Done():
			return
		case ch <- e:
		}
	}
}
