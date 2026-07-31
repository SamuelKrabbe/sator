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
	partnerauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands/auth"
)

// Entities a partner-brand session may observe over SSE — kept in sync with
// the routes.go `protected` comment: brand sessions only need cultivar,
// partner, and their own brand's standards read access, never staff/user or
// partner-brand-management events. brand_standards is safe here even though
// Broadcast() doesn't scope by brand id: a brand session already has full
// read access to its own standards via GET /standards (brandOnly), the event
// payload carries no standard/brand data (just id/type/entity/created_by/
// created_at), and the frontend only uses the event as a signal to refetch
// its own already-authorized data — same reasoning as cultivars/partners.
var brandVisibleEntities = map[string]bool{
	"cultivars":        true,
	"cultivar_details": true,
	"partners":         true,
	"brand_standards":  true,
}

type EventService struct {
	clients          map[chan sqlc.Event]string // channel -> subject type
	clientsSemaphore sync.Mutex
	q                sqlc.Querier
	shutdownCtx      context.Context
}

func NewEventService(q sqlc.Querier, shutdownCtx context.Context) *EventService {
	return &EventService{
		clients:     make(map[chan sqlc.Event]string),
		q:           q,
		shutdownCtx: shutdownCtx,
	}
}

func (s *EventService) RegisterClient(
	w http.ResponseWriter,
	r *http.Request,
	lastEventID string,
	subjectType string,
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
	s.clients[ch] = subjectType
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
			lastSentID = s.replayMissedEvents(w, flusher, ctx, lastSentID, subjectType)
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

			if !isVisibleTo(subjectType, e.Entity) {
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

// isVisibleTo reports whether a session of the given subject type may see an
// event on the given entity. Staff sessions see everything; brand sessions
// are restricted to brandVisibleEntities (see routes.go's `protected` comment
// for why: a brand session is reachable with a guessed 4-digit code and must
// never observe staff/user-management or partner-brand-management activity).
func isVisibleTo(subjectType, entity string) bool {
	if subjectType == partnerauth.SubjectType {
		return brandVisibleEntities[entity]
	}
	return true
}

func (s *EventService) Broadcast(e sqlc.Event) {
	s.clientsSemaphore.Lock()
	clients := make(map[chan sqlc.Event]string, len(s.clients))
	for ch, subjectType := range s.clients {
		clients[ch] = subjectType
	}
	s.clientsSemaphore.Unlock()

	for ch, subjectType := range clients {
		if !isVisibleTo(subjectType, e.Entity) {
			continue
		}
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
	subjectType string,
) int64 {
	events, err := s.q.ListEventsSinceID(ctx, sinceID)
	if err != nil {
		return sinceID
	}

	highestID := sinceID
	for _, e := range events {
		if ctx.Err() != nil {
			return highestID
		}
		if e.ID > highestID {
			highestID = e.ID
		}
		if !isVisibleTo(subjectType, e.Entity) {
			continue
		}
		if err := writeEvent(w, e); err == nil {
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
