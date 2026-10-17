package sse

import (
	"cmp"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strconv"
	"sync"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	partnerauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands/auth"
	"github.com/google/uuid"
)

// What a brand session may observe. Events carry no payload beyond ids, so these
// are only refetch signals for data the session can already read.
var brandVisibleEntities = map[string]bool{
	"cultivars":        true,
	"cultivar_details": true,
	"partners":         true,
	"brand_standards":  true,
	"footer_entries":   true,
}

// One connected stream. The subject id is what lets a revocation reach exactly
// one brand rather than every brand session on the server.
type client struct {
	events chan sqlc.Event
	// Carries the reason, which app/ shows on its sign-in screen.
	revoked chan string
	// Capacity 1 for the same reason as revoked: a queued signal already says
	// everything a second one would.
	refresh     chan struct{}
	subjectType string
	subjectID   string
}

type EventService struct {
	clients          map[*client]struct{}
	clientsSemaphore sync.Mutex
	q                sqlc.Querier
	shutdownCtx      context.Context
}

func NewEventService(q sqlc.Querier, shutdownCtx context.Context) *EventService {
	return &EventService{
		clients:     make(map[*client]struct{}),
		q:           q,
		shutdownCtx: shutdownCtx,
	}
}

func (s *EventService) RegisterClient(
	w http.ResponseWriter,
	r *http.Request,
	lastEventID string,
	subjectType string,
	subjectID string,
) {
	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}

	c := &client{
		events: make(chan sqlc.Event, 50),
		// Capacity 1: a second revocation for a session already told to go adds
		// nothing, and must not block the caller.
		revoked:     make(chan string, 1),
		refresh:     make(chan struct{}, 1),
		subjectType: subjectType,
		subjectID:   subjectID,
	}

	s.clientsSemaphore.Lock()
	s.clients[c] = struct{}{}
	s.clientsSemaphore.Unlock()

	// Never closed: Broadcast sends to a snapshot, so a send can still land after the
	// stream has gone, and a send on a closed channel panics the whole server.
	defer func() {
		s.clientsSemaphore.Lock()
		delete(s.clients, c)
		s.clientsSemaphore.Unlock()
	}()

	ctx := r.Context()
	var lastSentID int64

	if lastEventID != "" {
		if id, err := strconv.ParseInt(lastEventID, 10, 64); err == nil {
			lastSentID = id
			lastSentID = s.replayMissedEvents(w, flusher, ctx, lastSentID, subjectType)
		}
	}

	heartbeat := time.NewTicker(30 * time.Second)
	defer heartbeat.Stop()

	for {
		select {
		case <-s.shutdownCtx.Done():
			return
		case <-ctx.Done():
			return
		case <-heartbeat.C:
			fmt.Fprintf(w, ": heartbeat\n\n")
			flusher.Flush()
		case reason := <-c.revoked:
			// Unnumbered and never persisted: this is a control frame for the
			// live session, not a change anything can catch up on later.
			writeRevokeFrame(w, reason)
			flusher.Flush()
			return
		case <-c.refresh:
			// Unnumbered like the revoke frame, but the stream stays open: this only
			// tells the session to refetch its own brand and the standards under it.
			fmt.Fprintf(w, "event: session_refresh\ndata: {}\n\n")
			flusher.Flush()
		case e := <-c.events:
			// Skip what the catch-up query above already sent.
			if lastSentID > 0 && e.ID <= lastSentID {
				continue
			}

			if !isVisibleTo(subjectType, e.Entity) {
				continue
			}

			if err := writeEvent(w, e, subjectType); err != nil {
				continue
			}
			flusher.Flush()

			if e.ID > lastSentID {
				lastSentID = e.ID
			}
		}
	}
}

// Staff see everything; a brand session is reachable with a guessed 4-digit code,
// so it never observes user or brand-management activity.
func isVisibleTo(subjectType, entity string) bool {
	if subjectType == partnerauth.SubjectType {
		return brandVisibleEntities[entity]
	}
	return true
}

func (s *EventService) Broadcast(e sqlc.Event) {
	deliver(s.snapshotClients(), e)
}

func deliver(clients []*client, e sqlc.Event) {
	for _, c := range clients {
		if !isVisibleTo(c.subjectType, e.Entity) {
			continue
		}
		select {
		case c.events <- e:
		default:
			// Drop rather than block: a stalled client must not lock the server.
		}
	}
}

func writeRevokeFrame(w io.Writer, reason string) {
	data, _ := json.Marshal(struct {
		Reason string `json:"reason"`
	}{reason})
	fmt.Fprintf(w, "event: session_revoked\ndata: %s\n\n", data)
}

// Signs out one subject's live streams with the code its next request would get; an
// offline session hears nothing and is stopped by that request failing instead.
func (s *EventService) RevokeSessions(subjectType, subjectID, reason string) {
	for _, c := range s.snapshotClients() {
		if c.subjectType != subjectType || c.subjectID != subjectID {
			continue
		}
		select {
		case c.revoked <- reason:
		default:
		}
	}
}

// Tells one subject's live streams to refetch their own session data. Used when a
// brand's row changes under it — a licence flip, a rename, a new logo.
func (s *EventService) RefreshSessions(subjectType, subjectID string) {
	for _, c := range s.snapshotClients() {
		if c.subjectType != subjectType || c.subjectID != subjectID {
			continue
		}
		select {
		case c.refresh <- struct{}{}:
		default:
		}
	}
}

// The default BRS brand is the fallback for every brand that cannot sell BRS, so
// moving it invalidates data held by all of them, not just the edited brand.
func (s *EventService) RefreshAllSessions(subjectType string) {
	for _, c := range s.snapshotClients() {
		if c.subjectType != subjectType {
			continue
		}
		select {
		case c.refresh <- struct{}{}:
		default:
		}
	}
}

func (s *EventService) snapshotClients() []*client {
	s.clientsSemaphore.Lock()
	defer s.clientsSemaphore.Unlock()

	clients := make([]*client, 0, len(s.clients))
	for c := range s.clients {
		clients = append(clients, c)
	}
	return clients
}

func (s *EventService) replayMissedEvents(
	w http.ResponseWriter,
	flusher http.Flusher,
	ctx context.Context,
	sinceID int64,
	subjectType string,
) int64 {
	// Events carry no payload, so the newest per entity says all a backlog would.
	events, err := s.q.ListLatestEventPerEntitySinceID(ctx, sinceID)
	if err != nil {
		return sinceID
	}
	slices.SortFunc(events, func(a, b sqlc.Event) int { return cmp.Compare(a.ID, b.ID) })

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
		if err := writeEvent(w, e, subjectType); err == nil {
			flusher.Flush()
		}
	}
	return highestID
}

func writeEvent(w io.Writer, e sqlc.Event, subjectType string) error {
	// A brand session is one guessed code away, and which staff member changed
	// something is no part of the refetch signal.
	if subjectType == partnerauth.SubjectType {
		e.CreatedBy = uuid.Nil
	}
	data, err := json.Marshal(e)
	if err != nil {
		return err
	}
	_, err = fmt.Fprintf(w, "id: %d\ndata: %s\n\n", e.ID, data)
	return err
}
