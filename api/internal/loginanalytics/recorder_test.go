package loginanalytics

import (
	"context"
	"io"
	"log/slog"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

type fakeInsertQuerier struct {
	sqlc.Querier
	inserted []sqlc.InsertLoginAnalyticsEventParams
}

func (f *fakeInsertQuerier) InsertLoginAnalyticsEvent(_ context.Context, params sqlc.InsertLoginAnalyticsEventParams) error {
	f.inserted = append(f.inserted, params)
	return nil
}

type fakeGeoLookup struct {
	city, state, country string
	err                  error
}

func (f fakeGeoLookup) Lookup(string) (string, string, string, error) {
	return f.city, f.state, f.country, f.err
}

func silentLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func TestRecordLogin_InsertsParsedEvent(t *testing.T) {
	q := &fakeInsertQuerier{}
	r := NewRecorder(q, fakeGeoLookup{city: "São Paulo", state: "SP", country: "Brazil"}, silentLogger())

	subjectID := uuid.New()
	r.RecordLogin(context.Background(), subjectID, "partner_brand", "8.8.8.8",
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
		"America/Sao_Paulo")

	if len(q.inserted) != 1 {
		t.Fatalf("expected 1 insert, got %d", len(q.inserted))
	}
	got := q.inserted[0]
	if got.SubjectID != subjectID || got.SubjectType != "partner_brand" {
		t.Errorf("unexpected subject fields: %+v", got)
	}
	if deref(got.GeoCity) != "São Paulo" || deref(got.GeoState) != "SP" || deref(got.GeoCountry) != "Brazil" {
		t.Errorf("unexpected geo fields: %+v", got)
	}
	if deref(got.Browser) != "Chrome" || deref(got.Os) != "Windows" || deref(got.DeviceType) != "desktop" {
		t.Errorf("unexpected user-agent fields: %+v", got)
	}
	if deref(got.ClientTimezone) != "America/Sao_Paulo" {
		t.Errorf("expected client_timezone to be stored, got %v", got.ClientTimezone)
	}
}

func TestRecordLogin_GeoLookupErrorDoesNotPanicOrBlockInsert(t *testing.T) {
	q := &fakeInsertQuerier{}
	r := NewRecorder(q, fakeGeoLookup{err: context.DeadlineExceeded}, silentLogger())

	r.RecordLogin(context.Background(), uuid.New(), "partner_brand", "8.8.8.8", "some-ua", "")

	if len(q.inserted) != 1 {
		t.Fatalf("expected the insert to still happen with empty geo fields, got %d inserts", len(q.inserted))
	}
	if q.inserted[0].GeoCity != nil || q.inserted[0].GeoCountry != nil {
		t.Errorf("expected NULL geo columns after a lookup failure, got %+v", q.inserted[0])
	}
}

// An empty string must reach the database as NULL, not as an empty string, so the
// breakdown query groups "unknown" into one bucket instead of two.
func TestRecordLogin_EmptyFieldsBecomeNull(t *testing.T) {
	q := &fakeInsertQuerier{}
	r := NewRecorder(q, fakeGeoLookup{}, silentLogger())

	r.RecordLogin(context.Background(), uuid.New(), "partner_brand", "", "", "")

	if len(q.inserted) != 1 {
		t.Fatalf("expected 1 insert, got %d", len(q.inserted))
	}
	got := q.inserted[0]
	if got.Ip != nil || got.Browser != nil || got.Os != nil || got.ClientTimezone != nil {
		t.Errorf("expected NULL for every empty field, got %+v", got)
	}
	if deref(got.DeviceType) != "unknown" {
		t.Errorf("expected device_type unknown, got %v", got.DeviceType)
	}
}
