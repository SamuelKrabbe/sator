package partnerbrands

import (
	"time"

	"github.com/google/uuid"
)

// PartnerBrandModel é um parceiro vendendo uma marca, e o código que prova isso.
// É o subject da sessão de marca.
type PartnerBrandModel struct {
	ID        uuid.UUID
	PartnerID uuid.UUID
	BrandID   uuid.UUID
	Code      string
	// Teste do próprio staff: os relatórios o deixam de fora, e apagá-lo apaga seu histórico de relatórios.
	IsTest bool
	// Refresh tokens não expirados, o registro de sessão deste código. Só nas queries de leitura.
	ActiveSessions int
	CreatedAt      time.Time
	UpdatedAt      time.Time
}

// LoginAnalyticsBreakdownModel é um balde navegador/SO/aparelho/local do histórico
// de login de um código, com a contagem.
type LoginAnalyticsBreakdownModel struct {
	Browser    string
	Os         string
	DeviceType string
	GeoCountry string
	GeoState   string
	GeoCity    string
	EventCount int
}
