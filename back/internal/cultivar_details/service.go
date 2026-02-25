package cultivardetails

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/jackc/pgx/v5/pgtype"
)

type CultivarDetailsService struct {
	q sqlc.Querier
}

func NewCultivarDetailsService(q sqlc.Querier) *CultivarDetailsService {
	return &CultivarDetailsService{q: q}
}

func (s *CultivarDetailsService) CreateCultivarDetails(
	ctx context.Context,
	params sqlc.CreateCultivarDetailsParams,
) (sqlc.CultivarDetail, error) {

	if !params.CultivarID.Valid {
		return sqlc.CultivarDetail{}, errors.New("cultivar_id is required")
	}

	validateIndicator := func(i pgtype.Int4, field string) error {
		if i.Valid && (i.Int32 < 0 || i.Int32 > 20) {
			return fmt.Errorf("%s must be between 0 and 20", field)
		}
		return nil
	}

	if err := validateIndicator(params.IndSoilFertility, "ind_soil_fertility"); err != nil {
		return sqlc.CultivarDetail{}, err
	}
	if err := validateIndicator(params.IndDigestibility, "ind_digestibility"); err != nil {
		return sqlc.CultivarDetail{}, err
	}
	if err := validateIndicator(params.IndPalatability, "ind_palatability"); err != nil {
		return sqlc.CultivarDetail{}, err
	}
	if err := validateIndicator(params.IndDroughtTolerance, "ind_drought_tolerance"); err != nil {
		return sqlc.CultivarDetail{}, err
	}
	if err := validateIndicator(params.IndColdTolerance, "ind_cold_tolerance"); err != nil {
		return sqlc.CultivarDetail{}, err
	}
	if err := validateIndicator(params.IndSpittlebugTolerance, "ind_spittlebug_tolerance"); err != nil {
		return sqlc.CultivarDetail{}, err
	}

	return s.q.CreateCultivarDetails(ctx, params)
}

func (s *CultivarDetailsService) GetCultivarDetailsByCultivarID(
	ctx context.Context,
	id pgtype.UUID,
) (sqlc.CultivarDetail, error) {

	if !id.Valid {
		return sqlc.CultivarDetail{}, errors.New("cultivar_id is required")
	}

	return s.q.GetCultivarDetailsByCultivarID(ctx, id)
}

func (s *CultivarDetailsService) UpdateCultivarDetails(
	ctx context.Context,
	params sqlc.UpdateCultivarDetailsParams,
) (sqlc.CultivarDetail, error) {
	if !params.CultivarID.Valid {
		return sqlc.CultivarDetail{}, errors.New("cultivar_id is required")
	}

	validateIndicator := func(i pgtype.Int4, field string) error {
		if i.Valid && (i.Int32 < 0 || i.Int32 > 20) {
			return fmt.Errorf("%s must be between 0 and 20", field)
		}
		return nil
	}

	if err := validateIndicator(params.IndSoilFertility, "ind_soil_fertility"); err != nil {
		return sqlc.CultivarDetail{}, err
	}
	if err := validateIndicator(params.IndDigestibility, "ind_digestibility"); err != nil {
		return sqlc.CultivarDetail{}, err
	}
	if err := validateIndicator(params.IndPalatability, "ind_palatability"); err != nil {
		return sqlc.CultivarDetail{}, err
	}
	if err := validateIndicator(params.IndDroughtTolerance, "ind_drought_tolerance"); err != nil {
		return sqlc.CultivarDetail{}, err
	}
	if err := validateIndicator(params.IndColdTolerance, "ind_cold_tolerance"); err != nil {
		return sqlc.CultivarDetail{}, err
	}
	if err := validateIndicator(params.IndSpittlebugTolerance, "ind_spittlebug_tolerance"); err != nil {
		return sqlc.CultivarDetail{}, err
	}

	return s.q.UpdateCultivarDetails(ctx, params)
}

func (s *CultivarDetailsService) DeleteCultivarDetails(
	ctx context.Context,
	id pgtype.UUID,
) error {

	if !id.Valid {
		return errors.New("cultivar_id is required")
	}

	if err := s.q.DeleteCultivarDetails(ctx, id); err != nil {
		return err
	}

	payload, _ := json.Marshal(map[string]string{
		"cultivar_id": id.String(),
	})

	_, _ = s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:     "cultivar_detail_deleted",
		Entity:   "cultivar_detail",
		EntityID: id,
		Payload:  payload,
	})

	return nil
}
