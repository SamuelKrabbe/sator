package cultivar

import (
	"time"

	"github.com/google/uuid"
)

type CultivarModel struct {
	ID        uuid.UUID
	Name      string
	PmsGolden string
	PmsPodium string
	CreatedBy uuid.UUID
	UpdatedBy uuid.UUID
	CreatedAt time.Time
	UpdatedAt time.Time
}
