package cultivar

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

type CultivarService struct {
	db helpers.PGXTransactor
	q  sqlc.Querier
	e  *sse.EventService
}

func NewCultivarService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	e *sse.EventService,
) *CultivarService {
	return &CultivarService{db: db, q: q, e: e}
}

func (s *CultivarService) CreateCultivar(
	ctx context.Context,
	name, pmsPodium, pmsGolden string,
	actorID uuid.UUID,
) (CultivarModel, error) {
	if name == "" {
		return CultivarModel{}, myerrors.ErrCultivarNameRequired
	}

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return CultivarModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	dbCultivar, err := qtx.CreateCultivar(ctx, sqlc.CreateCultivarParams{
		Name:      name,
		PmsPodium: pmsPodium,
		PmsGolden: pmsGolden,
		CreatedBy: actorID,
		UpdatedBy: actorID,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return CultivarModel{}, myerrors.ErrCultivarExists
		}
		return CultivarModel{}, fmt.Errorf("creating cultivar: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_created",
		Entity:    "cultivars",
		CreatedBy: actorID,
	})
	if err != nil {
		return FromDB(dbCultivar), fmt.Errorf("creating event: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		return CultivarModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	return FromDB(dbCultivar), nil
}

func (s *CultivarService) UpdateCultivar(
	ctx context.Context,
	name, pmsPodium, pmsGolden *string,
	cultivarID, actorID uuid.UUID,
) (CultivarModel, error) {
	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return CultivarModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	existing, err := qtx.GetCultivarByID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CultivarModel{}, myerrors.ErrCultivarNotFound
		}
		return CultivarModel{}, fmt.Errorf("getting cultivar: %w", err)
	}

	updateName := existing.Name
	if name != nil {
		if *name == "" {
			return CultivarModel{}, myerrors.ErrCultivarNameRequired
		}
		updateName = *name
	}

	updatePmsPodium := existing.PmsPodium
	if pmsPodium != nil {
		updatePmsPodium = *pmsPodium
	}

	updatePmsGolden := existing.PmsGolden
	if pmsGolden != nil {
		updatePmsGolden = *pmsGolden
	}

	dbCultivar, err := qtx.UpdateCultivar(ctx, sqlc.UpdateCultivarParams{
		ID:        cultivarID,
		Name:      updateName,
		PmsPodium: updatePmsPodium,
		PmsGolden: updatePmsGolden,
		UpdatedBy: actorID,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return CultivarModel{}, myerrors.ErrCultivarNameUnavailable
		}
		return CultivarModel{}, fmt.Errorf("updating cultivar: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_updated",
		Entity:    "cultivars",
		CreatedBy: actorID,
	})
	if err != nil {
		return FromDB(dbCultivar), fmt.Errorf("creating event: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		return CultivarModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	return FromDB(dbCultivar), nil
}

func (s *CultivarService) DeleteCultivar(
	ctx context.Context,
	actorID, cultivarID uuid.UUID,
) error {

	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	// Verify existence inside transaction boundaries
	cultivar, err := qtx.GetCultivarByID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrCultivarNotFound
		}
		return fmt.Errorf("getting cultivar: %w", err)
	}

	if err := qtx.DeleteCultivar(ctx, cultivar.ID); err != nil {
		return fmt.Errorf("deleting cultivar: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_deleted",
		Entity:    "cultivars",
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

func (s *CultivarService) ListCultivars(ctx context.Context) ([]CultivarModel, error) {
	dbCultivars, err := s.q.GetAllCultivars(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing cultivars: %w", err)
	}

	cultivars := make([]CultivarModel, 0, len(dbCultivars))
	for _, c := range dbCultivars {
		cultivars = append(cultivars, FromDB(c))
	}
	return cultivars, nil
}

func (s *CultivarService) GetCultivarByID(
	ctx context.Context,
	cultivarID uuid.UUID,
) (CultivarModel, error) {
	dbCultivar, err := s.q.GetCultivarByID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CultivarModel{}, myerrors.ErrCultivarNotFound
		}
		return CultivarModel{}, fmt.Errorf("getting cultivar: %w", err)
	}
	return FromDB(dbCultivar), nil
}

func (s *CultivarService) CountCultivars(ctx context.Context) (int64, error) {
	count, err := s.q.CountCultivars(ctx)
	if err != nil {
		return 0, fmt.Errorf("counting cultivars: %w", err)
	}
	return count, nil
}
