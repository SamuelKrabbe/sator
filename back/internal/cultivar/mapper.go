package cultivar

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToCultivarResponse(c CultivarModel) CultivarResponse {
	return CultivarResponse{
		ID:        c.ID.String(),
		Name:      c.Name,
		PmsGolden: c.PmsGolden,
		PmsPodium: c.PmsPodium,
		CreatedBy: c.CreatedBy.String(),
		UpdatedBy: c.CreatedBy.String(),
		CreatedAt: c.CreatedAt.Format(time.RFC3339),
		UpdatedAt: c.CreatedAt.Format(time.RFC3339),
	}
}

func FromDBToCultivarModel(dbCultivar sqlc.Cultivar) CultivarModel {
	return CultivarModel{
		ID:        dbCultivar.ID,
		Name:      dbCultivar.Name,
		PmsGolden: dbCultivar.PmsGolden,
		PmsPodium: dbCultivar.PmsPodium,
		CreatedBy: dbCultivar.CreatedBy,
		UpdatedBy: dbCultivar.UpdatedBy,
		CreatedAt: dbCultivar.CreatedAt,
		UpdatedAt: dbCultivar.UpdatedAt,
	}
}
