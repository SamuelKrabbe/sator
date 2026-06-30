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
) {
	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}

	ch := make(chan sqlc.Event, 50)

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
	var lastSentID int64

	// CATCH-UP PHASE
	// Replay table-level events the client missed while offline
	if lastEventID != "" {
		if id, err := strconv.ParseInt(lastEventID, 10, 64); err == nil {
			lastSentID = id
			lastSentID = s.replayMissedEvents(w, flusher, ctx, lastSentID)
		}
	}

	heartbeat := time.NewTicker(30 * time.Second)
	defer heartbeat.Stop()

	// LIVE PHASE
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

			// Deduplication guard: Prevent sending a live event that was
			// already sent during the catch-up phase query above.
			if lastSentID > 0 && e.ID <= lastSentID {
				continue
			}

			if err := writeEvent(w, e); err != nil {
				continue
			}
			flusher.Flush()

			// Advance the local ID tracker
			if e.ID > lastSentID {
				lastSentID = e.ID
			}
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
			// Drop event if client buffer is full, preventing server lockups
		}
	}
}

func (s *EventService) replayMissedEvents(
	w http.ResponseWriter,
	flusher http.Flusher,
	ctx context.Context,
	sinceID int64,
) int64 {
	events, err := s.q.GetEventsSinceID(ctx, sinceID)
	if err != nil {
		return sinceID
	}

	highestID := sinceID
	for _, e := range events {
		if ctx.Err() != nil {
			return highestID
		}
		if err := writeEvent(w, e); err == nil {
			highestID = e.ID
			flusher.Flush()
		}
	}
	return highestID
}

func writeEvent(w http.ResponseWriter, e sqlc.Event) error {
	data, err := json.Marshal(e)
	if err != nil {
		return err
	}
	_, err = fmt.Fprintf(w, "id: %d\ndata: %s\n\n", e.ID, data)
	return err
}

// func (s *EventService) replayEvents(w http.ResponseWriter, flusher http.Flusher, ctx context.Context, sinceID int64) {
// 	events, err := s.q.GetEventsSinceID(ctx, sinceID)
// 	if err != nil {
// 		return
// 	}
// 	for _, e := range events {
// 		if ctx.Err() != nil {
// 			return
// 		}
// 		writeEvent(w, e) //nolint:errcheck
// 	}
// 	flusher.Flush()
// }

// func (s *EventService) sendSyncEvent(w http.ResponseWriter, flusher http.Flusher, ctx context.Context) {
// 	latest, err := s.q.GetLatestEvents(ctx, 1)
// 	if err != nil || len(latest) == 0 {
// 		return
// 	}
// 	writeEvent(w, sqlc.Event{ID: latest[0].ID, Entity: "sync"})
// 	flusher.Flush()
// }
