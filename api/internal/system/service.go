package system

import (
	"context"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	userauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/user/auth"
)

type SystemService struct {
	q   sqlc.Querier
	a   *userauth.UserAuthService
	cfg *config.Config
}

func NewSystemService(
	q sqlc.Querier,
	a *userauth.UserAuthService,
	cfg *config.Config,
) *SystemService {
	return &SystemService{q: q, a: a, cfg: cfg}
}

// InitializeSystem bootstraps the first superuser from SUPERUSER_EMAIL/
// SUPERUSER_PASSWORD on a fresh database. A no-op once any superuser exists.
func (s *SystemService) InitializeSystem(ctx context.Context) error {
	count, err := s.q.CountSuperusers(ctx)
	if err != nil {
		return fmt.Errorf("checking superuser existence: %w", err)
	}
	if count > 0 {
		return nil
	}

	email := s.cfg.SuperuserEmail
	password := s.cfg.SuperuserPassword

	if email == "" || password == "" {
		return myerrors.ErrEnvVarsMissing
	}

	newSuperuser, err := s.a.Register(ctx, email, password)
	if err != nil {
		return fmt.Errorf("registering initial superuser: %w", err)
	}

	if _, err := s.q.SetUserSuperuser(ctx, sqlc.SetUserSuperuserParams{
		ID:          newSuperuser.ID,
		IsSuperuser: true,
	}); err != nil {
		return fmt.Errorf("promoting initial superuser: %w", err)
	}

	return nil
}
