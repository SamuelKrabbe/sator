package cultivar

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/jackc/pgx/v5/pgtype"
)

type CultivarService struct {
	q sqlc.Querier
}

func NewCultivarService(q sqlc.Querier) *CultivarService {
	return &CultivarService{q: q}
}

func (s *CultivarService) CreateCultivar(ctx context.Context, params sqlc.CreateCultivarParams) (sqlc.Cultivar, error) {
	if params.Name == "" {
		return sqlc.Cultivar{}, errors.New("name is required")
	}

	if _, err := s.q.GetCultivarByName(ctx, params.Name); err == nil {
		return sqlc.Cultivar{}, errors.New("cultivar already exists")
	}

	cultivar, err := s.q.CreateCultivar(ctx, sqlc.CreateCultivarParams{
		Name:      params.Name,
		PmsGolden: params.PmsGolden,
		PmsPodium: params.PmsPodium,
	})
	if err != nil {
		return sqlc.Cultivar{}, err
	}

	payload, _ := json.Marshal(map[string]string{"name": params.Name})
	_, _ = s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:     "cultivar_created",
		Entity:   "cultivar",
		EntityID: cultivar.ID,
		Payload:  payload,
	})

	return cultivar, nil
}

func (s *CultivarService) UpdateCultivar(ctx context.Context, params sqlc.UpdateCultivarParams) (sqlc.Cultivar, error) {
	if params.Name == "" {
		return sqlc.Cultivar{}, errors.New("name is required")
	}

	existing, err := s.q.GetCultivarByName(ctx, params.Name)
	if err == nil && existing.ID != params.ID {
		return sqlc.Cultivar{}, errors.New("cultivar already exists")
	}
	cultivar, err := s.q.UpdateCultivar(ctx, sqlc.UpdateCultivarParams{
		ID:        params.ID,
		Name:      params.Name,
		PmsGolden: params.PmsGolden,
		PmsPodium: params.PmsPodium,
	})
	if err != nil {
		return sqlc.Cultivar{}, err
	}
	payload, _ := json.Marshal(map[string]string{"name": params.Name})
	_, _ = s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:     "cultivar_updated",
		Entity:   "cultivar",
		EntityID: params.ID,
		Payload:  payload,
	})
	return cultivar, nil
}

func (s *CultivarService) ListCultivars(ctx context.Context) ([]sqlc.Cultivar, error) {
	cultivars, err := s.q.GetAllCultivars(ctx)
	if err != nil {
		return nil, err
	}
	if cultivars == nil {
		cultivars = []sqlc.Cultivar{}
	}
	return cultivars, nil
}

func (s *CultivarService) GetCultivarByID(ctx context.Context, id pgtype.UUID) (sqlc.Cultivar, error) {
	cultivar, err := s.q.GetCultivarByID(ctx, id)
	if err != nil {
		return sqlc.Cultivar{}, err
	}
	return cultivar, nil
}

func (s *CultivarService) DeleteCultivar(ctx context.Context, id pgtype.UUID) error {
	cultivar, err := s.q.GetCultivarByID(ctx, id)
	if err != nil {
		return err
	}

	err = s.q.DeleteCultivar(ctx, id)
	if err != nil {
		return err
	}

	payload, _ := json.Marshal(map[string]string{"name": cultivar.Name})
	_, _ = s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:     "cultivar_deleted",
		Entity:   "cultivar",
		EntityID: id,
		Payload:  payload,
	})

	return nil
}
