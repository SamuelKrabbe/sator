package loginanalytics

import (
	"context"
	"log/slog"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// GeoLookuper is the subset of *geoip.Updater the recorder needs — kept as
// an interface so tests can fake it without touching a real .mmdb file.
type GeoLookuper interface {
	Lookup(ip string) (city, state, country string, err error)
}

type Recorder struct {
	q      sqlc.Querier
	geo    GeoLookuper
	logger *slog.Logger
}

func NewRecorder(q sqlc.Querier, geo GeoLookuper, logger *slog.Logger) *Recorder {
	return &Recorder{q: q, geo: geo, logger: logger}
}

// Best-effort: it runs after the login already succeeded, so a failure here is
// logged and dropped, never returned.
func (r *Recorder) RecordLogin(ctx context.Context, subjectID uuid.UUID, subjectType, ip, userAgent, clientTimezone string) {
	city, state, country, err := r.geo.Lookup(ip)
	if err != nil {
		r.logger.Error("loginanalytics: geo lookup failed, recording event without geo fields", "error", err)
		city, state, country = "", "", ""
	}

	// Empty geo is normal for LAN, carrier-NAT and proxy addresses, and the row cannot
	// tell those from a missing database — so log which IP produced nothing.
	if city == "" && state == "" && country == "" {
		r.logger.Debug("loginanalytics: no geo resolved for client IP", "ip", ip)
	}

	browser, os, deviceType := ParseUserAgent(userAgent)

	err = r.q.InsertLoginAnalyticsEvent(ctx, sqlc.InsertLoginAnalyticsEventParams{
		SubjectID:      subjectID,
		SubjectType:    subjectType,
		Ip:             nullable(ip),
		GeoCity:        nullable(city),
		GeoState:       nullable(state),
		GeoCountry:     nullable(country),
		Browser:        nullable(browser),
		Os:             nullable(os),
		DeviceType:     nullable(deviceType),
		ClientTimezone: nullable(clientTimezone),
	})
	if err != nil {
		r.logger.Error("loginanalytics: failed to insert login event", "error", err)
	}
}

// nullable stores an empty string as SQL NULL so the breakdown query has a
// single "unknown" bucket per column rather than one for NULL and one for the empty string.
func nullable(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}
