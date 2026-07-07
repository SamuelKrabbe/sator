package system

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	userauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/user/auth"
	"github.com/google/uuid"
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
	_, err := s.q.GetOwnerID(ctx)
	if err == nil {
		return nil
	}

	if !errors.Is(err, sql.ErrNoRows) {
		return err
	}

	email := s.cfg.OwnerEmail
	password := s.cfg.OwnerPassword

	if email == "" || password == "" {
		return errors.New("owner not set and environment variables missing")
	}

	owner, err := s.a.Register(ctx, email, password)
	if err != nil {
		return err
	}

	if err := s.q.CreateSystemConfig(ctx, owner.ID); err != nil {
		return err
	}

	return nil
}

func (s *SystemService) TransferOwnership(
	ctx context.Context,
	fromID, toID uuid.UUID,
) (string, error) {
	currentOwnerID, err := s.q.GetOwnerID(ctx)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return "", errors.New("no owner exists to transfer from")
		}
		return "", err
	}

	if currentOwnerID != fromID {
		return "", errors.New("only the current owner can transfer ownership")
	}

	if _, err := s.q.TransferOwnership(ctx, toID); err != nil {
		return "", fmt.Errorf("failed to transfer ownership: %w", err)
	}

	return "ownership successfully transferred", nil
}
