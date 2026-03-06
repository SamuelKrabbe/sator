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
	shutdownCtx      context.Context
}

func NewEventService(q sqlc.Querier, shutdownCtx context.Context) *EventService {
	return &EventService{
		clients:     make(map[chan sqlc.Event]bool),
		q:           q,
		shutdownCtx: shutdownCtx,
	}
}

func (s *EventService) RegisterClient(
	w http.ResponseWriter,
	r *http.Request,
	lastEventID string,
	isAdminApp bool,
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

	s.clientsSemaphore.Lock()
	s.clients[ch] = true
	s.clientsSemaphore.Unlock()

	defer func() {
		s.clientsSemaphore.Lock()
		delete(s.clients, ch)
		s.clientsSemaphore.Unlock()
		close(ch)
	}()

	ctx := r.Context()

	if isAdminApp {
		if lastEventID == "" {
			s.replayEvents(w, flusher, ctx, 0)
		} else {
			id, err := strconv.ParseInt(lastEventID, 10, 64)
			if err != nil {
				http.Error(w, "invalid lastEventID", http.StatusBadRequest)
				return
			}
			s.replayEvents(w, flusher, ctx, id)
		}
	} else if lastEventID != "" {
		s.sendSyncEvent(w, flusher, ctx)
	}

	heartbeat := time.NewTicker(30 * time.Second)
	defer heartbeat.Stop()

	for {
		select {
		case <-s.shutdownCtx.Done():
			// Server is shutting down — close this SSE connection cleanly
			return
		case <-ctx.Done():
			// Client disconnected
			return
		case <-heartbeat.C:
			fmt.Fprintf(w, ": heartbeat\n\n")
			flusher.Flush()
		case e, ok := <-ch:
			if !ok {
				return
			}
			if err := writeEvent(w, e); err != nil {
				continue
			}
			flusher.Flush()
		}
	}
}

func (s *EventService) Broadcast(e sqlc.Event) {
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

func (s *EventService) replayEvents(w http.ResponseWriter, flusher http.Flusher, ctx context.Context, sinceID int64) {
	events, err := s.q.GetEventsSinceID(ctx, sinceID)
	if err != nil {
		return
	}
	for _, e := range events {
		if ctx.Err() != nil {
			return
		}
		writeEvent(w, e) //nolint:errcheck
	}
	flusher.Flush()
}

func (s *EventService) sendSyncEvent(w http.ResponseWriter, flusher http.Flusher, ctx context.Context) {
	fmt.Println("Sending Sync Event")
	latest, err := s.q.GetLatestEvents(ctx, 1)
	if err != nil || len(latest) == 0 {
		return
	}
	writeEvent(w, latest[0]) //nolint:errcheck
	flusher.Flush()
}

func writeEvent(w http.ResponseWriter, e sqlc.Event) error {
	data, err := json.Marshal(e)
	if err != nil {
		return err
	}
	_, err = fmt.Fprintf(w, "id: %d\ndata: %s\n\n", e.ID, data)
	return err
}
