package sse

import (
	"bufio"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	partnerauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands/auth"
	"github.com/google/uuid"
)

// Broadcast sends to a snapshot taken under the lock, so a stream can end between
// the snapshot and the send; that send must not find a closed channel.
func TestDeliverToAStreamThatHasEndedDoesNotPanic(t *testing.T) {
	s := NewEventService(nil, context.Background())
	ctx, cancel := context.WithCancel(context.Background())
	req := httptest.NewRequest(http.MethodGet, "/events", nil).WithContext(ctx)
	done := make(chan struct{})
	go func() {
		s.RegisterClient(httptest.NewRecorder(), req, "", "user", "u1")
		close(done)
	}()

	var stale []*client
	for deadline := time.Now().Add(2 * time.Second); len(stale) == 0; {
		if time.Now().After(deadline) {
			t.Fatal("stream never registered")
		}
		time.Sleep(time.Millisecond)
		stale = s.snapshotClients()
	}
	cancel()
	<-done

	deliver(stale, sqlc.Event{ID: 1, Entity: "cultivars"})
}

type replayQuerier struct {
	sqlc.Querier
	latest []sqlc.Event
}

func (q replayQuerier) ListLatestEventPerEntitySinceID(context.Context, int64) ([]sqlc.Event, error) {
	return q.latest, nil
}

type frame struct {
	id    int64
	event sqlc.Event
}

func readFrames(t *testing.T, body string) []frame {
	t.Helper()
	var frames []frame
	var current frame
	sc := bufio.NewScanner(strings.NewReader(body))
	for sc.Scan() {
		line := sc.Text()
		switch {
		case strings.HasPrefix(line, "id: "):
			id, err := strconv.ParseInt(strings.TrimPrefix(line, "id: "), 10, 64)
			if err != nil {
				t.Fatalf("bad id line %q", line)
			}
			current.id = id
		case strings.HasPrefix(line, "data: "):
			if err := json.Unmarshal([]byte(strings.TrimPrefix(line, "data: ")), &current.event); err != nil {
				t.Fatalf("bad data line %q: %v", line, err)
			}
		case line == "":
			frames = append(frames, current)
			current = frame{}
		}
	}
	return frames
}

// A client back after a week offline only needs to know which entities changed;
// replaying every row since its last id was an unbounded write per reconnect.
func TestReplaySendsTheLatestEventPerVisibleEntityInIDOrder(t *testing.T) {
	staffID := uuid.New()
	all := []sqlc.Event{
		{ID: 5, Entity: "cultivars", CreatedBy: staffID},
		{ID: 9, Entity: "cultivars", CreatedBy: staffID},
		{ID: 14, Entity: "brand_standards", CreatedBy: staffID},
		{ID: 15, Entity: "users", CreatedBy: staffID},
	}
	// DISTINCT ON orders by entity, not by id.
	latest := []sqlc.Event{all[2], all[1], all[3]}
	s := NewEventService(replayQuerier{latest: latest}, context.Background())
	rec := httptest.NewRecorder()

	highest := s.replayMissedEvents(rec, rec, context.Background(), 1, partnerauth.SubjectType)

	frames := readFrames(t, rec.Body.String())
	if len(frames) != 2 || frames[0].id != 9 || frames[1].id != 14 {
		t.Fatalf("frames %+v, want ids 9 then 14", frames)
	}
	if highest != 15 {
		t.Fatalf("highest id %d, want 15: an invisible event still moves the cursor", highest)
	}
}

// Who on staff made a change is not a brand session's business.
func TestBrandSessionEventsCarryNoStaffID(t *testing.T) {
	staffID := uuid.New()
	e := sqlc.Event{ID: 3, Entity: "cultivars", CreatedBy: staffID}

	for _, tt := range []struct {
		subjectType string
		want        uuid.UUID
	}{
		{partnerauth.SubjectType, uuid.Nil},
		{"user", staffID},
	} {
		rec := httptest.NewRecorder()
		if err := writeEvent(rec, e, tt.subjectType); err != nil {
			t.Fatalf("writeEvent: %v", err)
		}
		frames := readFrames(t, rec.Body.String())
		if len(frames) != 1 || frames[0].event.CreatedBy != tt.want {
			t.Fatalf("%s frames %+v, want created_by %s", tt.subjectType, frames, tt.want)
		}
	}
}
