package system

import (
	"context"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	userauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/user/auth"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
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

func (s *SystemService) InitializeSystem(ctx context.Context) error {
	_, err := s.q.GetSystemOwnerID(ctx)
	if err == nil {
		return nil
	}

	if !errors.Is(err, pgx.ErrNoRows) {
		return fmt.Errorf("checking owner existence: %w", err)
	}

	email := s.cfg.OwnerEmail
	password := s.cfg.OwnerPassword

	if email == "" || password == "" {
		return myerrors.ErrEnvVarsMissing
	}

	owner, err := s.a.Register(ctx, email, password)
	if err != nil {
		return fmt.Errorf("registering system owner: %w", err)
	}

	if err := s.q.CreateSystemConfig(ctx, owner.ID); err != nil {
		return fmt.Errorf("creating system config: %w", err)
	}

	return nil
}

func (s *SystemService) TransferOwnership(
	ctx context.Context,
	fromID, toID uuid.UUID,
) (string, error) {
	currentOwnerID, err := s.q.GetSystemOwnerID(ctx)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", myerrors.ErrNoOwner
		}
		return "", fmt.Errorf("getting current owner: %w", err)
	}

	if currentOwnerID != fromID {
		return "", myerrors.ErrTransferUnauthorized
	}

	if _, err := s.q.TransferSystemOwnership(ctx, toID); err != nil {
		return "", fmt.Errorf("failed to transfer ownership: %w", err)
	}

	return "ownership successfully transferred", nil
}
