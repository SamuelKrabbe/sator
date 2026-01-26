package services

import (
	"context"

	"github.com/SamuelKrabbe/calculadora-spv/backend/internal/db/sqlc"
)

type SeedService struct {
	q sqlc.Querier
}

func New(q sqlc.Querier) *SeedService {
	return &SeedService{q: q}
}

func (s *SeedService) CreateSeed(ctx context.Context, params sqlc.CreateSeedParams) error {
	return s.q.CreateSeed(ctx, params)
}

func (s *SeedService) ListSeeds(ctx context.Context) ([]sqlc.Seed, error) {
	return s.q.ListSeeds(ctx)
}
