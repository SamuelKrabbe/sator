package loginanalytics

import (
	"context"
	"log/slog"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// GeoLookuper é a parte de *geoip.Updater que o recorder usa — interface para os testes
// a simularem sem um .mmdb real.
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

// RecordLogin é melhor esforço: roda depois de o login já ter dado certo, então uma falha
// aqui é logada e descartada, nunca devolvida.
func (r *Recorder) RecordLogin(ctx context.Context, subjectID uuid.UUID, subjectType, ip, userAgent, clientTimezone string) {
	city, state, country, err := r.geo.Lookup(ip)
	if err != nil {
		r.logger.Error("loginanalytics: geo lookup failed, recording event without geo fields", "error", err)
		city, state, country = "", "", ""
	}

	// Geo vazio é normal para LAN, NAT de operadora e proxy, e a linha não distingue isso
	// de um banco ausente — então loga qual IP não deu nada.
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

// nullable grava string vazia como NULL para a consulta de distribuição ter um só balde
// "unknown" por coluna, não um para NULL e outro para vazio.
func nullable(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}
