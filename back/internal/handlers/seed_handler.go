package handlers

import (
	"context"

	"github.com/SamuelKrabbe/calculadora-spv/backend/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/backend/internal/services"
)

type SeedHandler struct {
	s *services.SeedService
}

func NewSeedHandler(s *services.SeedService) *SeedHandler {
	return &SeedHandler{s: s}
}

func (h *SeedHandler) Create(ctx context.Context, params sqlc.CreateSeedParams) error {
	return h.s.CreateSeed(ctx, params)
}

func (h *SeedHandler) List(ctx context.Context) ([]sqlc.Seed, error) {
	return h.s.ListSeeds(ctx)
}
