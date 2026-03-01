package system

import (
	"context"
	"errors"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/user"
	"github.com/google/uuid"
)

type SystemService struct {
	q     sqlc.Querier
	u     *user.UserService
	a     *auth.AuthService
	cfg   *config.Config
	owner uuid.UUID
}

func NewSystemService(q sqlc.Querier, u *user.UserService, a *auth.AuthService, cfg *config.Config) *SystemService {
	return &SystemService{q: q, u: u, a: a, cfg: cfg}
}

func (s *SystemService) InitializeSystem(ctx context.Context, req InitializeSystemRequest) (sqlc.User, error) {
	count, err := s.q.CountUsers(ctx)
	if err != nil {
		return sqlc.User{}, err
	}
	if count > 0 {
		return sqlc.User{}, errors.New("system already initialized")
	}

	owner, err := s.a.Register(ctx, req.Email, req.Password)
	if err != nil {
		return sqlc.User{}, err
	}

	if err := s.q.CreateSystemConfig(ctx, owner.ID); err != nil {
		return sqlc.User{}, err
	}

	return owner, nil
}
