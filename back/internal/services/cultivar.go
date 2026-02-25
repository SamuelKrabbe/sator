package services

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

func (s *CultivarService) CreateCultivar(ctx context.Context, name, pmsGolden, pmsPodium string) (sqlc.Cultivar, error) {
	if name == "" {
		return sqlc.Cultivar{}, errors.New("name is required")
	}

	if _, err := s.q.GetCultivarByName(ctx, name); err == nil {
		return sqlc.Cultivar{}, errors.New("cultivar already exists")
	}

	cultivar, err := s.q.CreateCultivar(ctx, sqlc.CreateCultivarParams{
		Name:      name,
		PmsGolden: pmsGolden,
		PmsPodium: pmsPodium,
	})
	if err != nil {
		return sqlc.Cultivar{}, err
	}

	payload, _ := json.Marshal(map[string]string{"name": name})
	_, _ = s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:     "cultivar_created",
		Entity:   "cultivar",
		EntityID: cultivar.ID,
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

func (s *CultivarService) UpdateCultivar(ctx context.Context, id pgtype.UUID, name, pmsGolden, pmsPodium string) (sqlc.Cultivar, error) {
	if name == "" {
		return sqlc.Cultivar{}, errors.New("name is required")
	}

	existing, err := s.q.GetCultivarByName(ctx, name)
	if err == nil && existing.ID != id {
		return sqlc.Cultivar{}, errors.New("cultivar already exists")
	}
	cultivar, err := s.q.UpdateCultivar(ctx, sqlc.UpdateCultivarParams{
		ID:        id,
		Name:      name,
		PmsGolden: pmsGolden,
		PmsPodium: pmsPodium,
	})
	if err != nil {
		return sqlc.Cultivar{}, err
	}
	payload, _ := json.Marshal(map[string]string{"name": name})
	_, _ = s.q.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:     "cultivar_updated",
		Entity:   "cultivar",
		EntityID: id,
		Payload:  payload,
	})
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
