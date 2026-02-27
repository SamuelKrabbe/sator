package cultivar

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

type CultivarService struct {
	q sqlc.Querier
	e *sse.EventService
}

func NewCultivarService(q sqlc.Querier, e *sse.EventService) *CultivarService {
	return &CultivarService{q: q, e: e}
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

func (s *CultivarService) CreateCultivar(ctx context.Context, params sqlc.CreateCultivarParams) (sqlc.Cultivar, error) {
	if params.Name == "" {
		return sqlc.Cultivar{}, errors.New("name is required")
	}

	cultivar, err := s.q.CreateCultivar(ctx, params)
	if err != nil {
		if isUniqueViolation(err) {
			return sqlc.Cultivar{}, errors.New("cultivar already exists")
		}
		return sqlc.Cultivar{}, fmt.Errorf("creating cultivar: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"name": params.Name})
	if err != nil {
		return cultivar, fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_created",
		Entity:    "cultivar",
		EntityID:  cultivar.ID,
		Payload:   payload,
		CreatedBy: params.CreatedBy,
	})
	if err != nil {
		return cultivar, fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return cultivar, nil
}

func (s *CultivarService) UpdateCultivar(ctx context.Context, params sqlc.UpdateCultivarParams) (sqlc.Cultivar, error) {
	if params.Name == "" {
		return sqlc.Cultivar{}, errors.New("name is required")
	}

	cultivar, err := s.q.UpdateCultivar(ctx, params)
	if err != nil {
		if isUniqueViolation(err) {
			return sqlc.Cultivar{}, errors.New("name already in use by another cultivar")
		}
		return sqlc.Cultivar{}, fmt.Errorf("updating cultivar: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"name": params.Name})
	if err != nil {
		return cultivar, fmt.Errorf("marshaling event payload: %w", err)
	}

	event, err := s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "cultivar_updated",
		Entity:    "cultivar",
		EntityID:  params.ID,
		Payload:   payload,
		CreatedBy: params.UpdatedBy,
	})
	if err != nil {
		return cultivar, fmt.Errorf("creating event: %w", err)
	}

	s.e.Broadcast(event)
	return cultivar, nil
}

func (s *CultivarService) ListCultivars(ctx context.Context) ([]sqlc.Cultivar, error) {
	cultivars, err := s.q.GetAllCultivars(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing cultivars: %w", err)
	}
	if cultivars == nil {
		cultivars = []sqlc.Cultivar{}
	}
	return cultivars, nil
}

func (s *CultivarService) GetCultivarByID(ctx context.Context, cultivarID pgtype.UUID) (sqlc.Cultivar, error) {
	cultivar, err := s.q.GetCultivarByID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return sqlc.Cultivar{}, errors.New("cultivar not found")
		}
		return sqlc.Cultivar{}, fmt.Errorf("getting cultivar: %w", err)
	}
	return cultivar, nil
}

func (s *CultivarService) DeleteCultivar(ctx context.Context, actorID, cultivarID pgtype.UUID) error {
	cultivar, err := s.q.GetCultivarByID(ctx, cultivarID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return errors.New("cultivar not found")
		}
		return fmt.Errorf("getting cultivar: %w", err)
	}

	if err := s.q.DeleteCultivar(ctx, cultivarID); err != nil {
		return fmt.Errorf("deleting cultivar: %w", err)
	}

	payload, err := json.Marshal(map[string]string{"name": cultivar.Name})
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
