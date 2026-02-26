package cultivar

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/jackc/pgx/v5/pgtype"
)

func (dto *CultivarDTO) ToCreateParams(userID pgtype.UUID) sqlc.CreateCultivarParams {
	return sqlc.CreateCultivarParams{
		Name:      dto.Name,
		PmsGolden: dto.PmsGolden,
		PmsPodium: dto.PmsPodium,
		CreatedBy: userID,
		UpdatedBy: userID,
	}
}

func (dto *CultivarDTO) ToUpdateParams(cultivarID pgtype.UUID, userID pgtype.UUID) sqlc.UpdateCultivarParams {
	return sqlc.UpdateCultivarParams{
		ID:        cultivarID,
		Name:      dto.Name,
		PmsGolden: dto.PmsGolden,
		PmsPodium: dto.PmsPodium,
		UpdatedBy: userID,
	}
}
