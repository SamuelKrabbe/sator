package cultivardetails

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/jackc/pgx/v5/pgtype"
)

type CultivarDetailsService struct {
	q sqlc.Querier
	e *sse.EventService
}

func NewCultivarDetailsService(q sqlc.Querier, e *sse.EventService) *CultivarDetailsService {
	return &CultivarDetailsService{q: q, e: e}
}

func validateIndicator(i pgtype.Int4, field string) error {
	if i.Valid && (i.Int32 < 0 || i.Int32 > 20) {
		return fmt.Errorf("%s must be between 0 and 20", field)
	}
	return nil
}

func validateAllIndicators(
	indSoilFertility,
	indDigestibility,
	indPalatability,
	indDroughtTolerance,
	indColdTolerance,
	indSpittlebugTolerance pgtype.Int4,
) error {
	fields := []struct {
		val  pgtype.Int4
		name string
	}{
		{indSoilFertility, "ind_soil_fertility"},
		{indDigestibility, "ind_digestibility"},
		{indPalatability, "ind_palatability"},
		{indDroughtTolerance, "ind_drought_tolerance"},
		{indColdTolerance, "ind_cold_tolerance"},
		{indSpittlebugTolerance, "ind_spittlebug_tolerance"},
	}
	for _, f := range fields {
		if err := validateIndicator(f.val, f.name); err != nil {
			return err
		}
	}
	return nil
}

func (s *CultivarDetailsService) CreateCultivarDetails(
	ctx context.Context,
	params sqlc.CreateCultivarDetailsParams,
) (sqlc.CultivarDetail, error) {
	if !params.CultivarID.Valid {
		return sqlc.CultivarDetail{}, errors.New("cultivar_id is required")
	}

	if err := validateAllIndicators(
		params.IndSoilFertility,
		params.IndDigestibility,
		params.IndPalatability,
		params.IndDroughtTolerance,
		params.IndColdTolerance,
		params.IndSpittlebugTolerance,
	); err != nil {
		return sqlc.CultivarDetail{}, err
	}

	cultivarDetails, err := s.q.CreateCultivarDetails(ctx, params)
	if err != nil {
		return sqlc.CultivarDetail{}, fmt.Errorf("creating cultivar details: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"cultivar_id": params.CultivarID.String()})
	if err != nil {
		return cultivarDetails, fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_details_created",
		Entity:    "cultivar_details",
		EntityID:  cultivarDetails.ID,
		Payload:   payload,
		CreatedBy: params.CreatedBy,
	})
	if err != nil {
		return cultivarDetails, fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return cultivarDetails, nil
}

func (s *CultivarDetailsService) UpdateCultivarDetails(
	ctx context.Context,
	params sqlc.UpdateCultivarDetailsParams,
) (sqlc.CultivarDetail, error) {
	if !params.CultivarID.Valid {
		return sqlc.CultivarDetail{}, errors.New("cultivar_id is required")
	}

	if err := validateAllIndicators(
		params.IndSoilFertility,
		params.IndDigestibility,
		params.IndPalatability,
		params.IndDroughtTolerance,
		params.IndColdTolerance,
		params.IndSpittlebugTolerance,
	); err != nil {
		return sqlc.CultivarDetail{}, err
	}

	cultivarDetails, err := s.q.UpdateCultivarDetails(ctx, params)
	if err != nil {
		return sqlc.CultivarDetail{}, fmt.Errorf("updating cultivar details: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"cultivar_id": params.CultivarID.String()})
	if err != nil {
		return cultivarDetails, fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_details_updated",
		Entity:    "cultivar_details",
		EntityID:  cultivarDetails.ID,
		Payload:   payload,
		CreatedBy: params.UpdatedBy,
	})
	if err != nil {
		return cultivarDetails, fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return cultivarDetails, nil
}

func (s *CultivarDetailsService) GetCultivarDetailsByCultivarID(
	ctx context.Context,
	cultivarID pgtype.UUID,
) (sqlc.CultivarDetail, error) {
	if !cultivarID.Valid {
		return sqlc.CultivarDetail{}, errors.New("cultivar_id is required")
	}

	cultivarDetails, err := s.q.GetCultivarDetailsByCultivarID(ctx, cultivarID)
	if err != nil {
		return sqlc.CultivarDetail{}, fmt.Errorf("getting cultivar details: %w", err)
	}
	return cultivarDetails, nil
}

func (s *CultivarDetailsService) DeleteCultivarDetails(
	ctx context.Context,
	actorID,
	cultivarID pgtype.UUID,
) error {
	if !cultivarID.Valid {
		return errors.New("cultivar_id is required")
	}

	cultivarDetails, err := s.q.GetCultivarDetailsByCultivarID(ctx, cultivarID)
	if err != nil {
		return fmt.Errorf("getting cultivar details: %w", err)
	}

	if err := s.q.DeleteCultivarDetails(ctx, cultivarDetails.ID); err != nil {
		return fmt.Errorf("deleting cultivar details: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"cultivar_id": cultivarID.String()})
	if err != nil {
		return fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_details_deleted",
		Entity:    "cultivar_details",
		EntityID:  cultivarDetails.ID,
		Payload:   payload,
		CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return nil
}
