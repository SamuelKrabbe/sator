package system

import (
	"context"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	userauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/user/auth"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type SystemService struct {
	db  helpers.PGXTransactor
	q   sqlc.Querier
	a   *userauth.UserAuthService
	e   *sse.EventService
	cfg *config.Config
}

func NewSystemService(
	db helpers.PGXTransactor,
	q sqlc.Querier,
	a *userauth.UserAuthService,
	e *sse.EventService,
	cfg *config.Config,
) *SystemService {
	return &SystemService{db: db, q: q, a: a, e: e, cfg: cfg}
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
	// START TRANSACTION
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return "", fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	currentOwnerID, err := qtx.GetSystemOwnerID(ctx)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", myerrors.ErrNoOwner
		}
		return "", fmt.Errorf("getting current owner: %w", err)
	}

	if currentOwnerID != fromID {
		return "", myerrors.ErrTransferUnauthorized
	}

	if _, err := qtx.TransferSystemOwnership(ctx, toID); err != nil {
		return "", fmt.Errorf("failed to transfer ownership: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "ownership_transferred",
		Entity:    "system",
		CreatedBy: fromID,
	})
	if err != nil {
		return "", fmt.Errorf("creating event: %w", err)
	}

	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
		return "", fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)

	return "ownership successfully transferred", nil
}

// AcknowledgeOwnership marks the current owner as having seen the "you're
// now the owner" notice, so it doesn't reappear on subsequent logins. A
// no-op (0 rows affected) if actorID isn't the current owner.
func (s *SystemService) AcknowledgeOwnership(ctx context.Context, actorID uuid.UUID) error {
	if err := s.q.AcknowledgeOwnership(ctx, actorID); err != nil {
		return fmt.Errorf("acknowledging ownership: %w", err)
	}
	return nil
}
