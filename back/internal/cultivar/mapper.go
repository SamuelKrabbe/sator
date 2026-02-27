package cultivar

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/jackc/pgx/v5/pgtype"
)

func (req *CultivarRequest) ToCreateParams(actorID pgtype.UUID) sqlc.CreateCultivarParams {
	return sqlc.CreateCultivarParams{
		Name:      req.Name,
		PmsGolden: req.PmsGolden,
		PmsPodium: req.PmsPodium,
		CreatedBy: actorID,
		UpdatedBy: actorID,
	}
}

func (dto *CultivarRequest) ToUpdateParams(cultivarID pgtype.UUID, actorID pgtype.UUID) sqlc.UpdateCultivarParams {
	return sqlc.UpdateCultivarParams{
		ID:        cultivarID,
		Name:      dto.Name,
		PmsGolden: dto.PmsGolden,
		PmsPodium: dto.PmsPodium,
		UpdatedBy: actorID,
	}
}
