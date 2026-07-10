package cultivardetails

import (
	"context"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type CultivarDetailsService struct {
	db helpers.PGXTransactor
	q  sqlc.Querier
	e  *sse.EventService
}

func NewCultivarDetailsService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e *sse.EventService,
) *CultivarDetailsService {
	return &CultivarDetailsService{db: db, q: q, e: e}
}

func validateIndicator(i *int32, field string) error {
	if i != nil && (*i < 0 || *i > 20) {
		return fmt.Errorf("%s: %w", field, myerrors.ErrIndicatorOutOfRange)
	}
	return nil
}

func validateAllIndicators(m CultivarDetailsModel) error {
	fields := []struct {
		val  *int32
		name string
	}{
		{m.IndSoilFertility, "ind_soil_fertility"},
		{m.IndDigestibility, "ind_digestibility"},
		{m.IndPalatability, "ind_palatability"},
		{m.IndDroughtTolerance, "ind_drought_tolerance"},
		{m.IndColdTolerance, "ind_cold_tolerance"},
		{m.IndSpittlebugTolerance, "ind_spittlebug_tolerance"},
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
	m CultivarDetailsModel,
) (CultivarDetailsModel, error) {
	if m.CultivarID == (uuid.UUID{}) {
		return CultivarDetailsModel{}, myerrors.ErrCultivarIDRequired
	}

	if err := validateAllIndicators(m); err != nil {
		return CultivarDetailsModel{}, err
	}

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	params := ToCreateParams(m)
	cultivarDetails, err := qtx.CreateCultivarDetails(ctx, params)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("creating cultivar details: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_details_created",
		Entity:    "cultivar_details",
		CreatedBy: params.CreatedBy,
	})
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("creating event: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	return FromDB(cultivarDetails), nil
}

func (s *CultivarDetailsService) UpdateCultivarDetails(
	ctx context.Context,
	m CultivarDetailsModel,
) (CultivarDetailsModel, error) {
	if m.CultivarID == (uuid.UUID{}) {
		return CultivarDetailsModel{}, myerrors.ErrCultivarIDRequired
	}

	if err := validateAllIndicators(m); err != nil {
		return CultivarDetailsModel{}, err
	}

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	params := ToUpdateParams(m)
	cultivarDetails, err := qtx.UpdateCultivarDetails(ctx, params)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("updating cultivar details: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_details_updated",
		Entity:    "cultivar_details",
		CreatedBy: params.UpdatedBy,
	})
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("creating event: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	return FromDB(cultivarDetails), nil
}

func (s *CultivarDetailsService) DeleteCultivarDetails(
	ctx context.Context,
	actorID,
	cultivarID uuid.UUID,
) error {
	if cultivarID == (uuid.UUID{}) {
		return myerrors.ErrCultivarIDRequired
	}

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	cultivarDetails, err := qtx.GetCultivarDetailsByCultivarID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrCultivarDetailsNotFound
		}
		return fmt.Errorf("getting cultivar details: %w", err)
	}

	if err := qtx.DeleteCultivarDetails(ctx, cultivarDetails.ID); err != nil {
		return fmt.Errorf("deleting cultivar details: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_details_deleted",
		Entity:    "cultivar_details",
		CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	return nil
}

func (s *CultivarDetailsService) GetCultivarDetailsByCultivarID(
	ctx context.Context,
	cultivarID uuid.UUID,
) (CultivarDetailsModel, error) {
	if cultivarID == (uuid.UUID{}) {
		return CultivarDetailsModel{}, myerrors.ErrCultivarIDRequired
	}

	cultivarDetails, err := s.q.GetCultivarDetailsByCultivarID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CultivarDetailsModel{}, myerrors.ErrCultivarDetailsNotFound
		}
		return CultivarDetailsModel{}, fmt.Errorf("getting cultivar details: %w", err)
	}
	return FromDB(cultivarDetails), nil
}
