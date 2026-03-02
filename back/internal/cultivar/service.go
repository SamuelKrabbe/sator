package cultivar

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type CultivarService struct {
	q sqlc.Querier
	e *sse.EventService
}

func NewCultivarService(q sqlc.Querier, e *sse.EventService) *CultivarService {
	return &CultivarService{q: q, e: e}
}

func (s *CultivarService) CreateCultivar(ctx context.Context, name, pmsPodium, pmsGolden string, actorID uuid.UUID) (CultivarModel, error) {
	if name == "" {
		return CultivarModel{}, errors.New("name is required")
	}

	dbCultivar, err := s.q.CreateCultivar(ctx, sqlc.CreateCultivarParams{
		Name:      name,
		PmsPodium: pmsPodium,
		PmsGolden: pmsGolden,
		CreatedBy: actorID,
		UpdatedBy: actorID,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return CultivarModel{}, errors.New("cultivar already exists")
		}
		return CultivarModel{}, fmt.Errorf("creating cultivar: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"name": name})
	if err != nil {
		return FromDBToCultivarModel(dbCultivar), fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_created",
		Entity:    "cultivar",
		EntityID:  dbCultivar.ID,
		Payload:   payload,
		CreatedBy: actorID,
	})
	if err != nil {
		return FromDBToCultivarModel(dbCultivar), fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return FromDBToCultivarModel(dbCultivar), nil
}

func (s *CultivarService) UpdateCultivar(ctx context.Context, name, pmsPodium, pmsGolden string, cultivarID, actorID uuid.UUID) (CultivarModel, error) {
	if name == "" {
		return CultivarModel{}, errors.New("name is required")
	}

	dbCultivar, err := s.q.UpdateCultivar(ctx, sqlc.UpdateCultivarParams{
		ID:        cultivarID,
		Name:      name,
		PmsPodium: pmsPodium,
		PmsGolden: pmsGolden,
		UpdatedBy: actorID,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return CultivarModel{}, errors.New("name already in use by another cultivar")
		}
		return CultivarModel{}, fmt.Errorf("updating cultivar: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"name": name})
	if err != nil {
		return FromDBToCultivarModel(dbCultivar), fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_updated",
		Entity:    "cultivar",
		EntityID:  cultivarID,
		Payload:   payload,
		CreatedBy: actorID,
	})
	if err != nil {
		return FromDBToCultivarModel(dbCultivar), fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return FromDBToCultivarModel(dbCultivar), nil
}

func (s *CultivarService) ListCultivars(ctx context.Context) ([]CultivarModel, error) {
	dbCultivars, err := s.q.GetAllCultivars(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing cultivars: %w", err)
	}

	cultivars := make([]CultivarModel, 0, len(dbCultivars))
	for _, c := range dbCultivars {
		cultivars = append(cultivars, FromDBToCultivarModel(c))
	}
	return cultivars, nil
}

func (s *CultivarService) GetCultivarByID(ctx context.Context, cultivarID uuid.UUID) (CultivarModel, error) {
	dbCultivar, err := s.q.GetCultivarByID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CultivarModel{}, errors.New("cultivar not found")
		}
		return CultivarModel{}, fmt.Errorf("getting cultivar: %w", err)
	}
	return FromDBToCultivarModel(dbCultivar), nil
}

func (s *CultivarService) DeleteCultivar(ctx context.Context, actorID, cultivarID uuid.UUID) error {
	dbCultivar, err := s.q.GetCultivarByID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return errors.New("cultivar not found")
		}
		return fmt.Errorf("getting cultivar: %w", err)
	}

	if err := s.q.DeleteCultivar(ctx, cultivarID); err != nil {
		return fmt.Errorf("deleting cultivar: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"name": dbCultivar.Name})
	if err != nil {
		return fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_deleted",
		Entity:    "cultivar",
		EntityID:  cultivarID,
		Payload:   payload,
		CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return nil
}

func (s *CultivarService) CountCultivars(ctx context.Context) (int64, error) {
	count, err := s.q.CountCultivars(ctx)
	if err != nil {
		return 0, fmt.Errorf("counting cultivars: %w", err)
	}
	return count, nil
}
