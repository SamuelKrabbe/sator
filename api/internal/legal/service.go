package legal

import (
	"context"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type LegalService struct {
	q sqlc.Querier
}

func NewLegalService(q sqlc.Querier) *LegalService {
	return &LegalService{q: q}
}

// Accept não grava evento nem faz broadcast: nada nos frontends reage a outra pessoa
// aceitar os documentos.
func (s *LegalService) Accept(ctx context.Context, subjectID uuid.UUID, subjectType, version, hash string) error {
	err := s.q.RecordLegalAcceptance(ctx, sqlc.RecordLegalAcceptanceParams{
		SubjectID:       subjectID,
		SubjectType:     subjectType,
		DocumentVersion: version,
		DocumentHash:    &hash,
	})
	if err != nil {
		return fmt.Errorf("recording legal acceptance: %w", err)
	}
	return nil
}

func (s *LegalService) Get(ctx context.Context, subjectID uuid.UUID, subjectType, version string) (sqlc.GetLegalAcceptanceRow, error) {
	row, err := s.q.GetLegalAcceptance(ctx, sqlc.GetLegalAcceptanceParams{
		SubjectID:       subjectID,
		SubjectType:     subjectType,
		DocumentVersion: version,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return sqlc.GetLegalAcceptanceRow{}, myerrors.ErrLegalAcceptanceNotFound
		}
		return sqlc.GetLegalAcceptanceRow{}, fmt.Errorf("getting legal acceptance: %w", err)
	}
	return row, nil
}
