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
	ID        uuid.UUID
	BrandID   uuid.UUID
	PmsSetID  uuid.UUID
	Name      string
	CreatedBy uuid.UUID
	UpdatedBy uuid.UUID
	CreatedAt time.Time
	UpdatedAt time.Time
}

type SharingBrandModel struct {
	BrandID   uuid.UUID
	BrandName string
}

type StandardWithSharingModel struct {
	StandardModel
	SharedWith []SharingBrandModel
}

// PmsValueModel tem Pms nil quando não há valor para a cultivar, e o cliente o mostra
// como campo vazio editável, não como zero.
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

// StandardWithBrandModel é o formato entre marcas do seletor de origem do admin: cada padrão com seu dono.
type StandardWithBrandModel struct {
	ID        uuid.UUID
	BrandID   uuid.UUID
	Name      string
	BrandName string
}
