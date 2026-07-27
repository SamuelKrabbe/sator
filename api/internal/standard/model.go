package standard

import (
	"time"

	"github.com/google/uuid"
)

type SourceMode string

const (
	SourceEmpty SourceMode = "empty"
	SourceCopy  SourceMode = "copy"
	SourceShare SourceMode = "share"
)

type StandardModel struct {
	ID             uuid.UUID
	PartnerBrandID uuid.UUID
	PmsSetID       uuid.UUID
	Name           string
	CreatedBy      uuid.UUID
	UpdatedBy      uuid.UUID
	CreatedAt      time.Time
	UpdatedAt      time.Time
}

type SharingBrandModel struct {
	BrandID   uuid.UUID
	BrandName string
}

type StandardWithSharingModel struct {
	StandardModel
	SharedWith []SharingBrandModel
}

// Pms is nil when no value is recorded for that cultivar, which the client
// renders as an empty, editable field rather than a zero.
type PmsValueModel struct {
	CultivarID   uuid.UUID
	CultivarName string
	Pms          *float64
}

type StandardWithPmsModel struct {
	ID   uuid.UUID
	Name string
	Pms  map[uuid.UUID]float64
}

// StandardWithBrandModel is the cross-brand listing shape used by the admin
// create-dialog's copy/share source picker, which needs to show every
// standard alongside its owning brand rather than one brand at a time.
type StandardWithBrandModel struct {
	ID             uuid.UUID
	PartnerBrandID uuid.UUID
	Name           string
	BrandName      string
}
